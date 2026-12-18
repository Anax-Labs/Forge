# Deployment log

Chronological record of what was done, what broke, and why. The reusable steps
live in [`deploy.md`](deploy.md). Newest entry first. Never record seed phrases,
keypair contents, or private RPC keys here.

## Current state

| Item | Value |
|---|---|
| Program ID | `JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT` |
| Devnet program | **Live** since 2026-12-18 (slot 534352255) |
| Upgrade authority | `4FbMC8x7rfd8ddapbvTpLJ7x48qbHawgDj2xUJdvFXY7` |
| ProgramData | `spZkP6Ms4BcKHSarbcuAN4MsQiVCeKJf1xCtAw8D9gy` |
| Explorer | Live on Vercel, root directory `web`, default env values |
| Toolchain used | Solana CLI 4.3.1, Anchor CLI 1.1.2, Rust 1.89.0 |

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
- [ ] Copy the keypair backup to encrypted storage off the deploy machine.
- [ ] Generate and publish the IDL (`anchor build` has not been run here).
- [ ] Redeploy the explorer so it picks up the new program ID.
- [ ] Move the repo to LiteSVM 0.18.4 and a newer Rust so its tests can run the
      v3 build; update the Solana version in CI to match.
- [ ] Make the LiteSVM tests fail, not skip, when the `.so` is missing in CI.

## 2026-12-17: Explorer

- Redesigned the explorer as a dark dashboard. `/?demo` shows labelled sample
  data; without it the page reads live chain data.
- Fixed the home page decoding every program account as a repository; it now
  filters by the `RepositoryAccount` discriminator.
- Upgraded Next.js 16.4.0 to 16.5.3 for a security advisory.
