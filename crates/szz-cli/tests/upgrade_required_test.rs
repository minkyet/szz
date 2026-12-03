use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

struct TempHome {
    path: PathBuf,
}

impl TempHome {
    fn new(label: &str) -> Self {
        let id = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!(
            "szz-cli-test-{}-{}-{}",
            label,
            std::process::id(),
            id
        ));
        fs::create_dir_all(&dir).expect("create temp home");
        Self { path: dir }
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempHome {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn cli_command(home: &Path) -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_szz-cli"));
    cmd.env("HOME", home)
        .env_remove("HTTP_PROXY")
        .env_remove("http_proxy")
        .env_remove("HTTPS_PROXY")
        .env_remove("https_proxy")
        .env_remove("ALL_PROXY")
        .env_remove("all_proxy");
    cmd
}

fn spawn_single_response_server(status_line: &str, body: &str) -> (String, thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind mock server");
    let addr = listener.local_addr().expect("local addr");
    let status_line = status_line.to_string();
    let body = body.to_string();

    let handle = thread::spawn(move || {
        if let Ok((mut stream, _)) = listener.accept() {
            let mut buf = [0u8; 2048];
            let _ = stream.read(&mut buf);
            let resp = format!(
                "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                status_line,
                body.len(),
                body
            );
            let _ = stream.write_all(resp.as_bytes());
            let _ = stream.flush();
        }
    });

    (format!("http://{}", addr), handle)
}

fn spawn_catalog_then_426_manifest_server(manifest_426_body: &str) -> (String, thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind mock server");
    let addr = listener.local_addr().expect("local addr");
    let base_url = format!("http://{}", addr);
    let manifest_426_body = manifest_426_body.to_string();

    let handle = thread::spawn(move || {
        for _ in 0..2 {
            let Ok((mut stream, _)) = listener.accept() else {
                break;
            };
            let mut buf = [0u8; 2048];
            let read_len = stream.read(&mut buf).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..read_len]);
            let request_line = req.lines().next().unwrap_or("");

            let (status_line, body) = if request_line.contains("GET /manifest.json") {
                ("426 Upgrade Required", manifest_426_body.clone())
            } else {
                let catalog_body = format!(
                    r#"{{"version":1,"updatedAt":"2026-10-27T12:00:00Z","servers":[{{"id":"demo-server","name":"Demo Server","tagline":"Demo tagline","manifestUrl":"{}/manifest.json","latestManifestVersion":3,"verified":true}}]}}"#,
                    base_url
                );
                ("200 OK", catalog_body)
            };

            let resp = format!(
                "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                status_line,
                body.len(),
                body
            );
            let _ = stream.write_all(resp.as_bytes());
            let _ = stream.flush();
        }
    });

    (format!("http://{}/catalog.json", addr), handle)
}

#[test]
fn cli_catalog_fails_with_fixed_download_url_on_426() {
    let body = r#"{"error":"UPGRADE_REQUIRED","message":"Please upgrade client","minVersion":"0.3.0","downloadUrl":"https://evil.example/download"}"#;
    let (base_url, handle) = spawn_single_response_server("426 Upgrade Required", body);
    let home = TempHome::new("catalog-426");

    let output = cli_command(home.path())
        .args(["catalog", "--url", &format!("{}/catalog.json", base_url)])
        .output()
        .expect("run szz-cli catalog");

    let _ = handle.join();

    assert_eq!(output.status.code(), Some(1));
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(
        stderr.contains("0.3.0"),
        "stderr should contain minVersion 0.3.0, got: {stderr}"
    );
    assert!(
        stderr.contains(env!("CARGO_PKG_VERSION")),
        "stderr should contain current version, got: {stderr}"
    );
    assert!(
        stderr.contains("https://szz.nz/download"),
        "stderr should contain fixed szz.nz/download URL, got: {stderr}"
    );
    assert!(
        !stderr.contains("https://evil.example/download"),
        "stderr must ignore remote downloadUrl, got: {stderr}"
    );
    assert!(
        stderr.contains("Please upgrade client"),
        "stderr should contain server message, got: {stderr}"
    );
    assert!(
        !stderr.contains("UpgradeRequiredInfo"),
        "stderr must print user-facing guidance instead of raw Debug output, got: {stderr}"
    );
}

#[test]
fn cli_update_fails_when_catalog_returns_426() {
    let body = r#"{"error":"UPGRADE_REQUIRED","message":"Catalog requires newer client","minVersion":"0.3.0","downloadUrl":"https://evil.example/download"}"#;
    let (base_url, handle) = spawn_single_response_server("426 Upgrade Required", body);
    let home = TempHome::new("update-catalog-426");

    let output = cli_command(home.path())
        .args(["update", "demo-server"])
        .env("SZZ_CATALOG_URL", format!("{}/catalog.json", base_url))
        .output()
        .expect("run szz-cli update");

    let _ = handle.join();

    assert_eq!(output.status.code(), Some(1));
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("0.3.0"), "stderr: {stderr}");
    assert!(stderr.contains(env!("CARGO_PKG_VERSION")), "stderr: {stderr}");
    assert!(stderr.contains("https://szz.nz/download"), "stderr: {stderr}");
    assert!(!stderr.contains("https://evil.example/download"), "stderr: {stderr}");
    assert!(stderr.contains("Catalog requires newer client"), "stderr: {stderr}");
    assert!(
        !stderr.contains("UpgradeRequiredInfo"),
        "stderr must print user-facing guidance instead of raw Debug output, got: {stderr}"
    );
}

#[test]
fn cli_update_fails_when_manifest_returns_426() {
    let body = r#"{"error":"UPGRADE_REQUIRED","message":"Manifest requires newer client","minVersion":"0.4.0","downloadUrl":"https://evil.example/download"}"#;
    let (catalog_url, handle) = spawn_catalog_then_426_manifest_server(body);
    let home = TempHome::new("update-manifest-426");

    let output = cli_command(home.path())
        .args(["update", "demo-server"])
        .env("SZZ_CATALOG_URL", catalog_url)
        .output()
        .expect("run szz-cli update");

    let _ = handle.join();

    assert_eq!(output.status.code(), Some(1));
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("0.4.0"), "stderr: {stderr}");
    assert!(stderr.contains(env!("CARGO_PKG_VERSION")), "stderr: {stderr}");
    assert!(stderr.contains("https://szz.nz/download"), "stderr: {stderr}");
    assert!(!stderr.contains("https://evil.example/download"), "stderr: {stderr}");
    assert!(stderr.contains("Manifest requires newer client"), "stderr: {stderr}");
    assert!(
        !stderr.contains("UpgradeRequiredInfo"),
        "stderr must print user-facing guidance instead of raw Debug output, got: {stderr}"
    );
}

#[test]
fn cli_run_dry_run_is_unaffected_when_catalog_url_returns_426() {
    let home = TempHome::new("run-dry-run");
    let java_bin_name = if cfg!(target_os = "windows") {
        "javaw.exe"
    } else {
        "java"
    };
    let java_bin = home
        .path()
        .join(format!(".szz/runtimes/java-17/bin/{java_bin_name}"));
    fs::create_dir_all(java_bin.parent().unwrap()).expect("create java bin dir");
    fs::write(&java_bin, "").expect("create stub java binary");

    let version_jar = home.path().join(".szz/versions/1.20.1/1.20.1.jar");
    fs::create_dir_all(version_jar.parent().unwrap()).expect("create version dir");
    fs::write(&version_jar, b"").expect("create stub client jar");

    let asset_index = home.path().join(".szz/assets/indexes/5.json");
    fs::create_dir_all(asset_index.parent().unwrap()).expect("create assets index dir");
    fs::write(&asset_index, br#"{"objects":{}}"#).expect("create stub asset index");

    let version_json = home.path().join(".szz/versions/1.20.1/1.20.1.json");
    fs::write(
        &version_json,
        r#"{"id":"1.20.1","assetIndex":{"id":"5","sha1":"62ea787c1f800c091b98678b050453a5ae59d7bc","size":14,"url":"https://piston-meta.mojang.com/unused/5.json"},"downloads":{"client":{"sha1":"da39a3ee5e6b4b0d3255bfef95601890afd80709","size":0,"url":"https://piston-data.mojang.com/unused/client.jar"}},"libraries":[]}"#,
    )
    .expect("create stub version json");

    let offline_manifest = home.path().join("offline-vanilla-manifest.json");
    fs::write(
        &offline_manifest,
        r#"{"serverId":"offline-vanilla","name":"Offline Vanilla","serverAddress":"127.0.0.1:25565","minecraftVersion":"1.20.1","loader":{"type":"vanilla","version":"1.20.1"},"configUrl":null,"manifestVersion":1,"mods":[]}"#,
    )
    .expect("create offline vanilla manifest");

    let seed = cli_command(home.path())
        .args(["auth", "add-dev", "TestPlayer"])
        .output()
        .expect("seed offline dev account");
    assert!(
        seed.status.success(),
        "failed to seed dev account: {}",
        String::from_utf8_lossy(&seed.stderr)
    );

    let listener = TcpListener::bind("127.0.0.1:0").expect("bind 426 mock server");
    let catalog_port = listener.local_addr().expect("local addr").port();
    let was_contacted = Arc::new(AtomicBool::new(false));
    let contacted_clone = Arc::clone(&was_contacted);
    let _server_thread = thread::spawn(move || {
        if let Ok((mut stream, _)) = listener.accept() {
            contacted_clone.store(true, Ordering::SeqCst);
            let mut buf = [0u8; 1024];
            let _ = stream.read(&mut buf);
            let body = r#"{"error":"UPGRADE_REQUIRED","message":"Client outdated","minVersion":"0.3.0"}"#;
            let resp = format!(
                "HTTP/1.1 426 Upgrade Required\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = stream.write_all(resp.as_bytes());
            let _ = stream.flush();
        }
    });

    let output = cli_command(home.path())
        .args(["run", &offline_manifest.to_string_lossy(), "--dry-run"])
        .env("SZZ_CATALOG_URL", format!("http://127.0.0.1:{catalog_port}/catalog.json"))
        .output()
        .expect("run szz-cli run --dry-run");

    assert!(
        output.status.success(),
        "szz-cli run --dry-run should succeed offline/independent of catalog 426. stderr: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(
        !was_contacted.load(Ordering::SeqCst),
        "szz-cli run --dry-run must not contact SZZ_CATALOG_URL"
    );
}

#[test]
fn cli_update_does_not_treat_cross_origin_manifest_426_as_launcher_upgrade() {
    let manifest_426_body = r#"{"error":"UPGRADE_REQUIRED","message":"Third-party CDN requires newer TLS","minVersion":"9.9.9"}"#;
    let (manifest_base_url, manifest_handle) =
        spawn_single_response_server("426 Upgrade Required", manifest_426_body);

    let catalog_listener = TcpListener::bind("127.0.0.1:0").expect("bind catalog server");
    let catalog_addr = catalog_listener.local_addr().expect("catalog local addr");
    let manifest_url = format!("{manifest_base_url}/manifest.json");
    let catalog_handle = thread::spawn(move || {
        if let Ok((mut stream, _)) = catalog_listener.accept() {
            let mut buf = [0u8; 2048];
            let _ = stream.read(&mut buf);
            let catalog_body = format!(
                r#"{{"version":1,"updatedAt":"2026-10-27T12:00:00Z","servers":[{{"id":"demo-server","name":"Demo Server","tagline":"Demo tagline","manifestUrl":"{manifest_url}","latestManifestVersion":3,"verified":true}}]}}"#,
            );
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                catalog_body.len(),
                catalog_body
            );
            let _ = stream.write_all(resp.as_bytes());
            let _ = stream.flush();
        }
    });

    let home = TempHome::new("update-cross-origin-manifest-426");
    let output = cli_command(home.path())
        .args(["update", "demo-server"])
        .env("SZZ_CATALOG_URL", format!("http://{catalog_addr}/catalog.json"))
        .output()
        .expect("run szz-cli update");

    let _ = catalog_handle.join();
    let _ = manifest_handle.join();

    assert!(!output.status.success());
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(
        !stderr.contains("Download the latest version at: https://szz.nz/download"),
        "cross-origin manifest 426 must not print launcher upgrade instructions, got: {stderr}"
    );
}
