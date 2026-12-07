use crate::error::{Result, SzzError};
use crate::manifest::ServerManifest;
use crate::paths::SzzPaths;
use reqwest::header::{HeaderValue, IF_MODIFIED_SINCE, IF_NONE_MATCH};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(1);

fn shared_http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(reqwest::Client::new)
}

/// Timeout for catalog and manifest network requests.
pub const CATALOG_NETWORK_TIMEOUT: Duration = Duration::from_secs(5);

/// Launcher SemVer string sent to the backend via `X-Szz-Version`.
pub const LAUNCHER_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Fixed download URL shown to outdated clients until the Phase 6 auto-updater lands.
pub const LAUNCHER_DOWNLOAD_URL: &str = "https://szz.nz/download";

/// Fallback message displayed when a 426 response omits or fails to parse a JSON message.
pub const DEFAULT_UPGRADE_REQUIRED_MESSAGE: &str =
    "현재 런처 버전은 더 이상 지원되지 않습니다. 최신 버전으로 업데이트해 주세요.";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpgradeRequiredInfo {
    pub current_version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_version: Option<String>,
    pub download_url: String,
    pub message: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpgradeRequiredPayload {
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    min_version: Option<String>,
}

fn non_empty_trimmed(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

async fn parse_upgrade_required_response(resp: reqwest::Response) -> UpgradeRequiredInfo {
    let payload = resp
        .text()
        .await
        .ok()
        .and_then(|body| serde_json::from_str::<UpgradeRequiredPayload>(&body).ok());

    let (min_version, message) = match payload {
        Some(p) => (
            non_empty_trimmed(p.min_version),
            non_empty_trimmed(p.message)
                .unwrap_or_else(|| DEFAULT_UPGRADE_REQUIRED_MESSAGE.to_string()),
        ),
        None => (None, DEFAULT_UPGRADE_REQUIRED_MESSAGE.to_string()),
    };

    UpgradeRequiredInfo {
        current_version: LAUNCHER_VERSION.to_string(),
        min_version,
        download_url: LAUNCHER_DOWNLOAD_URL.to_string(),
        message,
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteCatalog {
    pub version: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
    #[serde(default)]
    pub servers: Vec<RemoteCatalogServerEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteCatalogServerEntry {
    pub id: String,
    pub name: String,
    pub tagline: String,
    pub manifest_url: String,
    pub latest_manifest_version: u32,
    #[serde(default)]
    pub verified: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub live_players: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<RemoteServerStatusKind>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogCacheMeta {
    pub etag: Option<String>,
    pub last_modified: Option<String>,
    pub fetched_at: u64,
}

#[derive(Debug, Clone)]
pub struct CatalogFetchOutput {
    pub catalog: RemoteCatalog,
    pub is_offline: bool,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RemoteServerStatusKind {
    Online,
    Offline,
    #[serde(other)]
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteServerStatus {
    pub status: RemoteServerStatusKind,
    #[serde(default)]
    pub live_players: Option<i32>,
    #[serde(default)]
    pub max_players: Option<i32>,
}

impl RemoteServerStatus {
    pub fn unknown() -> Self {
        Self {
            status: RemoteServerStatusKind::Unknown,
            live_players: None,
            max_players: None,
        }
    }
}

/// Validates that the URL scheme is strictly http or https to prevent SSRF and unsafe protocol execution.
pub fn validate_url_scheme(raw_url: &str) -> Result<Url> {
    let parsed = Url::parse(raw_url).map_err(|e| SzzError::Config(format!("Invalid URL '{}': {}", raw_url, e)))?;
    let scheme = parsed.scheme().to_ascii_lowercase();
    if scheme != "http" && scheme != "https" {
        return Err(SzzError::Config(format!(
            "Unsupported URL scheme '{}' in '{}'. Only http and https are allowed.",
            scheme, raw_url
        )));
    }
    Ok(parsed)
}

pub(crate) fn parse_clean_http_url(raw_url: &str) -> Option<Url> {
    let parsed = validate_url_scheme(raw_url).ok()?;
    if !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.query().is_some()
        || parsed.fragment().is_some()
    {
        return None;
    }
    Some(parsed)
}

/// Returns true when both URLs use `http`/`https` and share the exact same origin.
pub fn urls_share_origin(a: &str, b: &str) -> bool {
    let (Ok(url_a), Ok(url_b)) = (validate_url_scheme(a), validate_url_scheme(b)) else {
        return false;
    };
    url_a.origin() == url_b.origin()
}

fn load_json_file<T: serde::de::DeserializeOwned>(path: &Path) -> Option<T> {
    let data = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&data).ok()
}

/// Loads the cached `catalog.json` from `paths.catalog_cache_file()`, if present and valid.
pub fn load_cached_catalog(cache_file: &Path) -> Option<RemoteCatalog> {
    load_json_file(cache_file)
}

/// Loads the cache metadata (`catalog.meta.json`) from `paths.catalog_meta_file()`.
pub fn load_cache_meta(meta_file: &Path) -> Option<CatalogCacheMeta> {
    load_json_file(meta_file)
}

/// Atomically persists `catalog.json` and `catalog.meta.json` to disk.
pub fn save_cached_catalog(
    paths: &SzzPaths,
    raw_json: &str,
    etag: Option<String>,
    last_modified: Option<String>,
) -> Result<()> {
    let cache_dir = paths.cache_dir();
    std::fs::create_dir_all(&cache_dir).map_err(|source| SzzError::Io {
        path: cache_dir.clone(),
        source,
    })?;

    let nonce = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let temp_catalog = cache_dir.join(format!("catalog.tmp-{}-{}", pid, nonce));
    let temp_meta = cache_dir.join(format!("catalog.meta.tmp-{}-{}", pid, nonce));

    std::fs::write(&temp_catalog, raw_json.as_bytes()).map_err(|source| SzzError::Io {
        path: temp_catalog.clone(),
        source,
    })?;

    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let meta = CatalogCacheMeta {
        etag,
        last_modified,
        fetched_at: now,
    };
    let meta_json = serde_json::to_string_pretty(&meta)?;
    std::fs::write(&temp_meta, meta_json.as_bytes()).map_err(|source| SzzError::Io {
        path: temp_meta.clone(),
        source,
    })?;

    let target_catalog = paths.catalog_cache_file();
    let target_meta = paths.catalog_meta_file();

    std::fs::rename(&temp_catalog, &target_catalog).map_err(|source| SzzError::Io {
        path: target_catalog,
        source,
    })?;
    std::fs::rename(&temp_meta, &target_meta).map_err(|source| SzzError::Io {
        path: target_meta,
        source,
    })?;

    Ok(())
}

/// Fetches the remote server catalog, using ETag and Last-Modified conditional requests.
///
/// Returns cached data on `304 Not Modified`, or gracefully falls back to local cache
/// with `is_offline = true` on network failure.
pub async fn fetch_remote_catalog(
    client: &reqwest::Client,
    paths: &SzzPaths,
    url: &str,
) -> Result<CatalogFetchOutput> {
    let parsed_url = validate_url_scheme(url)?;
    let cache_file = paths.catalog_cache_file();
    let meta_file = paths.catalog_meta_file();
    let cached_opt = load_cached_catalog(&cache_file);
    let meta = if cached_opt.is_some() {
        load_cache_meta(&meta_file)
    } else {
        // If cached catalog.json is missing or invalid, purge stale meta to avoid 304 desync
        let _ = std::fs::remove_file(&meta_file);
        None
    };

    let mut req = client
        .get(parsed_url.clone())
        .timeout(CATALOG_NETWORK_TIMEOUT)
        .header("X-Szz-Version", LAUNCHER_VERSION);
    if let Some(ref m) = meta {
        if let Some(ref etag) = m.etag {
            if let Ok(val) = HeaderValue::from_str(etag) {
                req = req.header(IF_NONE_MATCH, val);
            }
        }
        if let Some(ref lm) = m.last_modified {
            if let Ok(val) = HeaderValue::from_str(lm) {
                req = req.header(IF_MODIFIED_SINCE, val);
            }
        }
    }

    match req.send().await {
        Ok(resp) => {
            let status = resp.status();
            if status == reqwest::StatusCode::UPGRADE_REQUIRED {
                return Err(SzzError::UpgradeRequired(
                    parse_upgrade_required_response(resp).await,
                ));
            }
            if status == reqwest::StatusCode::NOT_MODIFIED {
                if let Some(cached) = cached_opt {
                    return Ok(CatalogFetchOutput {
                        catalog: cached,
                        is_offline: false,
                        from_cache: true,
                    });
                }
                // Corrupted cache on 304: clean meta to recover on next request
                let _ = std::fs::remove_file(&meta_file);
                return Err(SzzError::Runtime(
                    "Server responded 304 Not Modified, but local cached catalog is unreadable".to_string(),
                ));
            } else if status.is_success() {
                let etag = resp
                    .headers()
                    .get(reqwest::header::ETAG)
                    .and_then(|v| v.to_str().ok())
                    .map(|s| s.to_string());
                let last_modified = resp
                    .headers()
                    .get(reqwest::header::LAST_MODIFIED)
                    .and_then(|v| v.to_str().ok())
                    .map(|s| s.to_string());

                let text = resp.text().await.map_err(|e| SzzError::Network {
                    url: url.to_string(),
                    source: e,
                })?;

                let catalog: RemoteCatalog = serde_json::from_str(&text)?;
                let _ = save_cached_catalog(paths, &text, etag, last_modified);

                return Ok(CatalogFetchOutput {
                    catalog,
                    is_offline: false,
                    from_cache: false,
                });
            }

            // Non-success status code (4xx, 5xx): attempt fallback to cached catalog
            if let Some(cached) = cached_opt {
                return Ok(CatalogFetchOutput {
                    catalog: cached,
                    is_offline: true,
                    from_cache: true,
                });
            }

            Err(SzzError::Runtime(format!(
                "Failed to fetch catalog from '{}': HTTP status {}",
                url, status
            )))
        }
        Err(e) => {
            // Network failure or DNS error: fallback to local cache if present
            if let Some(cached) = cached_opt {
                return Ok(CatalogFetchOutput {
                    catalog: cached,
                    is_offline: true,
                    from_cache: true,
                });
            }

            Err(SzzError::Network {
                url: url.to_string(),
                source: e,
            })
        }
    }
}

/// Downloads and validates a remote server manifest from its `manifest_url`.
pub async fn fetch_server_manifest(client: &reqwest::Client, manifest_url: &str) -> Result<ServerManifest> {
    let parsed_url = validate_url_scheme(manifest_url)?;
    let resp = client
        .get(parsed_url)
        .timeout(CATALOG_NETWORK_TIMEOUT)
        .header("X-Szz-Version", LAUNCHER_VERSION)
        .send()
        .await
        .map_err(|e| SzzError::Network {
            url: manifest_url.to_string(),
            source: e,
        })?;

    if resp.status() == reqwest::StatusCode::UPGRADE_REQUIRED {
        return Err(SzzError::UpgradeRequired(
            parse_upgrade_required_response(resp).await,
        ));
    }

    if !resp.status().is_success() {
        return Err(SzzError::Runtime(format!(
            "Failed to fetch manifest from '{}': HTTP status {}",
            manifest_url,
            resp.status()
        )));
    }

    let text = resp.text().await.map_err(|e| SzzError::Network {
        url: manifest_url.to_string(),
        source: e,
    })?;

    let manifest: ServerManifest = text.parse()?;
    Ok(manifest)
}

/// Convenience function that uses a shared HTTP client to fetch the remote catalog.
pub async fn fetch_catalog_default(paths: &SzzPaths, url: &str) -> Result<CatalogFetchOutput> {
    fetch_remote_catalog(shared_http_client(), paths, url).await
}

/// Convenience function that uses a shared HTTP client to fetch a server manifest.
pub async fn fetch_server_manifest_default(manifest_url: &str) -> Result<ServerManifest> {
    fetch_server_manifest(shared_http_client(), manifest_url).await
}

/// Fetches server live status from backend API `/api/v1/servers/:id/status`,
/// propagating `SzzError::UpgradeRequired` on HTTP 426 while falling back to
/// `RemoteServerStatus::unknown()` on other errors so client launches are never blocked.
pub async fn fetch_server_status_checked(
    client: &reqwest::Client,
    api_base: &str,
    server_id: &str,
) -> Result<RemoteServerStatus> {
    if server_id.len() > 64 || crate::instance::validate_instance_id(server_id).is_err() {
        return Ok(RemoteServerStatus::unknown());
    }

    let Some(mut parsed_endpoint) = parse_clean_http_url(api_base) else {
        return Ok(RemoteServerStatus::unknown());
    };

    let base_path = parsed_endpoint.path().trim_end_matches('/').to_string();
    parsed_endpoint.set_path(&format!("{}/api/v1/servers/{}/status", base_path, server_id));

    let resp = match client
        .get(parsed_endpoint)
        .timeout(CATALOG_NETWORK_TIMEOUT)
        .header("X-Szz-Version", LAUNCHER_VERSION)
        .send()
        .await
    {
        Ok(r) if r.status() == reqwest::StatusCode::UPGRADE_REQUIRED => {
            return Err(SzzError::UpgradeRequired(
                parse_upgrade_required_response(r).await,
            ));
        }
        Ok(r) if r.status().is_success() => r,
        _ => return Ok(RemoteServerStatus::unknown()),
    };

    Ok(match resp.json::<RemoteServerStatus>().await {
        Ok(parsed) => parsed,
        Err(_) => RemoteServerStatus::unknown(),
    })
}

/// Fetches server live status from backend API `/api/v1/servers/:id/status`.
/// Falls back to `RemoteServerStatus::unknown()` on invalid inputs, non-2xx responses,
/// parse failures, or network errors so client launches are never blocked.
pub async fn fetch_server_status(
    client: &reqwest::Client,
    api_base: &str,
    server_id: &str,
) -> RemoteServerStatus {
    fetch_server_status_checked(client, api_base, server_id)
        .await
        .unwrap_or_else(|_| RemoteServerStatus::unknown())
}

/// Fetches checked server status using the configured API base URL, returning `Ok(unknown)`
/// when configured with a static catalog URL.
pub async fn fetch_server_status_checked_default(server_id: &str) -> Result<RemoteServerStatus> {
    let Some(api_base) = crate::config::api_base_url() else {
        return Ok(RemoteServerStatus::unknown());
    };
    fetch_server_status_checked(shared_http_client(), &api_base, server_id).await
}

/// Fetches server status using the configured API base URL, or immediately returns
/// `unknown` when configured with a static catalog URL.
pub async fn fetch_server_status_default(server_id: &str) -> RemoteServerStatus {
    fetch_server_status_checked_default(server_id)
        .await
        .unwrap_or_else(|_| RemoteServerStatus::unknown())
}
