# Beta checklist

**Done when:** someone on another computer can install Forge, clone a repository,
see `VERIFIED`, push their own repository, and read its code on the website.

## Done

- [x] Contract live on devnet
- [x] Website live with real data
- [x] CLI push, clone and verify working on one computer
- [x] `forge add .` and `forge init --name`
- [x] New-user guide and deployment docs

## 1. Tests

- [x] Upgrade LiteSVM, Rust and CI's Solana version so tests run the v3 contract
- [x] Make onchain tests fail, not skip, when the program is not built

## 2. Cloning from any computer

The object-to-CID index and the attestation files exist only on the author's
computer, so configuring IPFS alone is not enough.

- [x] Design how the storage address is recorded onchain
      ([ADR 0010](adr/0010-branch-manifest.md))
- [x] Approve the design
- [x] Upload files and attestations together
- [x] Record the storage address on Solana
- [x] Upgrade the devnet program
- [x] Support Pinata authentication (used for real on 2026-12-20)
- [x] Clone through a public gateway, without running IPFS
- [x] Test a clone on a second computer

## 3. Website

- [x] Show commit messages (appear once a repository has published files)
- [x] File browser and README view (same condition)
- [x] Correct the cost per commit
- [x] Label the site "Beta, devnet, unaudited"
- [x] Put these changes on the live site (copy to `arynothic/forge-web`)
- [x] Use a dedicated RPC key
- [ ] Connect Vercel to `Anax-Labs/Forge`

## 4. Install

- [x] Default the CLI to devnet
- [x] Release workflow for ready-made downloads
- [x] Publish the first release (`v0.1.0-beta.1`), then `v0.1.0-beta.2`
- [x] Try the Mac download on a real Mac

## 5. Launch

- [x] Add a licence (Apache-2.0)
- [x] Host Forge's own code on Forge as the showcase repository
- [ ] Have a new person follow the guide from start to finish

## Needed from the project owner

- [x] Pinata account
- [x] Helius account
- [x] Licence choice
- [x] Off-machine copy of the keypair backup

## After the beta

Mainnet, security audit, multisig upgrades, cheaper commits, TypeScript client,
pull requests.
