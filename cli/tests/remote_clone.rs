//! Cloning on a computer that shares nothing with the author's (ADR 0010).
//!
//! A local HTTP server stands in for Kubo and for a public gateway. This file is
//! its own process with a single test because it sets environment variables.

use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::sync::{Arc, Mutex};

use forge::chain::{self, Chain};
use forge::{commands, sync, Command};
use forge_storage::Cid;
use solana_keypair::Keypair;

type Files = Arc<Mutex<HashMap<String, Vec<u8>>>>;

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn handle(stream: &mut TcpStream, files: &Files) {
    let mut data = Vec::new();
    let mut chunk = [0u8; 8192];
    let split = loop {
        let n = stream.read(&mut chunk).unwrap();
        if n == 0 {
            return;
        }
        data.extend_from_slice(&chunk[..n]);
        if let Some(pos) = find(&data, b"\r\n\r\n") {
            break pos;
        }
    };
    let head = String::from_utf8_lossy(&data[..split]).to_string();
    let length: usize = head
        .lines()
        .filter_map(|line| line.split_once(':'))
        .find(|(name, _)| name.eq_ignore_ascii_case("content-length"))
        .map_or(0, |(_, value)| value.trim().parse().unwrap());
    while data.len() < split + 4 + length {
        let n = stream.read(&mut chunk).unwrap();
        assert!(n > 0, "request body ended early");
        data.extend_from_slice(&chunk[..n]);
    }
    let body = &data[split + 4..];
    let path = head.split_whitespace().nth(1).unwrap();
    let (status, reply) = if path.starts_with("/api/v0/add") {
        let start = find(body, b"\r\n\r\n").unwrap() + 4;
        let boundary = &body[..find(body, b"\r\n").unwrap()];
        let end = start + find(&body[start..], boundary).unwrap() - 2;
        let file = body[start..end].to_vec();
        let cid = Cid::of_raw_sha256(&file).to_multibase();
        files.lock().unwrap().insert(cid.clone(), file);
        (200, format!("{{\"Hash\":\"{cid}\"}}").into_bytes())
    } else {
        path.strip_prefix("/ipfs/")
            .and_then(|cid| files.lock().unwrap().get(cid).cloned())
            .map_or((404, Vec::new()), |file| (200, file))
    };
    let header = format!(
        "HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        reply.len()
    );
    stream.write_all(header.as_bytes()).unwrap();
    stream.write_all(&reply).unwrap();
}

fn serve() -> (String, Files) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let files = Files::default();
    let shared = files.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            handle(&mut stream.unwrap(), &shared);
        }
    });
    (url, files)
}

fn run(dir: &Path, cmd: Command) -> anyhow::Result<()> {
    std::env::set_current_dir(dir).unwrap();
    commands::dispatch(cmd)
}

fn commit(dir: &Path, file: &str, text: &str) {
    fs::write(dir.join(file), text).unwrap();
    run(
        dir,
        Command::Add {
            paths: vec![file.into()],
        },
    )
    .unwrap();
    run(
        dir,
        Command::Commit {
            message: format!("add {file}"),
        },
    )
    .unwrap();
}

fn push(dir: &Path) {
    run(
        dir,
        Command::Push {
            remote: None,
            branch: None,
        },
    )
    .unwrap();
}

fn clone(from: &Path, repo: &str, dir: &Path) -> anyhow::Result<()> {
    run(
        from,
        Command::Clone {
            repo: repo.into(),
            dir: Some(dir.display().to_string()),
        },
    )
}

#[test]
fn clone_works_without_the_authors_files() {
    let so = chain::default_program_so();
    if !so.exists() {
        assert!(
            std::env::var_os("FORGE_SKIP_ONCHAIN_TESTS").is_some(),
            "{} not found: build the program first, or set FORGE_SKIP_ONCHAIN_TESTS=1",
            so.display()
        );
        eprintln!("skipping: FORGE_SKIP_ONCHAIN_TESTS is set");
        return;
    }
    let (url, files) = serve();
    std::env::remove_var("FORGE_STORAGE");
    std::env::remove_var("FORGE_PINATA_JWT");
    std::env::remove_var("FORGE_IPFS_API");
    std::env::set_var("FORGE_IPFS_GATEWAYS", &url);

    let tmp = tempfile::tempdir().unwrap();
    let owner = Keypair::new();
    let chain = Chain::litesvm(&so, &owner).unwrap();
    sync::set_test_chain(Some(chain.clone()));
    let origin = tmp.path().join("origin");
    fs::create_dir_all(&origin).unwrap();
    run(
        &origin,
        Command::Init {
            dir: Some(".".into()),
            name: None,
        },
    )
    .unwrap();
    forge::wallet::save_keypair(&origin.join(".forge/id.json"), &owner).unwrap();

    // Pushed without IPFS: nobody else can read it, and the error says so.
    commit(&origin, "a.txt", "a\n");
    push(&origin);
    let repo = forge::config::ForgeConfig::load(&origin).unwrap().repo_pda;
    let err = clone(tmp.path(), &repo, &tmp.path().join("early")).unwrap_err();
    assert!(format!("{err:#}").contains("not been published"), "{err:#}");

    // Turning IPFS on and pushing again publishes the existing commits.
    std::env::set_var("FORGE_IPFS_API", &url);
    push(&origin);
    let count = files.lock().unwrap().len();
    assert_eq!(count, 3, "bundle, attestations and manifest");
    push(&origin);
    assert_eq!(files.lock().unwrap().len(), count, "already up to date");

    // A normal push records the new head and its manifest together.
    commit(&origin, "b.txt", "b\n");
    push(&origin);

    // The second computer has no uploader, no shared folder and no origin files.
    std::env::remove_var("FORGE_IPFS_API");
    let hidden = tmp.path().join("hidden");
    fs::rename(&origin, &hidden).unwrap();
    let copy = tmp.path().join("copy");
    clone(tmp.path(), &repo, &copy).unwrap();
    assert_eq!(fs::read_to_string(copy.join("a.txt")).unwrap(), "a\n");
    assert_eq!(fs::read_to_string(copy.join("b.txt")).unwrap(), "b\n");
    run(&copy, Command::Verify { commit: None }).unwrap();

    // `pull` uses the same path.
    fs::rename(&hidden, &origin).unwrap();
    std::env::set_var("FORGE_IPFS_API", &url);
    commit(&origin, "c.txt", "c\n");
    push(&origin);
    std::env::remove_var("FORGE_IPFS_API");
    run(&copy, Command::Pull { remote: None }).unwrap();
    assert_eq!(fs::read_to_string(copy.join("c.txt")).unwrap(), "c\n");
    run(&copy, Command::Verify { commit: None }).unwrap();

    // A gateway that alters any file is refused.
    let good = files.lock().unwrap().clone();
    for cid in good.keys() {
        files.lock().unwrap().get_mut(cid).unwrap()[20] ^= 1;
    }
    let err = clone(tmp.path(), &repo, &tmp.path().join("altered")).unwrap_err();
    assert!(format!("{err:#}").contains("manifest"), "{err:#}");
    *files.lock().unwrap() = good;

    // A branch moved without publishing is reported, not silently cloned stale.
    commit(&origin, "d.txt", "d\n");
    push(&origin);
    let err = clone(tmp.path(), &repo, &tmp.path().join("stale")).unwrap_err();
    assert!(
        format!("{err:#}").contains("published files are for"),
        "{err:#}"
    );
    sync::set_test_chain(None);
}
