# Deployment log

Chronological record of what was done, what broke, and why. The reusable steps
live in [`deploy.md`](deploy.md). Newest entry first. Never record seed phrases,
keypair contents, or private RPC keys here.

## Current state

| Item | Value |
|---|---|
| Program ID | `JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT` |
| Devnet program | **Live** since 2026-12-18, last upgraded 2026-12-20 (slot 535157752) |
| Deployed build | 429,240 bytes, sha256 `9a4330dac4474c995bb9a7d62b8bb38737391c25747cce06b10f15dbd3b96f94` |
| Upgrade authority | `4FbMC8x7rfd8ddapbvTpLJ7x48qbHawgDj2xUJdvFXY7` |
| ProgramData | `spZkP6Ms4BcKHSarbcuAN4MsQiVCeKJf1xCtAw8D9gy` |
| Explorer | Live on Vercel, <https://forge-web-wheat-beta.vercel.app>, built from `arynothic/forge-web` |
| Toolchain used | Solana CLI 4.3.1, Rust 1.99.1 |

## 2026-12-20: Second release, v0.1.0-beta.2

- Tagged `ab704a8`. Adds the new IPFS gateways, prints the wallet address on `forge init`,
  and explains a push from an unfunded wallet.
- The published Linux download cloned and verified the `forge` repository with default
  settings. The macOS download was built but not run; `v0.1.0-beta.1` did run on a Mac.
- The explorer fix is live: the `forge` files, folders and README load in a browser.

## 2026-12-20: IPFS gateways changed

- The explorer could not show the `forge` files: Pinata's public gateway returned HTTP 429
  for the 1.3 MB bundle, and `ipfs.io` and `dweb.link` no longer serve files directly.
- The CLI and explorer now default to `ipfs.filebase.io`, then `gateway.pinata.cloud`.
- `v0.1.0-beta.1` still has the old list. If a clone fails with HTTP 429, run
  `export FORGE_IPFS_GATEWAYS=https://ipfs.filebase.io` first.

## 2026-12-20: Forge hosted on Forge

- Published a snapshot of GitHub commit `0c3060e` as `forge`:
  `3RYjTFVC1W1Ct3DwJShFHS3TbzCuWAeXPvAfuYvnkRRz`. 177 files, one commit. The only
  difference from GitHub is a `.forge/` line that the CLI adds to `.gitignore`.
- Owner wallet `HdLJtYUCjzcCgBKgdmPT4gKvBFkCCZXwSNsmyaYQNeZX`, funded with 0.1 SOL;
  publishing cost about 0.0029 SOL. Its key is backed up in
  `~/.config/solana/forge/forge-showcase-2026-12-20/`.
- Cloned back from devnet and IPFS: `VERIFIED`, and identical to the published copy.
- The working copy is `forge-showcase`, next to this repository. It does not update
  itself when GitHub changes.

## 2026-12-20: Clone verified on a second computer

- On another person's Apple silicon Mac, the published macOS download ran without a
  security warning when fetched with `curl`, cloned `hello-forge` from devnet and IPFS, and
  printed `VERIFIED`.

## 2026-12-20: First release, v0.1.0-beta.1

- Tagged `a808c6b`. GitHub built Linux x86_64 and macOS Apple silicon downloads and
  published a pre-release. CI passed on the same commit.
- The published Linux file cloned and verified `hello-forge` from devnet. It needs glibc
  2.34 or newer. The macOS file has only been built, not run, and is not signed by Apple.
- Following the guide in a clean home folder showed that `forge init` gave no wallet
  address and an unfunded push failed with a raw RPC error. Both are fixed for the next
  release; until then the guide reads the address from `forge verify`.

## 2026-12-20: Explorer uses Helius

- The explorer reads devnet through a Helius key limited to
  `forge-web-wheat-beta.vercel.app`. Other origins get HTTP 403.
- The first key was published in the site without a domain limit, so it was replaced and
  deleted. The documented keyless "secure URL" was not offered in the dashboard.

## 2026-12-20: Explorer split into pages

- `/` (overview), `/repos` (search, sort, filter) and `/how-it-works` (explanation,
  comparison, costs, questions and an interactive fingerprint demo).
- New widgets: live Solana figures, latest commits, commits by repository and by
  contributor, records on Solana, SOL held as rent, quick start.
- The dashboard now reads all program accounts in one request, to stay within the
  Helius rate limit. This will need an index once there are many commits.
- Removed the signed/unsigned gauge: the program rejects unsigned commits, so it
  always showed 100%.

## 2026-12-20: First repository published to IPFS

- Pushed `hello-forge` with a real Pinata account. Transaction
  `3AfrJQzqDokAoSBBiB5xBujBNuh55HE7LfZmrp7gfp48NJhRENN549D1R5Jko4bTktyPdJp3gXYK71nSh4xN1JUF`.
- Cloned it through a public gateway with none of the author's files: `VERIFIED`.
  This was on the same computer; a second computer is still to be tried.
- Only Pinata's gateway served the files; `ipfs.io` and `dweb.link` returned HTTP 429
  (rate limited) in the same test.
- CI failed on `52bd7ed` because the Solana 4.3.1 download now returns 404. CI moved to
  4.3.2, which builds a `.so` identical to the deployed one.
  CI then passed on `5792483`: 163 Rust tests, none skipped.
- The Pinata JWT is in `~/.config/forge-pinata.jwt` (owner-only), outside git.

## 2026-12-20: Explorer updated

- Copied the code browser, README view, commit messages, cost fix and beta label to
  `arynothic/forge-web` (`c71effa`); Vercel deployed it. Repositories show "Files not
  published" until their owner pushes with IPFS storage configured.

## 2026-12-20: Devnet upgraded with `set_branch_manifest`

- The project owner approved ADR 0010 and the upgrade.
- Ran `solana program extend` (10,240 bytes), then `solana program deploy`.
  Signature `5ThYrnyeLy6w5GdiY231YGDNssNLwmQEmGHVJBSHnWn2nRAEaikUJU5mcbt5NERYED4JhXJrutciGfVqtg2MEVNu`.
- `solana program dump` matches the tested `.so` byte for byte. Cost about 0.023 SOL.
- Backup: `~/.config/solana/forge/devnet-2026-12-20/` (owner-only). The previous
  build is in `devnet-2026-12-18/` and can be redeployed to roll back.

## 2026-12-20: Cloning from other computers

- Added `set_branch_manifest`, IPFS publishing, gateway cloning and Pinata support
  ([ADR 0010](adr/0010-branch-manifest.md)). All 163 Rust tests pass, including a
  clone that has none of the author's files.
- The new `.so` is 429,240 bytes, 8,016 more than the previous build.
- Anchor 1.1.2 forces platform tools v1.52, which cannot build SBPF v3. The docs, CI
  and `tests/run.sh` use `cargo build-sbf`.
- Running `anchor build` switched the active Solana CLI to 3.1.10. It was restored to
  4.3.1, which `Anchor.toml` now pins.

## 2026-12-20: Tests run against the deployable build

- Moved to Rust 1.99.1, LiteSVM 0.18.4 and Solana 4.3.2 crates; CI now uses
  Solana CLI 4.3.1. CI has not yet run with these versions.
- All 154 Rust tests pass with none skipped, using the `.so` then live on
  devnet (sha256 `46780b5a…`).
- Onchain tests now fail when the `.so` is missing. `FORGE_SKIP_ONCHAIN_TESTS=1`
  leaves them out; only the CI job that does not build the program sets it.
- `Cargo.lock` holds the Solana crates at 4.3.2, because LiteSVM 0.18.4 was tested
  with that version. A plain `cargo update` may select 4.4.x.

## 2026-12-18: New-user fixes in the CLI

- `forge add .` was rejected as escaping the repository; it now works, and paths
  are relative to the current directory, as in Git.
- `forge add` never stages `.forge/`. Clones had no `.gitignore`, so staging
  everything there would have included the wallet key.
- `forge init --name <name>` sets the onchain name and rejects names the program
  would refuse.
- The CLI suite (20 tests, none skipped) passes against the v3 artifact.

## 2026-12-18: First end-to-end test on devnet

- Pushed a two-commit repository, `forge-demo`
  (`2W4jHnsUPVBLnegbzyLfc8TYQbv2sZp968y6qqat8mYq`). The explorer's own code read it
  from devnet and its `history_root` verified.
- Cloning it failed, which exposed CLI bugs. The contract was not at fault. The
  tests missed the first two because they always use a separate storage root.
  - `push` with default storage copied each attestation file onto itself and
    truncated it to 0 bytes. Fixed in `cli/src/storage.rs`.
  - `clone` ignored the shared `storage-index` when `FORGE_STORAGE` pointed at a
    directory named `.forge`. Fixed in `cli/src/storage.rs`.
  - Wallet files were created world-readable; now mode 600 (`cli/src/wallet.rs`).
- `forge-demo` permanently lacks its attestation files: each contains a random
  nonce stored nowhere else. Its onchain records are intact.
- **Retest passed.** `hello-forge` (`8G9Rnh77KJkHkirQNKaaQXhtymCmkqqwtpCmX4rxbuD9`)
  was pushed, cloned and verified on devnet with the fixed CLI; the clone's files
  were identical. Regression tests for both storage bugs fail on the old code.
  The full CLI suite (17 tests, none skipped) passes against the v3 artifact.
- Creating a repository with two commits cost about 0.0039 SOL on devnet.
- **Explorer source.** The Vercel site (<https://forge-web-wheat-beta.vercel.app>)
  builds from a separate copy, `arynothic/forge-web`, not from this repo, so
  pushing here did not update it. The copy was synced by hand and the live site now
  shows both demo repositories.
- **Backup** additions: the demo wallet and an archive of `hello-forge`, including
  its storage and attestations.

## 2026-12-18: Deployed to devnet

- Deployed with `solana program deploy` (Solana CLI 4.3.1).
- Signature: `kmZMAFZ4RaKS2kQF6Df1Mxz9fgy6NWDQX5hLuiqud9pM88v62h7NjqE3E4GaqHTJPShuRK4y2ad8qFv3mnndUMk`
- Artifact: SBPF v3, 421,224 bytes, SHA-256
  `46780b5a56a9ce9bcfa4b1f82af6ff60af22fae461ba3b23071158c63722080f`.
  The program dumped from devnet matched the local build byte for byte.
- Cost: 1.0876 SOL, of which 1.0851 is rent held by the program.
- **Backup** on the deploy machine in `~/.config/solana/forge/devnet-2026-12-18/`
  (owner-only): deployed `.so`, program keypair, upgrade-authority keypair. This
  does not protect against losing the machine; an offline copy is still needed.
- Explorer copy corrected: "Live on Solana devnet", and the per-commit cost now
  states about 0.0022 SOL, almost all rent.

## 2026-12-18: Devnet preparation

- **New program ID.** The keypair for the previous ID (`4smCAE…`) was not
  available and nothing was deployed at that address on devnet, so a new keypair
  was generated. All references were updated: `declare_id!`, `Anchor.toml`, CLI,
  indexer, explorer, docs.
- **Onchain tests had been silently skipped.** The LiteSVM tests return early and
  report `ok` when `target/deploy/forge_repository.so` is missing. Earlier
  "all tests pass" results on this machine did not exercise the program.
- **First real run: 50 failures, one cause.** Every failure was
  `InvalidAccountData` while loading the program, before any instruction ran.
  Solana CLI 4.3.1 builds SBPF **v3** by default; LiteSVM 0.10.0 (Agave 3.1
  runtime) could not load that build.
- **v0 is not a deployment option.** Devnet has SIMD-0500 active, which disables
  deployment of SBPF v0, v1 and v2 programs. CI pins Solana v3.1.10, so a green
  CI run does not by itself prove the deployable v3 artifact works.
- **v3 artifact verified.** All 60 `forge_repository` tests pass against the v3
  `.so`, none skipped, using LiteSVM 0.18.4 (Solana 4.3.2 crates) and Rust 1.99.1
  for the test harness. This was done in a scratch copy; the repo still pins
  LiteSVM 0.10.0, so its own tests cannot load a v3 build yet.
- **Dead ends.** LiteSVM 0.17.0 does not compile against the Solana 4.4.2 crates
  Cargo selects. The full suite on a v0 build was abandoned when `/tmp` hit its
  quota, and became unnecessary once v3 passed.
- **Deploy cost.** The 421,224-byte `.so` needs about 1.085 SOL rent on devnet.

### Follow-ups

- [x] Correct the explorer's "Live on Solana" and per-commit cost claims
      ([`benchmark.md`](benchmark.md)).
- [x] Copy the keypair backup off the deploy machine.
- [ ] Generate and publish the IDL. `anchor build` with Anchor 1.1.2 cannot build v3.
- [x] Redeploy the explorer so it picks up the new program ID.
- [ ] Connect Vercel to `Anax-Labs/Forge` with root directory `web`, then retire
      `arynothic/forge-web`. Until then, web changes must be copied there.
- [x] Fix `forge add .` and add `forge init --name`.
- [ ] Configure IPFS pins. Demo contents exist only on the deploy machine, so
      nobody else can clone them.
- [x] Move the repo to LiteSVM 0.18.4 and a newer Rust so its tests can run the
      v3 build; update the Solana version in CI to match.
- [x] Make the LiteSVM tests fail, not skip, when the `.so` is missing in CI.

## 2026-12-17: Explorer

- Redesigned the explorer as a dark dashboard. `/?demo` shows labelled sample
  data; without it the page reads live chain data.
- Fixed the home page decoding every program account as a repository; it now
  filters by the `RepositoryAccount` discriminator.
- Upgraded Next.js 16.4.0 to 16.5.3 for a security advisory.
