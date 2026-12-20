# ADR 0010: Finding repository contents from the chain

Status: **proposed**. Implemented and tested locally; the devnet program has not
been upgraded. Upgrading needs the project owner's approval.

## Context

`forge clone` learns the head commit from the chain but not where the files are.
The object-to-CID index and the attestation sidecars exist only on the machine that
pushed, so configuring IPFS does not by itself let anyone else clone or verify.

## Decision

Each push to IPFS uploads three files:

1. **Bundle**: the CARv1 of every object reachable from the head (unchanged).
2. **Attestations**: JSON, `{"version":1,"commits":{"<oid hex>":{"cbor":"<hex>","sig":"<hex>"}}}`.
3. **Manifest**: JSON naming the other two,
   `{"version":1,"head":"sha256:<hex>","bundle":"<cid>","attestations":"<cid>"}`.

The manifest is always well under one IPFS block, so its CID is CIDv1, raw codec,
SHA-256. Its 32-byte digest is enough to rebuild the CID, and it fits exactly in the
32 reserved bytes of `BranchAccount`.

A new instruction, `set_branch_manifest(manifest: [u8; 32], expected_head_seq: u64)`,
stores the digest. It requires the same role as `update_branch` (owner or
maintainer) and a matching `head_seq`. The CLI sends it in the same transaction as
`update_branch`, so the head and its manifest change together.

## Trust

The manifest is a hint about location, never evidence.

- The manifest's bytes must hash to the onchain digest.
- Every object is re-hashed and must match its Git OID, starting at the onchain head.
- Each attestation must hash to the `attestation_hash` stored in its commit account.

A maintainer who records a bad manifest can make a clone fail, but cannot make false
content verify.

## Consequences

- No account size change, migration or extra rent. Existing branches read as "no
  manifest" because the reserved bytes are zero.
- A branch moved by an older client keeps its previous manifest. Readers compare the
  manifest's `head` with the branch head and report it as out of date.
- Every push uploads the full reachable history. Incremental bundles can come later
  by raising the manifest version.
- Everything uploaded is public. There is no support for private repositories.

## Alternatives rejected

- **A new account per branch**: needs extra rent and another address to look up.
- **A memo in the push transaction**: no contract change, but public RPC nodes drop
  old transactions, so clones would eventually stop working.
- **A central index server**: contradicts the goal of not having to trust a host.
