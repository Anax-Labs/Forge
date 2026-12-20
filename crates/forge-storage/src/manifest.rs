//! Branch manifest and attestation file (ADR 0010).
//!
//! The manifest's SHA-256 is recorded onchain. It says where a branch's bundle
//! and attestations are stored. It is a hint: readers still re-hash everything.

use std::collections::BTreeMap;

use forge_object::hash::Oid;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::cid::Cid;
use crate::error::StorageError;

/// Format version of both documents.
pub const MANIFEST_VERSION: u32 = 1;

/// Locations of a branch's contents.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Manifest {
    /// Format version (currently 1).
    pub version: u32,
    /// Tagged oid of the branch head the bundle was built from.
    pub head: String,
    /// CID of the CARv1 bundle.
    pub bundle: String,
    /// CID of the [`AttestationFile`].
    pub attestations: String,
}

impl Manifest {
    /// Manifest for `head`.
    pub fn new(head: &Oid, bundle: impl Into<String>, attestations: impl Into<String>) -> Self {
        Self {
            version: MANIFEST_VERSION,
            head: head.to_tagged_string(),
            bundle: bundle.into(),
            attestations: attestations.into(),
        }
    }

    /// JSON bytes as uploaded.
    ///
    /// # Errors
    /// Returns [`StorageError::Json`].
    pub fn to_bytes(&self) -> Result<Vec<u8>, StorageError> {
        Ok(serde_json::to_vec(self)?)
    }

    /// Parses `bytes` after checking that they hash to the onchain `digest`.
    ///
    /// # Errors
    /// Returns [`StorageError::CidMismatch`] for other bytes, and parse or
    /// version errors.
    pub fn from_verified_bytes(bytes: &[u8], digest: &[u8; 32]) -> Result<Self, StorageError> {
        let expected = cid_of_digest(digest)?;
        let actual = Cid::of_raw_sha256(bytes);
        if actual != expected {
            return Err(StorageError::CidMismatch {
                expected: expected.to_multibase(),
                actual: actual.to_multibase(),
            });
        }
        let manifest: Self = serde_json::from_slice(bytes)?;
        check_version(manifest.version)?;
        Ok(manifest)
    }
}

/// SHA-256 of manifest bytes, as stored onchain.
pub fn manifest_digest(bytes: &[u8]) -> [u8; 32] {
    Sha256::digest(bytes).into()
}

/// CIDv1 (raw, sha2-256) for an onchain digest.
///
/// # Errors
/// Never in practice; the profile is fixed.
pub fn cid_of_digest(digest: &[u8; 32]) -> Result<Cid, StorageError> {
    let mut bytes = vec![
        crate::cid::CID_VERSION,
        crate::cid::CODEC_RAW,
        crate::cid::MULTIHASH_SHA2_256,
        32,
    ];
    bytes.extend_from_slice(digest);
    Cid::from_bytes(&bytes)
}

/// One commit's attestation sidecars, hex encoded.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AttestationEntry {
    /// Canonical CBOR attestation.
    pub cbor: String,
    /// Ed25519 signature.
    pub sig: String,
}

/// Attestations for every commit in a bundle, keyed by commit oid hex.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AttestationFile {
    /// Format version (currently 1).
    pub version: u32,
    /// Commit oid hex → sidecars.
    pub commits: BTreeMap<String, AttestationEntry>,
}

impl Default for AttestationFile {
    fn default() -> Self {
        Self {
            version: MANIFEST_VERSION,
            commits: BTreeMap::new(),
        }
    }
}

impl AttestationFile {
    /// Adds the sidecars of `oid`.
    pub fn insert(&mut self, oid: &Oid, cbor: &[u8], sig: &[u8]) {
        self.commits.insert(
            oid.to_hex(),
            AttestationEntry {
                cbor: hex::encode(cbor),
                sig: hex::encode(sig),
            },
        );
    }

    /// Sidecars of `oid` as `(cbor, sig)`, if present.
    ///
    /// # Errors
    /// Returns [`StorageError::InvalidIndex`] for malformed hex.
    pub fn get(&self, oid: &Oid) -> Result<Option<(Vec<u8>, Vec<u8>)>, StorageError> {
        let Some(entry) = self.commits.get(&oid.to_hex()) else {
            return Ok(None);
        };
        let decode =
            |s: &str| hex::decode(s).map_err(|err| StorageError::InvalidIndex(err.to_string()));
        Ok(Some((decode(&entry.cbor)?, decode(&entry.sig)?)))
    }

    /// JSON bytes as uploaded.
    ///
    /// # Errors
    /// Returns [`StorageError::Json`].
    pub fn to_bytes(&self) -> Result<Vec<u8>, StorageError> {
        Ok(serde_json::to_vec(self)?)
    }

    /// Parses an attestation file. Contents must still be checked against the
    /// onchain attestation hashes.
    ///
    /// # Errors
    /// Returns parse or version errors.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, StorageError> {
        let file: Self = serde_json::from_slice(bytes)?;
        check_version(file.version)?;
        Ok(file)
    }
}

fn check_version(version: u32) -> Result<(), StorageError> {
    if version == MANIFEST_VERSION {
        return Ok(());
    }
    Err(StorageError::InvalidIndex(format!(
        "unsupported manifest version {version}"
    )))
}

#[cfg(test)]
mod tests {
    use super::*;
    use forge_object::hash::HashAlgorithm;

    fn oid() -> Oid {
        Oid::new(HashAlgorithm::Sha256, HashAlgorithm::Sha256.digest(b"head")).unwrap()
    }

    #[test]
    fn manifest_roundtrip_is_bound_to_digest() {
        let manifest = Manifest::new(&oid(), "bafkrei-a", "bafkrei-b");
        let bytes = manifest.to_bytes().unwrap();
        let digest = manifest_digest(&bytes);
        assert_eq!(cid_of_digest(&digest).unwrap(), Cid::of_raw_sha256(&bytes));
        assert_eq!(
            Manifest::from_verified_bytes(&bytes, &digest).unwrap(),
            manifest
        );
        assert!(matches!(
            Manifest::from_verified_bytes(b"{}", &digest),
            Err(StorageError::CidMismatch { .. })
        ));
    }

    #[test]
    fn rejects_unknown_versions() {
        let mut manifest = Manifest::new(&oid(), "a", "b");
        manifest.version = 2;
        let bytes = manifest.to_bytes().unwrap();
        assert!(Manifest::from_verified_bytes(&bytes, &manifest_digest(&bytes)).is_err());
        assert!(AttestationFile::from_bytes(br#"{"version":9,"commits":{}}"#).is_err());
    }

    #[test]
    fn attestations_roundtrip() {
        let mut file = AttestationFile::default();
        file.insert(&oid(), &[1, 2], &[3; 64]);
        let parsed = AttestationFile::from_bytes(&file.to_bytes().unwrap()).unwrap();
        assert_eq!(parsed.get(&oid()).unwrap(), Some((vec![1, 2], vec![3; 64])));
        let other = Oid::new(HashAlgorithm::Sha256, vec![0; 32]).unwrap();
        assert_eq!(parsed.get(&other).unwrap(), None);
    }
}
