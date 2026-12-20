# Deploying Forge

End-to-end deployment runbook: onchain program → CLI → explorer. For the history
of what was done and why, see [`deployment-log.md`](deployment-log.md).

## 0. Prerequisites

- Rust **1.99.1** (pinned via `rust-toolchain.toml`), Solana CLI 4.3.x, Anchor CLI
  **1.1.2**, Bun 1.4+.
- A devnet wallet with SOL (upgrade authority + fee payer).
- IPFS pinning endpoint(s) for real storage (optional for a single-machine demo).
- The **program keypair** — see step 2.

## 1. Build

```bash
cargo build-sbf --manifest-path programs/forge_repository/Cargo.toml
# Not `anchor build`: Anchor 1.1.2 forces platform tools v1.52, which cannot build v3.
```

### Check the artifact before deploying

The LiteSVM tests run against this `.so` and fail if it is missing. Make sure
`FORGE_SKIP_ONCHAIN_TESTS` is not set, or they are left out:

```bash
cargo test --workspace --locked
readelf -h target/deploy/forge_repository.so | grep Flags   # SBPF version
```

Devnet rejects new SBPF v0–v2 deployments (SIMD-0500), so the artifact must be
**v3**, the default in Solana CLI 4.3.1. Loading it in tests needs LiteSVM 0.18.4
or later.

## 2. Program keypair (critical)

`declare_id!`, `Anchor.toml`, and the local keypair must all be
`JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT`. The keypair is **git-ignored**, so
a fresh clone does not have it.

- **If you have the `JhgsYc…` keypair:** place it at
  `target/deploy/forge_repository-keypair.json`.
- **If you do not:** generate a new one and deliberately re-point everything.
  Do **not** run `anchor keys sync` (it silently rewrites the ID):

  ```bash
  solana-keygen new --no-bip39-passphrase -o target/deploy/forge_repository-keypair.json
  solana-keygen pubkey target/deploy/forge_repository-keypair.json
  # update declare_id! and BOTH [programs.localnet] / [programs.devnet] in
  # Anchor.toml to the new pubkey, then rebuild
  anchor build
  ```

`anchor deploy` requires the keypair to match `declare_id!`.

`cargo clean` deletes `target/`, so keep a copy outside the repo (for example
`~/.config/solana/forge/`, mode 600) and an encrypted offline backup.

## 3. Fund and deploy to devnet

```bash
solana config set --url devnet
solana airdrop 2          # or https://faucet.solana.com if rate-limited
solana balance            # program rent is ~1.1 SOL; keep some headroom
solana program deploy target/deploy/forge_repository.so \
  --program-id target/deploy/forge_repository-keypair.json --url devnet
# or: anchor deploy --provider.cluster devnet
solana program show JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT --url devnet
```

For an upgrade, first extend the program if the new `.so` is larger than the live
one: `solana program extend <PROGRAM_ID> 10240 --url devnet`.

Verify that the chain holds the file you tested, then back up the `.so`, the
program keypair and the upgrade-authority keypair outside the repo:

```bash
solana program dump <PROGRAM_ID> /tmp/onchain.so --url devnet
cmp -n "$(stat -c %s target/deploy/forge_repository.so)" \
  /tmp/onchain.so target/deploy/forge_repository.so && echo match
```

## 4. Configure the CLI

```bash
export FORGE_RPC="https://devnet.helius-rpc.com/?api-key=..."
export FORGE_PROGRAM_ID="JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT"

# Storage (optional; without these the CLI uses two local CAS directories).
export FORGE_PINATA_JWT="..."                        # publish files through Pinata
export FORGE_IPFS_API="http://127.0.0.1:5001"        # or through a Kubo node
export FORGE_IPFS_API_2="http://other-host:5001"     # second Kubo node (optional)
export FORGE_IPFS_GATEWAYS="https://ipfs.filebase.io" # gateways for reading (optional)
export FORGE_ARWEAVE_URL="https://node2.irys.xyz"    # tag checkpoints (optional)
export FORGE_STORAGE="/path/to/shared-cas"           # optional shared CAS root
```

With `FORGE_PINATA_JWT` or `FORGE_IPFS_API` set, a push publishes the files
publicly and records their location onchain
([ADR 0010](adr/0010-branch-manifest.md)). This needs a program that has
`set_branch_manifest`; against an older program the push fails at the branch update.
Keep the JWT out of git. Reading and cloning need no key.

The CLI signs with a **repo-local** wallet at `.forge/id.json` (created by
`forge init`), not `~/.config/solana/id.json`. Fund it for pushes:

```bash
solana airdrop 2 "$(solana-keygen pubkey .forge/id.json)" --url devnet
```

## 5. Run it end-to-end

```bash
cargo build --release -p forge     # binary at target/release/forge

forge init && forge add . && forge commit -m "Initial protocol" && forge push
forge clone <repo-pda> forge2 && (cd forge2 && forge verify)
forge permissions set <wallet> writer
forge tag v1.0.0 --checkpoint
forge verify-program <program-id>  # VERIFIED / MISMATCH / UNVERIFIED_CLAIM
```

## 6. Deploy the explorer (`web/`)

**Vercel (simplest):** import the repo, set **Root Directory** to `web`, build
command `bun run build`, and environment:

```
NEXT_PUBLIC_FORGE_RPC=https://devnet.helius-rpc.com/?api-key=...   # website-only key
NEXT_PUBLIC_FORGE_PROGRAM_ID=JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT
NEXT_PUBLIC_FORGE_IPFS_GATEWAYS=https://ipfs.filebase.io   # optional, comma separated
```

`NEXT_PUBLIC_` values are visible to every visitor. Use a Helius key made
only for the website, and first limit it to the site's domain (API Keys → Access control →
Allowed Domains). Requests from other domains should then return HTTP 403.

**Self-host:**

```bash
cd web && bun install && bun run build && bun run start   # http://localhost:3000
```

## 7. Release the CLI

Pushing a tag such as `v0.1.0-beta.1` builds the CLI for Linux (x86_64) and macOS
(Apple silicon) and creates a GitHub pre-release
([`release.yml`](../.github/workflows/release.yml)).

## 8. Optional indexer (`indexer/`)

```bash
FORGE_RPC=... FORGE_PROGRAM_ID=... bun run src/index.ts   # writes .forge-index.json
```

Non-authoritative cache only — never a dependency of verification.

## Gotchas

- **Rent/SOL:** program deploy needs ~2–3 SOL of (recoverable) rent; devnet
  airdrops are rate-limited.
- **Keypair drift:** the most common failure is `declare_id!` ↔ keypair mismatch
  (step 2).
- **Availability, not size, is the storage risk:** if nothing pins the blobs,
  history is provable but not fetchable. Use ≥2 pins (or Arweave for tags).
- **Upgrade authority:** `anchor deploy` uses `~/.config/solana/id.json`; keep it
  safe (or set a Squads multisig as owner).
- **Live parameters:** `lamports_per_byte` and transaction-size activation
  change over time; re-verify before benchmarking (`docs/benchmark.md`).
