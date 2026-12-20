//! Pinata uploads and public IPFS gateway reads (ADR 0010).
//!
//! Uploads need a Pinata JWT. Reads go to public gateways, never carry the JWT,
//! and are untrusted: callers re-hash what they receive.

use crate::backend::{Locator, LocatorBackend, StorageBackend};
use crate::error::StorageError;
use crate::http::{HttpBody, HttpMethod, HttpRequest, HttpTransport};

/// Pinata v3 upload endpoint.
pub const PINATA_UPLOAD_URL: &str = "https://uploads.pinata.cloud/v3/files";
/// Gateways tried in order when none are configured.
pub const DEFAULT_GATEWAYS: [&str; 3] = [
    "https://gateway.pinata.cloud",
    "https://ipfs.io",
    "https://dweb.link",
];

/// Read-only access to IPFS through HTTP gateways.
pub struct GatewayClient<T> {
    gateways: Vec<String>,
    transport: T,
}

impl<T: HttpTransport> GatewayClient<T> {
    /// Gateways are origins such as `https://ipfs.io`, tried in order.
    pub fn new(gateways: Vec<String>, transport: T) -> Self {
        Self {
            gateways,
            transport,
        }
    }

    /// Returns the first response that `accept` turns into a value.
    ///
    /// A gateway that fails or returns unacceptable bytes is skipped, so one bad
    /// gateway cannot block a read.
    ///
    /// # Errors
    /// Returns the last failure when no gateway gives acceptable bytes.
    pub fn fetch<R>(
        &self,
        cid: &str,
        accept: impl Fn(&[u8]) -> Result<R, StorageError>,
    ) -> Result<R, StorageError> {
        if cid.is_empty() || !cid.bytes().all(|b| b.is_ascii_alphanumeric()) {
            return Err(StorageError::InvalidCid(cid.to_string()));
        }
        let mut last = StorageError::Config("no IPFS gateway configured".into());
        for gateway in &self.gateways {
            let result = self
                .transport
                .execute(&HttpRequest {
                    method: HttpMethod::Get,
                    url: format!("{}/ipfs/{cid}", gateway.trim_end_matches('/')),
                    headers: Vec::new(),
                    body: HttpBody::Empty,
                })
                .and_then(|response| accept(&response.body));
            match result {
                Ok(value) => return Ok(value),
                Err(err) => last = err,
            }
        }
        Err(last)
    }
}

/// Pinata pinning backend.
pub struct PinataClient<T> {
    jwt: String,
    gateway: GatewayClient<T>,
}

impl<T: HttpTransport> PinataClient<T> {
    /// `jwt` is sent only to [`PINATA_UPLOAD_URL`].
    pub fn new(jwt: impl Into<String>, gateway: GatewayClient<T>) -> Self {
        Self {
            jwt: jwt.into(),
            gateway,
        }
    }
}

impl<T: HttpTransport> StorageBackend for PinataClient<T> {
    fn provider_id(&self) -> &'static str {
        "pinata"
    }

    fn locator_backend(&self) -> LocatorBackend {
        LocatorBackend::Ipfs
    }

    fn put(&self, bytes: &[u8]) -> Result<Locator, StorageError> {
        let response = self.gateway.transport.execute(&HttpRequest {
            method: HttpMethod::Post,
            url: PINATA_UPLOAD_URL.into(),
            headers: vec![("Authorization".into(), format!("Bearer {}", self.jwt))],
            body: HttpBody::MultipartForm {
                fields: &[("network", "public")],
                field: "file",
                filename: "forge.bin",
                bytes,
            },
        })?;
        let value: serde_json::Value = serde_json::from_slice(&response.body)?;
        // Pinata documents the result both bare and wrapped in `data`.
        let id = value
            .get("data")
            .unwrap_or(&value)
            .get("cid")
            .and_then(serde_json::Value::as_str)
            .ok_or_else(|| StorageError::Http("Pinata response has no cid".into()))?;
        Ok(Locator {
            backend: LocatorBackend::Ipfs,
            provider: self.provider_id().into(),
            id: id.to_string(),
        })
    }

    fn get(&self, locator_id: &str) -> Result<Vec<u8>, StorageError> {
        self.gateway.fetch(locator_id, |bytes| Ok(bytes.to_vec()))
    }

    fn exists(&self, locator_id: &str) -> Result<bool, StorageError> {
        match self.get(locator_id) {
            Ok(_) => Ok(true),
            Err(StorageError::Http(msg)) if msg.contains("status 404") => Ok(false),
            Err(err) => Err(err),
        }
    }

    /// Unpinning is left to the Pinata dashboard, so a push never removes data.
    fn delete(&self, _locator_id: &str) -> Result<(), StorageError> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::http::{HttpResponse, MockTransport};

    fn ok(body: &[u8]) -> Result<HttpResponse, StorageError> {
        Ok(HttpResponse {
            status: 200,
            body: body.to_vec(),
        })
    }

    #[test]
    fn upload_is_authenticated_and_public() {
        for body in [r#"{"data":{"cid":"bafkreia"}}"#, r#"{"cid":"bafkreia"}"#] {
            let transport = MockTransport::new(move |req| {
                assert_eq!(req.url, PINATA_UPLOAD_URL);
                assert_eq!(
                    req.headers,
                    vec![("Authorization".to_string(), "Bearer secret".to_string())]
                );
                let HttpBody::MultipartForm { fields, bytes, .. } = req.body else {
                    panic!("expected a form");
                };
                assert_eq!(fields, &[("network", "public")]);
                assert_eq!(bytes, b"car");
                ok(body.as_bytes())
            });
            let client = PinataClient::new("secret", GatewayClient::new(vec![], transport));
            assert_eq!(client.put(b"car").unwrap().id, "bafkreia");
        }
    }

    #[test]
    fn reads_never_send_the_token() {
        let transport = MockTransport::new(|req| {
            assert!(req.headers.is_empty());
            assert_eq!(req.url, "https://gw.test/ipfs/bafkreia");
            ok(b"data")
        });
        let gateway = GatewayClient::new(vec!["https://gw.test/".into()], transport);
        let client = PinataClient::new("secret", gateway);
        assert_eq!(client.get("bafkreia").unwrap(), b"data");
    }

    #[test]
    fn skips_gateways_that_fail_or_lie() {
        let transport = MockTransport::new(|req| {
            if req.url.starts_with("https://down") {
                return Err(StorageError::Http("status 504".into()));
            }
            if req.url.starts_with("https://liar") {
                return ok(b"wrong");
            }
            ok(b"right")
        });
        let gateways = [
            "https://down.test",
            "https://liar.test",
            "https://good.test",
        ];
        let client = GatewayClient::new(gateways.map(String::from).to_vec(), transport);
        let accept = |bytes: &[u8]| {
            if bytes == b"right" {
                Ok(bytes.to_vec())
            } else {
                Err(StorageError::NotFound("wrong bytes".into()))
            }
        };
        assert_eq!(client.fetch("bafkreia", accept).unwrap(), b"right");
        assert!(client.fetch("../admin", accept).is_err());
    }
}
