use std::sync::{Arc, Mutex};
use szz_core::catalog::{
    fetch_remote_catalog, fetch_server_manifest, fetch_server_status,
    fetch_server_status_checked, load_cached_catalog, load_cache_meta, save_cached_catalog,
    urls_share_origin, validate_url_scheme, RemoteCatalog, RemoteServerStatusKind,
    LAUNCHER_DOWNLOAD_URL, LAUNCHER_VERSION,
};
use szz_core::SzzError;
use szz_core::config::{catalog_url, derive_api_base_url};
use szz_core::paths::SzzPaths;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

#[test]
fn test_validate_url_scheme() {
    assert!(validate_url_scheme("https://catalog.szz-mc.net/catalog.json").is_ok());
    assert!(validate_url_scheme("http://localhost:8080/servers").is_ok());

    assert!(validate_url_scheme("file:///etc/passwd").is_err());
    assert!(validate_url_scheme("javascript:alert(1)").is_err());
    assert!(validate_url_scheme("data:text/html,<html>").is_err());
    assert!(validate_url_scheme("ftp://files.example.com/catalog.json").is_err());
    assert!(validate_url_scheme("not-a-valid-url").is_err());
}

#[test]
fn test_catalog_serialization_and_deserialization() {
    let json = r#"{
        "version": 1,
        "updatedAt": "2026-10-27T12:00:00Z",
        "servers": [
            {
                "id": "szz-test-fabric",
                "name": "SZZ 테스트 서버",
                "tagline": "테스트 서버 설명",
                "manifestUrl": "https://cdn.example.com/servers/szz-test-fabric/manifest.json",
                "latestManifestVersion": 3,
                "verified": true
            }
        ]
    }"#;

    let catalog: RemoteCatalog = serde_json::from_str(json).expect("should parse catalog json");
    assert_eq!(catalog.version, 1);
    assert_eq!(catalog.servers.len(), 1);
    let srv = &catalog.servers[0];
    assert_eq!(srv.id, "szz-test-fabric");
    assert_eq!(srv.name, "SZZ 테스트 서버");
    assert_eq!(srv.latest_manifest_version, 3);
    assert!(srv.verified);

    let serialized = serde_json::to_string(&catalog).unwrap();
    assert!(serialized.contains("szz-test-fabric"));
    assert!(!serialized.contains("bannerUrl"));
    assert!(!serialized.contains("recommendedMemoryMb"));
    assert!(!serialized.contains("tags"));
    assert!(!serialized.contains("livePlayers"));
    assert!(!serialized.contains("status"));
}

#[test]
fn test_catalog_entry_parses_optional_live_and_tag_fields() {
    let json = r#"{
        "version": 1,
        "servers": [
            {
                "id": "cobblemon-1-21-1",
                "name": "코블몬",
                "tagline": "모험 서버",
                "manifestUrl": "https://cdn.szz.nz/servers/cobblemon/manifest.json",
                "latestManifestVersion": 2,
                "verified": true,
                "tags": ["pokemon", "rpg"],
                "livePlayers": 42,
                "status": "online"
            }
        ]
    }"#;

    let catalog: RemoteCatalog = serde_json::from_str(json).expect("should parse extended fields");
    let srv = &catalog.servers[0];
    assert_eq!(srv.tags, vec!["pokemon".to_string(), "rpg".to_string()]);
    assert_eq!(srv.live_players, Some(42));
    assert_eq!(srv.status, Some(RemoteServerStatusKind::Online));
}

#[test]
fn test_cache_lifecycle_and_atomic_save() {
    let temp = TempDir::new().unwrap();
    let paths = SzzPaths::custom(temp.path());

    let json = r#"{
        "version": 1,
        "servers": [
            {
                "id": "demo-server",
                "name": "Demo",
                "tagline": "Demo Tagline",
                "manifestUrl": "https://cdn.example.com/manifest.json",
                "latestManifestVersion": 1,
                "verified": false
            }
        ]
    }"#;

    // Initially no cache
    assert!(load_cached_catalog(&paths.catalog_cache_file()).is_none());
    assert!(load_cache_meta(&paths.catalog_meta_file()).is_none());

    // Save with ETag
    save_cached_catalog(
        &paths,
        json,
        Some("\"etag-hash-12345\"".to_string()),
        Some("Wed, 21 Oct 2026 07:28:00 GMT".to_string()),
    )
    .expect("save should succeed");

    // Load back
    let cached = load_cached_catalog(&paths.catalog_cache_file()).expect("cache should exist");
    assert_eq!(cached.servers.len(), 1);
    assert_eq!(cached.servers[0].id, "demo-server");

    let meta = load_cache_meta(&paths.catalog_meta_file()).expect("meta should exist");
    assert_eq!(meta.etag, Some("\"etag-hash-12345\"".to_string()));
    assert_eq!(meta.last_modified, Some("Wed, 21 Oct 2026 07:28:00 GMT".to_string()));
    assert!(meta.fetched_at > 0);
}

#[tokio::test]
async fn test_fetch_remote_catalog_offline_fallback() {
    let temp = TempDir::new().unwrap();
    let paths = SzzPaths::custom(temp.path());
    let client = reqwest::Client::new();

    // 1. Unreachable URL without cache returns error
    let unreachable_url = "http://127.0.0.1:54321/catalog.json";
    let res = fetch_remote_catalog(&client, &paths, unreachable_url).await;
    assert!(res.is_err(), "should fail without local cache");

    // 2. Pre-seed local cache
    let json = r#"{
        "version": 1,
        "servers": [
            {
                "id": "cached-srv",
                "name": "Cached Server",
                "tagline": "Offline Tagline",
                "manifestUrl": "https://example.com/manifest.json",
                "latestManifestVersion": 2,
                "verified": true
            }
        ]
    }"#;
    save_cached_catalog(&paths, json, None, None).unwrap();

    // 3. Unreachable URL with existing cache falls back gracefully
    let res_fallback = fetch_remote_catalog(&client, &paths, unreachable_url)
        .await
        .expect("should fall back to local cache");

    assert!(res_fallback.is_offline);
    assert!(res_fallback.from_cache);
    assert_eq!(res_fallback.catalog.servers.len(), 1);
    assert_eq!(res_fallback.catalog.servers[0].id, "cached-srv");
}

#[test]
fn test_config_catalog_url_env_resolution() {
    // Runtime override takes highest precedence
    std::env::set_var("SZZ_CATALOG_URL", "https://custom.cdn.net/custom-catalog.json");
    assert_eq!(catalog_url(), "https://custom.cdn.net/custom-catalog.json");
    std::env::remove_var("SZZ_CATALOG_URL");

    // Fallback returns either runtime .env or DEFAULT_CATALOG_URL
    let fallback = catalog_url();
    assert!(!fallback.is_empty());
}

#[test]
fn test_derive_api_base_url_cases() {
    assert_eq!(
        derive_api_base_url("https://api.szz.nz/api/v1/servers"),
        Some("https://api.szz.nz".to_string())
    );
    assert_eq!(
        derive_api_base_url("https://api.szz.nz/proxy/api/v1/servers/"),
        Some("https://api.szz.nz/proxy".to_string())
    );
    assert_eq!(
        derive_api_base_url("http://[::1]:3000/api/v1/servers"),
        Some("http://[::1]:3000".to_string())
    );
    assert_eq!(derive_api_base_url("https://catalog.szz-mc.net/catalog.json"), None);
    assert_eq!(derive_api_base_url("https://user:pass@api.szz.nz/api/v1/servers"), None);
    assert_eq!(derive_api_base_url("https://api.szz.nz/api/v1/servers?sort=players"), None);
    assert_eq!(derive_api_base_url("ftp://api.szz.nz/api/v1/servers"), None);
}

async fn spawn_one_shot_http_server(
    status_line: &str,
    body: &str,
) -> (String, Arc<Mutex<Option<String>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let captured_req = Arc::new(Mutex::new(None));
    let captured_clone = captured_req.clone();
    let status_owned = status_line.to_string();
    let body_owned = body.to_string();

    tokio::spawn(async move {
        if let Ok((mut stream, _)) = listener.accept().await {
            let mut buf = [0u8; 4096];
            let n = stream.read(&mut buf).await.unwrap_or(0);
            let req_text = String::from_utf8_lossy(&buf[..n]).to_string();
            *captured_clone.lock().unwrap() = Some(req_text);

            let resp = format!(
                "{}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                status_owned,
                body_owned.len(),
                body_owned
            );
            let _ = stream.write_all(resp.as_bytes()).await;
            let _ = stream.shutdown().await;
        }
    });

    (format!("http://{}", addr), captured_req)
}

#[tokio::test]
async fn test_fetch_server_status_online_offline_and_fallbacks() {
    let client = reqwest::Client::builder().no_proxy().build().unwrap();

    // 1. Online response (extra fields like latencyMs ignored safely, X-Szz-Version sent)
    let (online_base, captured_req) = spawn_one_shot_http_server(
        "HTTP/1.1 200 OK",
        r#"{"serverId":"cobblemon-1-21-1","status":"online","livePlayers":12,"maxPlayers":100,"latencyMs":null}"#,
    )
    .await;
    let online_status = fetch_server_status(&client, &online_base, "cobblemon-1-21-1").await;
    assert_eq!(online_status.status, RemoteServerStatusKind::Online);
    assert_eq!(online_status.live_players, Some(12));
    assert_eq!(online_status.max_players, Some(100));

    let raw_req = captured_req.lock().unwrap().clone().unwrap_or_default().to_ascii_lowercase();
    assert!(raw_req.contains("get /api/v1/servers/cobblemon-1-21-1/status"));
    assert!(raw_req.contains(&format!("x-szz-version: {}", env!("CARGO_PKG_VERSION").to_ascii_lowercase())));

    // 2. Offline response with nullable players
    let (offline_base, _) = spawn_one_shot_http_server(
        "HTTP/1.1 200 OK",
        r#"{"status":"offline","livePlayers":null,"maxPlayers":null}"#,
    )
    .await;
    let offline_status = fetch_server_status(&client, &offline_base, "offline-srv").await;
    assert_eq!(offline_status.status, RemoteServerStatusKind::Offline);
    assert_eq!(offline_status.live_players, None);
    assert_eq!(offline_status.max_players, None);

    // 3. 404 / 500 / malformed JSON -> Unknown
    let (not_found_base, _) = spawn_one_shot_http_server("HTTP/1.1 404 Not Found", "{}").await;
    assert_eq!(
        fetch_server_status(&client, &not_found_base, "missing-srv").await.status,
        RemoteServerStatusKind::Unknown
    );

    let (server_err_base, _) =
        spawn_one_shot_http_server("HTTP/1.1 500 Internal Server Error", "{}").await;
    assert_eq!(
        fetch_server_status(&client, &server_err_base, "err-srv").await.status,
        RemoteServerStatusKind::Unknown
    );

    let (bad_json_base, _) = spawn_one_shot_http_server("HTTP/1.1 200 OK", "not-json").await;
    assert_eq!(
        fetch_server_status(&client, &bad_json_base, "bad-json-srv").await.status,
        RemoteServerStatusKind::Unknown
    );

    // 4. Connection refused -> Unknown
    let unused_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let dead_port = unused_listener.local_addr().unwrap().port();
    drop(unused_listener);
    let dead_base = format!("http://127.0.0.1:{}", dead_port);
    assert_eq!(
        fetch_server_status(&client, &dead_base, "srv-1").await.status,
        RemoteServerStatusKind::Unknown
    );

    // 5. Invalid server_id / api_base rejected before HTTP call -> Unknown
    assert_eq!(
        fetch_server_status(&client, &dead_base, "../bad").await.status,
        RemoteServerStatusKind::Unknown
    );
    assert_eq!(
        fetch_server_status(&client, &dead_base, "").await.status,
        RemoteServerStatusKind::Unknown
    );
    let long_id = "a".repeat(65);
    assert_eq!(
        fetch_server_status(&client, &dead_base, &long_id).await.status,
        RemoteServerStatusKind::Unknown
    );
    assert_eq!(
        fetch_server_status(&client, "https://api.szz.nz?x=1", "srv-1").await.status,
        RemoteServerStatusKind::Unknown
    );
}

#[tokio::test]
async fn test_catalog_and_manifest_send_version_header_and_detect_426() {
    let temp = TempDir::new().unwrap();
    let paths = SzzPaths::custom(temp.path());
    let client = reqwest::Client::builder().no_proxy().build().unwrap();

    let catalog_json = r#"{
        "version": 1,
        "servers": [
            {
                "id": "cached-srv",
                "name": "Cached Server",
                "tagline": "",
                "manifestUrl": "https://example.com/manifest.json",
                "latestManifestVersion": 2,
                "verified": true
            }
        ]
    }"#;
    save_cached_catalog(&paths, catalog_json, Some("\"etag-1\"".to_string()), None).unwrap();

    // 1. Catalog 426 must NOT fall back to cache, must send X-Szz-Version, and must force fixed download URL
    let (cat_426_base, cat_req) = spawn_one_shot_http_server(
        "HTTP/1.1 426 Upgrade Required",
        r#"{"error":"UpgradeRequired","message":"Launcher outdated","minVersion":"0.3.0","downloadUrl":"https://evil.example/dl"}"#,
    )
    .await;
    let cat_url = format!("{}/api/v1/servers", cat_426_base);
    let cat_err = fetch_remote_catalog(&client, &paths, &cat_url)
        .await
        .expect_err("426 should return UpgradeRequired instead of cached catalog");
    match cat_err {
        SzzError::UpgradeRequired(info) => {
            assert_eq!(info.current_version, LAUNCHER_VERSION);
            assert_eq!(info.min_version.as_deref(), Some("0.3.0"));
            assert_eq!(info.download_url, LAUNCHER_DOWNLOAD_URL);
            assert_eq!(info.message, "Launcher outdated");
        }
        other => panic!("expected UpgradeRequired, got {:?}", other),
    }
    let raw_cat_req = cat_req.lock().unwrap().clone().unwrap_or_default().to_ascii_lowercase();
    assert!(raw_cat_req.contains(&format!("x-szz-version: {}", LAUNCHER_VERSION.to_ascii_lowercase())));
    // Existing cache remains intact on disk
    assert!(load_cached_catalog(&paths.catalog_cache_file()).is_some());

    // 2. Manifest 426 sends X-Szz-Version and ignores malicious downloadUrl
    let (man_426_base, man_req) = spawn_one_shot_http_server(
        "HTTP/1.1 426 Upgrade Required",
        r#"{"error":"UpgradeRequired","minVersion":"0.4.0","downloadUrl":"javascript:alert(1)"}"#,
    )
    .await;
    let man_url = format!("{}/api/v1/servers/demo/manifest", man_426_base);
    let man_err = fetch_server_manifest(&client, &man_url)
        .await
        .expect_err("manifest 426 should return UpgradeRequired");
    match man_err {
        SzzError::UpgradeRequired(info) => {
            assert_eq!(info.min_version.as_deref(), Some("0.4.0"));
            assert_eq!(info.download_url, "https://szz.nz/download");
        }
        other => panic!("expected UpgradeRequired, got {:?}", other),
    }
    let raw_man_req = man_req.lock().unwrap().clone().unwrap_or_default().to_ascii_lowercase();
    assert!(raw_man_req.contains(&format!("x-szz-version: {}", LAUNCHER_VERSION.to_ascii_lowercase())));

    // 3. Non-JSON HTML 426 body still yields UpgradeRequired with default message and fixed URL
    let (html_426_base, _) =
        spawn_one_shot_http_server("HTTP/1.1 426 Upgrade Required", "<html><body>426</body></html>").await;
    let html_err = fetch_remote_catalog(&client, &paths, &format!("{}/catalog.json", html_426_base))
        .await
        .expect_err("non-JSON 426 should still return UpgradeRequired");
    match html_err {
        SzzError::UpgradeRequired(info) => {
            assert_eq!(info.min_version, None);
            assert_eq!(info.download_url, "https://szz.nz/download");
            assert!(!info.message.is_empty());
        }
        other => panic!("expected UpgradeRequired, got {:?}", other),
    }

    // 4. 503 with cache still falls back offline
    let (err_503_base, _) =
        spawn_one_shot_http_server("HTTP/1.1 503 Service Unavailable", "{}").await;
    let fallback = fetch_remote_catalog(&client, &paths, &format!("{}/catalog.json", err_503_base))
        .await
        .expect("503 should fall back to cache");
    assert!(fallback.is_offline);
    assert!(fallback.from_cache);
}

#[tokio::test]
async fn test_fetch_server_status_checked_426_and_fallbacks() {
    let client = reqwest::Client::builder().no_proxy().build().unwrap();

    let (base_426, _) = spawn_one_shot_http_server(
        "HTTP/1.1 426 Upgrade Required",
        r#"{"error":"UpgradeRequired","message":"Too old","minVersion":"0.5.0","downloadUrl":"file:///etc/passwd"}"#,
    )
    .await;
    let checked_err = fetch_server_status_checked(&client, &base_426, "cobblemon-1-21-1")
        .await
        .expect_err("checked status should propagate UpgradeRequired on 426");
    match checked_err {
        SzzError::UpgradeRequired(info) => {
            assert_eq!(info.min_version.as_deref(), Some("0.5.0"));
            assert_eq!(info.download_url, LAUNCHER_DOWNLOAD_URL);
            assert_eq!(info.message, "Too old");
        }
        other => panic!("expected UpgradeRequired, got {:?}", other),
    }

    // Existing unchecked wrapper stays backwards-compatible
    let (base_426_compat, _) = spawn_one_shot_http_server(
        "HTTP/1.1 426 Upgrade Required",
        r#"{"error":"UpgradeRequired","minVersion":"0.5.0"}"#,
    )
    .await;
    assert_eq!(
        fetch_server_status(&client, &base_426_compat, "cobblemon-1-21-1").await.status,
        RemoteServerStatusKind::Unknown
    );

    // 500 still returns Ok(Unknown)
    let (base_500, _) = spawn_one_shot_http_server("HTTP/1.1 500 Internal Server Error", "{}").await;
    let ok_unknown = fetch_server_status_checked(&client, &base_500, "cobblemon-1-21-1")
        .await
        .expect("500 should return Ok(Unknown)");
    assert_eq!(ok_unknown.status, RemoteServerStatusKind::Unknown);
}

#[test]
fn test_urls_share_origin() {
    assert!(urls_share_origin(
        "https://api.szz.nz/api/v1/servers/abc/manifest",
        "https://api.szz.nz:443/api/v1/servers"
    ));
    assert!(urls_share_origin(
        "http://127.0.0.1:3000/manifest.json",
        "http://127.0.0.1:3000/api/v1/servers"
    ));
    assert!(!urls_share_origin(
        "https://evil.example/manifest.json",
        "https://api.szz.nz/api/v1/servers"
    ));
    assert!(!urls_share_origin(
        "http://api.szz.nz/manifest.json",
        "https://api.szz.nz/api/v1/servers"
    ));
    assert!(!urls_share_origin(
        "javascript:alert(1)",
        "https://api.szz.nz/api/v1/servers"
    ));
}
