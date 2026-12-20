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
- [ ] Approve the design
- [x] Upload files and attestations together
- [x] Record the storage address on Solana (tested locally only)
- [ ] Upgrade the devnet program
- [x] Support Pinata authentication (mocked tests; not tried with a real account)
- [x] Clone through a public gateway, without running IPFS
- [ ] Test a clone on a second computer

## 3. Website

- [x] Show commit messages (appear once a repository has published files)
- [x] File browser and README view (same condition)
- [x] Correct the cost per commit
- [x] Label the site "Beta, devnet, unaudited"
- [ ] Put these changes on the live site (copy to `arynothic/forge-web`)
- [ ] Use a dedicated RPC key
- [ ] Connect Vercel to `Anax-Labs/Forge`

## 4. Install

- [x] Default the CLI to devnet
- [x] Release workflow for ready-made downloads (not run yet)
- [ ] Publish the first release by pushing a version tag

## 5. Launch

- [ ] Add a licence
- [ ] Host Forge's own code on Forge as the showcase repository
- [ ] Have a new person follow the guide from start to finish

## Needed from the project owner

- [ ] Pinata account
- [ ] Helius account
- [ ] Licence choice
- [ ] Off-machine copy of the keypair backup

## After the beta

Mainnet, security audit, multisig upgrades, cheaper commits, TypeScript client,
pull requests.
