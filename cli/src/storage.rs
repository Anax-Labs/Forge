//! Content-addressed storage façade (Phase 6 + 8 push/clone).
//!
//! Default pins are two directories (`cas` + `cas-2`) so MultiPin's ≥2 rule
//! holds offline. `FORGE_STORAGE` selects a shared root so clone can fetch
//! the same CAR locators. `FORGE_IPFS_API` / `FORGE_IPFS_API_2` switch to Kubo, and
//! `FORGE_PINATA_JWT` to Pinata. With either, pushes also publish a branch manifest
//! (ADR 0010) so other computers can clone through `FORGE_IPFS_GATEWAYS`.

use std::collections::HashMap;
use std::path::{Path, PathBuf};

use anyhow::{bail, Context, Result};
use forge_object::hash::{HashAlgorithm, Oid};
use forge_object::object::ObjectType;
use forge_storage::backend::StorageBackend;
use forge_storage::fs::FsBackend;
use forge_storage::graph::{ObjectGraph, ObjectSource};
use forge_storage::http::ReqwestTransport;
use forge_storage::ipfs::IpfsClient;
use forge_storage::manifest::{cid_of_digest, manifest_digest, AttestationFile, Manifest};
use forge_storage::multi::MultiPin;
use forge_storage::object::GitObject;
use forge_storage::pinata::{GatewayClient, PinataClient, DEFAULT_GATEWAYS};
use forge_storage::{fetch_object, Car, StorageIndex};

pub use forge_storage::report_for_forge_dir;

/// Dual-pin store plus the on-disk index.
pub struct PinSet {
    /// First backend.
    pub a: Box<dyn StorageBackend>,
    /// Second backend.
    pub b: Box<dyn StorageBackend>,
    /// Locator cache.
    pub index: StorageIndex,
    index_path: PathBuf,
    /// Whether `a` publishes to IPFS, where other computers can read it.
    pub public: bool,
    /// Shared attestation dump (clone reads this).
    pub sidecar_root: PathBuf,
}

/// Resolves the storage root: test override, `FORGE_STORAGE`, else `{repo}/.forge`.
#[must_use]
pub fn storage_root(repo: &Path) -> PathBuf {
    if let Some(path) = TEST_STORAGE.with(|slot| slot.borrow().clone()) {
        return path;
    }
    std::env::var("FORGE_STORAGE").map_or_else(|_| repo.join(".forge"), PathBuf::from)
}

thread_local! {
    static TEST_STORAGE: std::cell::RefCell<Option<PathBuf>> = const { std::cell::RefCell::new(None) };
}

/// Shared CAS root for in-process clone tests.
pub fn set_test_storage(path: Option<PathBuf>) {
    TEST_STORAGE.with(|slot| *slot.borrow_mut() = path);
}

/// Opens ≥2 backends and loads/creates `storage-index`.
///
/// # Errors
/// I/O errors.
pub fn open_pins(repo: &Path) -> Result<PinSet> {
    let root = storage_root(repo);
    std::fs::create_dir_all(&root)?;
    let sidecar_root = root.join("attestations");
    std::fs::create_dir_all(&sidecar_root)?;
    let index_path = root.join("storage-index");
    let index = if index_path.exists() {
        StorageIndex::load(&index_path)?
    } else {
        StorageIndex::new("sha256")
    };

    if let Ok(jwt) = std::env::var("FORGE_PINATA_JWT") {
        return Ok(PinSet {
            a: Box::new(PinataClient::new(jwt.trim(), gateway())),
            b: Box::new(FsBackend::open("cas", cas_dir(&root))?),
            index,
            index_path,
            public: true,
            sidecar_root,
        });
    }
    if let Ok(url) = std::env::var("FORGE_IPFS_API") {
        let a = IpfsClient::new("ipfs-0", url, ReqwestTransport::default());
        let b = if let Ok(url2) = std::env::var("FORGE_IPFS_API_2") {
            Box::new(IpfsClient::new("ipfs-1", url2, ReqwestTransport::default()))
                as Box<dyn StorageBackend>
        } else {
            Box::new(FsBackend::open("cas", cas_dir(&root))?) as Box<dyn StorageBackend>
        };
        return Ok(PinSet {
            a: Box::new(a),
            b,
            index,
            index_path,
            public: true,
            sidecar_root,
        });
    }

    let a = FsBackend::open("cas", cas_dir(&root))?;
    let b = FsBackend::open("cas-2", root.join("cas-2"))?;
    Ok(PinSet {
        a: Box::new(a),
        b: Box::new(b),
        index,
        index_path,
        public: false,
        sidecar_root,
    })
}

/// Gateways from `FORGE_IPFS_GATEWAYS` (comma separated), else public ones.
fn gateway() -> GatewayClient<ReqwestTransport> {
    let gateways = std::env::var("FORGE_IPFS_GATEWAYS").map_or_else(
        |_| DEFAULT_GATEWAYS.map(String::from).to_vec(),
        |list| {
            list.split(',')
                .map(|url| url.trim().to_string())
                .filter(|url| !url.is_empty())
                .collect()
        },
    );
    GatewayClient::new(gateways, ReqwestTransport::default())
}

/// Fetches the manifest whose digest is recorded onchain.
///
/// # Errors
/// Gateway failures, or no gateway returning bytes that match `digest`.
pub fn fetch_manifest(digest: &[u8; 32]) -> Result<Manifest> {
    let cid = cid_of_digest(digest)?.to_multibase();
    gateway()
        .fetch(&cid, |bytes| Manifest::from_verified_bytes(bytes, digest))
        .with_context(|| format!("could not fetch the branch manifest {cid} from IPFS"))
}

/// A branch's contents, downloaded through a gateway.
pub struct RemoteBundle {
    objects: HashMap<String, GitObject>,
    attestations: AttestationFile,
}

/// Downloads the bundle and attestations published for `tip`.
///
/// # Errors
/// Gateway failures, or a manifest that describes another commit.
pub fn fetch_remote(digest: &[u8; 32], tip: &Oid) -> Result<RemoteBundle> {
    let manifest = fetch_manifest(digest)?;
    let head = tip.to_tagged_string();
    if manifest.head != head {
        bail!(
            "the published files are for {} but the branch is at {head}; \
             ask the owner to run `forge push` again",
            manifest.head
        );
    }
    let gateway = gateway();
    // Objects are keyed by the hash of their own bytes, so altered content is
    // simply missing. Requiring the head skips gateways that return junk.
    let objects = gateway
        .fetch(&manifest.bundle, |bytes| {
            let objects: HashMap<String, GitObject> = Car::decode(bytes)?
                .unpack(HashAlgorithm::Sha256)?
                .into_iter()
                .map(|obj| (obj.oid.to_tagged_string(), obj))
                .collect();
            if objects.contains_key(&head) {
                Ok(objects)
            } else {
                Err(forge_storage::StorageError::NotFound(head.clone()))
            }
        })
        .context("could not fetch the repository files from IPFS")?;
    let attestations = gateway
        .fetch(&manifest.attestations, AttestationFile::from_bytes)
        .context("could not fetch the attestations from IPFS")?;
    Ok(RemoteBundle {
        objects,
        attestations,
    })
}

impl RemoteBundle {
    /// Writes the sidecars of `oid` into a repository. `forge verify` checks them
    /// against the onchain attestation hash.
    ///
    /// # Errors
    /// Malformed attestations or I/O errors.
    pub fn import_sidecars(&self, repo: &Path, oid: &Oid) -> Result<()> {
        let Some((cbor, sig)) = self.attestations.get(oid)? else {
            return Ok(());
        };
        let dest = crate::config::attestations_dir(repo);
        std::fs::create_dir_all(&dest)?;
        std::fs::write(dest.join(format!("{}.cbor", oid.to_hex())), cbor)?;
        std::fs::write(dest.join(format!("{}.sig", oid.to_hex())), sig)?;
        Ok(())
    }
}

impl ObjectSource for RemoteBundle {
    fn get(&self, oid: &Oid) -> Result<GitObject, forge_storage::StorageError> {
        let key = oid.to_tagged_string();
        self.objects
            .get(&key)
            .cloned()
            .ok_or(forge_storage::StorageError::NotFound(key))
    }
}

fn cas_dir(root: &Path) -> PathBuf {
    root.join("cas")
}

impl PinSet {
    /// Upload a CAR of `graph` to both pins **before** any chain tx (§13).
    ///
    /// # Errors
    /// Pin or index errors.
    pub fn upload(
        &mut self,
        graph: &ObjectGraph,
        root: &Oid,
    ) -> Result<Vec<forge_storage::Locator>> {
        let backends = [&*self.a, &*self.b];
        let pins = MultiPin::new(vec![backends[0], backends[1]])?;
        let locators = forge_storage::upload_bundle(&pins, graph, root, &mut self.index)?;
        self.index.save(&self.index_path)?;
        Ok(locators)
    }

    /// Fetch one object by oid (re-hashed).
    pub fn fetch(&self, oid: &Oid) -> Result<GitObject, forge_storage::StorageError> {
        let backends = [&*self.a, &*self.b];
        let pins = MultiPin::new(vec![backends[0], backends[1]])?;
        fetch_object(&pins, &self.index, oid)
    }

    /// Publishes the attestations and the manifest for an uploaded bundle, and
    /// returns the digest to record onchain.
    ///
    /// # Errors
    /// Upload failures, a missing attestation, or a service that stored the
    /// manifest under an address that cannot be rebuilt from its digest.
    pub fn publish_manifest(
        &self,
        repo: &Path,
        graph: &ObjectGraph,
        tip: &Oid,
        bundle_cid: &str,
    ) -> Result<[u8; 32]> {
        let dir = crate::config::attestations_dir(repo);
        let mut attestations = AttestationFile::default();
        for obj in graph.objects() {
            if obj.object_type != ObjectType::Commit {
                continue;
            }
            let hex = obj.oid.to_hex();
            let read = |ext: &str| {
                std::fs::read(dir.join(format!("{hex}.{ext}")))
                    .with_context(|| format!("attestation for commit {hex} is missing"))
            };
            attestations.insert(&obj.oid, &read("cbor")?, &read("sig")?);
        }
        let attestations_cid = self.a.put(&attestations.to_bytes()?)?.id;
        let bytes = Manifest::new(tip, bundle_cid, attestations_cid).to_bytes()?;
        let digest = manifest_digest(&bytes);
        let stored = self.a.put(&bytes)?.id;
        let expected = cid_of_digest(&digest)?.to_multibase();
        if stored != expected {
            bail!("the IPFS service stored the manifest as {stored}, expected {expected}");
        }
        Ok(digest)
    }

    /// Persist the index.
    pub fn save_index(&self) -> Result<()> {
        self.index.save(&self.index_path)?;
        Ok(())
    }
}

/// `ObjectSource` over a [`PinSet`].
pub struct PinSource<'a> {
    pins: &'a PinSet,
}

impl<'a> PinSource<'a> {
    /// Borrow pins.
    #[must_use]
    pub fn new(pins: &'a PinSet) -> Self {
        Self { pins }
    }
}

impl ObjectSource for PinSource<'_> {
    fn get(&self, oid: &Oid) -> Result<GitObject, forge_storage::StorageError> {
        self.pins.fetch(oid)
    }
}

/// Copies `from` to `to` unless both are the same file.
///
/// Without `FORGE_STORAGE` the storage root is the repository's own `.forge`, and
/// `fs::copy` truncates a file that is copied onto itself.
fn copy_distinct(from: &Path, to: &Path) -> std::io::Result<()> {
    if to.exists() && from.canonicalize()? == to.canonicalize()? {
        return Ok(());
    }
    std::fs::copy(from, to).map(|_| ())
}

/// Copy attestation sidecars into the shared storage root so clone can load them.
pub fn publish_sidecars(repo: &Path, pins: &PinSet, oid: &Oid) -> Result<()> {
    let hex = oid.to_hex();
    let src = crate::config::attestations_dir(repo);
    for ext in ["cbor", "sig"] {
        let from = src.join(format!("{hex}.{ext}"));
        if from.exists() {
            copy_distinct(&from, &pins.sidecar_root.join(format!("{hex}.{ext}")))
                .with_context(|| format!("publish sidecar {}", from.display()))?;
        }
    }
    Ok(())
}

/// Load sidecars from shared storage into a repository `.forge/attestations`.
pub fn import_sidecars(repo: &Path, pins: &PinSet, oid: &Oid) -> Result<()> {
    let hex = oid.to_hex();
    let dest = crate::config::attestations_dir(repo);
    std::fs::create_dir_all(&dest)?;
    for ext in ["cbor", "sig"] {
        let from = pins.sidecar_root.join(format!("{hex}.{ext}"));
        if from.exists() {
            copy_distinct(&from, &dest.join(format!("{hex}.{ext}")))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use forge_object::hash::HashAlgorithm;

    fn sample_oid() -> Oid {
        Oid::new(
            HashAlgorithm::Sha256,
            HashAlgorithm::Sha256.digest(b"sample"),
        )
        .unwrap()
    }

    /// With default storage the sidecar source and destination are the same file.
    #[test]
    fn default_storage_preserves_sidecars() {
        let repo = tempfile::tempdir().unwrap();
        let oid = sample_oid();
        let dir = crate::config::attestations_dir(repo.path());
        std::fs::create_dir_all(&dir).unwrap();
        for ext in ["cbor", "sig"] {
            std::fs::write(dir.join(format!("{}.{ext}", oid.to_hex())), ext).unwrap();
        }
        let pins = open_pins(repo.path()).unwrap();
        publish_sidecars(repo.path(), &pins, &oid).unwrap();
        import_sidecars(repo.path(), &pins, &oid).unwrap();
        for ext in ["cbor", "sig"] {
            let path = dir.join(format!("{}.{ext}", oid.to_hex()));
            assert_eq!(std::fs::read(path).unwrap(), ext.as_bytes());
        }
    }

    /// A shared root named `.forge` must still use its own index.
    #[test]
    fn shared_root_named_dot_forge_uses_shared_index() {
        let origin = tempfile::tempdir().unwrap();
        let clone = tempfile::tempdir().unwrap();
        let shared = origin.path().join(".forge");
        set_test_storage(Some(shared.clone()));
        let pins = open_pins(clone.path());
        set_test_storage(None);
        assert_eq!(pins.unwrap().index_path, shared.join("storage-index"));
    }
}
