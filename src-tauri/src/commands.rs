use szz_core::auth::{
    AccountProfile, AuthStatePayload, DeviceCodeResponse,
};
use szz_core::instance::{
    InstanceLifecycleStatus, InstalledInstanceInfo,
};
use szz_core::launcher::LaunchResult;
use szz_core::manifest::ServerManifest;
use szz_core::catalog::{
    RemoteCatalogServerEntry, RemoteServerStatus, RemoteServerStatusKind, UpgradeRequiredInfo,
};
use szz_core::error::SzzError;
use szz_core::paths::SzzPaths;
use szz_core::progress::{LaunchStep, ProgressPayload, ProgressReporter};
use szz_core::settings::{LauncherBehaviorOnLaunch, SystemMemoryInfo, UserSettings};
use std::collections::HashSet;
use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

const UPGRADE_REQUIRED_EVENT: &str = "client-upgrade-required";

#[derive(Default)]
pub struct UpgradeRequiredState(Mutex<Option<UpgradeRequiredInfo>>);

impl UpgradeRequiredState {
    pub fn get(&self) -> Option<UpgradeRequiredInfo> {
        self.0.lock().ok().and_then(|guard| guard.clone())
    }

    pub fn set(&self, info: UpgradeRequiredInfo) -> bool {
        if let Ok(mut guard) = self.0.lock() {
            if guard.as_ref() != Some(&info) {
                *guard = Some(info);
                return true;
            }
        }
        false
    }

    pub fn clear(&self) -> bool {
        if let Ok(mut guard) = self.0.lock() {
            if guard.is_some() {
                *guard = None;
                return true;
            }
        }
        false
    }
}

fn emit_upgrade_required(app: &AppHandle, payload: Option<&UpgradeRequiredInfo>) {
    let _ = app.emit(UPGRADE_REQUIRED_EVENT, payload);
}

fn record_upgrade_required(app: &AppHandle, state: &UpgradeRequiredState, info: &UpgradeRequiredInfo) {
    if state.set(info.clone()) {
        emit_upgrade_required(app, Some(info));
    }
}

fn clear_upgrade_required(app: &AppHandle, state: &UpgradeRequiredState) {
    if state.clear() {
        emit_upgrade_required(app, None);
    }
}

fn check_upgrade_gate(upgrade_state: &UpgradeRequiredState) -> std::result::Result<(), UpgradeRequiredInfo> {
    match upgrade_state.get() {
        Some(info) => Err(info),
        None => Ok(()),
    }
}

fn require_compatible_client(
    app: &AppHandle,
    upgrade_state: &UpgradeRequiredState,
) -> std::result::Result<(), String> {
    if let Err(info) = check_upgrade_gate(upgrade_state) {
        emit_upgrade_required(app, Some(&info));
        return Err(SzzError::UpgradeRequired(info).to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn get_upgrade_required(upgrade_state: State<'_, UpgradeRequiredState>) -> Option<UpgradeRequiredInfo> {
    upgrade_state.get()
}

pub fn open_browser(url: &str) -> std::result::Result<(), String> {
    szz_core::auth::service::open_browser(url).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_external_url(url: String) -> std::result::Result<(), String> {
    open_browser(&url)
}

pub struct TauriProgressReporter {
    app: AppHandle,
}

impl TauriProgressReporter {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

impl ProgressReporter for TauriProgressReporter {
    fn report(&self, step: LaunchStep, custom_message: Option<&str>) {
        let payload = ProgressPayload::from_step(step, custom_message);
        let _ = self.app.emit("launch-progress", payload);
    }
}

#[tauri::command]
pub fn get_auth_state() -> std::result::Result<AuthStatePayload, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::get_auth_state(&paths).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn start_login_loopback() -> std::result::Result<AccountProfile, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::login_with_loopback(&paths, |url| {
        szz_core::auth::service::open_browser(url)
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn start_login_device_code() -> std::result::Result<DeviceCodeResponse, String> {
    szz_core::auth::service::request_device_code()
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn poll_login_device_code(
    device_code: String,
) -> std::result::Result<Option<AccountProfile>, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::poll_and_complete_device_code(&paths, &device_code)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn switch_account(account_id: String) -> std::result::Result<(), String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::switch_active_account(&paths, &account_id)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn remove_account(account_id: String) -> std::result::Result<(), String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::remove_account(&paths, &account_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_dev_account(username: String) -> std::result::Result<AccountProfile, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::auth::service::create_dev_account(&paths, &username).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_instance_status(
    instance_id: String,
) -> std::result::Result<InstanceLifecycleStatus, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::instance::get_instance_status(&paths, &instance_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn install_instance(
    app: AppHandle,
    upgrade_state: State<'_, UpgradeRequiredState>,
    manifest_path: String,
    instance_id: Option<String>,
    dry_run: bool,
) -> std::result::Result<(), String> {
    require_compatible_client(&app, &upgrade_state)?;

    let mut manifest = tokio::task::spawn_blocking(move || ServerManifest::from_file(&manifest_path))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;

    if let Some(ref id) = instance_id {
        szz_core::validate_instance_id(id).map_err(|e| e.to_string())?;
        manifest.server_id = id.clone();
    }

    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    let reporter = TauriProgressReporter::new(app);

    szz_core::instance::install_instance(&paths, &manifest, &reporter, dry_run)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn uninstall_instance(instance_id: String) -> std::result::Result<(), String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::instance::uninstall_instance(&paths, &instance_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_installed_instances() -> std::result::Result<Vec<InstalledInstanceInfo>, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    szz_core::instance::list_installed_instances(&paths).map_err(|e| e.to_string())
}

fn apply_post_launch_window_behavior(app: &AppHandle, paths: &SzzPaths) {
    let settings = UserSettings::load(paths).unwrap_or_default();
    match settings.launcher.behavior_on_launch {
        LauncherBehaviorOnLaunch::KeepOpen => {}
        LauncherBehaviorOnLaunch::Minimize => {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.minimize();
            }
        }
        LauncherBehaviorOnLaunch::Close => {
            app.exit(0);
        }
    }
}

fn spawn_instance_exit_watcher(
    app: AppHandle,
    paths: SzzPaths,
    instance_id: String,
    mut child: std::process::Child,
) {
    std::thread::spawn(move || {
        let exit_status = child.wait();
        println!(
            "[szz-desktop] Instance '{}' process exited: {:?}",
            instance_id, exit_status
        );

        let pid_file = paths.instance_pid_file(&instance_id);
        let _ = std::fs::remove_file(pid_file);

        let settings = UserSettings::load(&paths).unwrap_or_default();
        if settings.launcher.behavior_on_launch == LauncherBehaviorOnLaunch::Minimize {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
        }

        let payload = serde_json::json!({
            "instanceId": instance_id,
            "status": "Installed"
        });

        let emit_res = app.emit("instance-status-changed", &payload);
        println!(
            "[szz-desktop] Emitted instance-status-changed for '{}': {:?}",
            instance_id, emit_res
        );
        let _ = app.emit_to("main", "instance-status-changed", &payload);
    });
}

#[tauri::command]
pub async fn launch_instance(
    app: AppHandle,
    instance_id: String,
    dry_run: bool,
) -> std::result::Result<LaunchResult, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    let auth_session = szz_core::auth::service::ensure_active_session(&paths)
        .await
        .map_err(|e| e.to_string())?;

    let reporter = TauriProgressReporter::new(app.clone());
    let (result, child_opt) = szz_core::launcher::launch_instance_with_child(
        &paths,
        &instance_id,
        auth_session.as_ref(),
        &reporter,
        dry_run,
    )
    .await
    .map_err(|e| e.to_string())?;

    if let Some(child) = child_opt {
        apply_post_launch_window_behavior(&app, &paths);
        spawn_instance_exit_watcher(app, paths, instance_id, child);
    }

    Ok(result)
}

#[tauri::command]
pub async fn launch_server(
    app: AppHandle,
    manifest_path: String,
    dry_run: bool,
) -> std::result::Result<LaunchResult, String> {
    let manifest = tokio::task::spawn_blocking(move || ServerManifest::from_file(&manifest_path))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;

    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    let auth_session = szz_core::auth::service::ensure_active_session(&paths)
        .await
        .map_err(|e| e.to_string())?;

    let reporter = TauriProgressReporter::new(app.clone());
    let instance_id = manifest.server_id.clone();
    let (result, child_opt) = szz_core::launcher::launch_server_manifest_with_child(
        &paths,
        &manifest,
        auth_session.as_ref(),
        &reporter,
        dry_run,
    )
    .await
    .map_err(|e| e.to_string())?;

    if let Some(child) = child_opt {
        apply_post_launch_window_behavior(&app, &paths);
        spawn_instance_exit_watcher(app, paths, instance_id, child);
    }

    Ok(result)
}

#[tauri::command]
pub fn get_sample_manifest_path() -> String {
    default_fixtures_dir()
        .join("sample-manifest.json")
        .to_string_lossy()
        .to_string()
}

#[tauri::command]
pub fn load_manifest(manifest_path: String) -> std::result::Result<ServerManifest, String> {
    ServerManifest::from_file(&manifest_path).map_err(|e| e.to_string())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerCatalogItem {
    pub id: String,
    pub name: String,
    pub manifest_path: String,
    pub manifest: Option<ServerManifest>,
    pub tagline: String,
    pub status: Option<InstanceLifecycleStatus>,
    pub latest_manifest_version: Option<u32>,
    #[serde(default)]
    pub is_offline_cache: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub live_players: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server_status: Option<RemoteServerStatusKind>,
}

fn load_local_entry_manifest(
    paths: &SzzPaths,
    entry_id: &str,
    status: Option<InstanceLifecycleStatus>,
) -> (Option<ServerManifest>, String) {
    let manifest_cache_file = paths.cache_dir().join(format!("manifest_{}.json", entry_id));
    let mut manifest = ServerManifest::from_file(&manifest_cache_file).ok();
    if let Some(ref mut m) = manifest {
        m.server_id = entry_id.to_string();
    }

    if manifest.is_none() && status != Some(InstanceLifecycleStatus::UpdateAvailable) {
        if let Ok(Some(meta)) = szz_core::instance::InstanceMetadata::load_from_dir(&paths.instance_dir(entry_id)) {
            let mut inst_manifest = meta.manifest;
            inst_manifest.server_id = entry_id.to_string();
            cache_remote_manifest(paths, entry_id, &inst_manifest);
            manifest = Some(inst_manifest);
        }
    }

    (manifest, manifest_cache_file.to_string_lossy().to_string())
}

fn cache_remote_manifest(paths: &SzzPaths, entry_id: &str, manifest: &ServerManifest) {
    let _ = std::fs::create_dir_all(paths.cache_dir());
    let manifest_cache_file = paths.cache_dir().join(format!("manifest_{}.json", entry_id));
    if let Ok(json) = serde_json::to_string_pretty(manifest) {
        let temp_manifest_cache = paths.cache_dir().join(format!("manifest_{}.json.tmp", entry_id));
        if std::fs::write(&temp_manifest_cache, json).is_ok() {
            let _ = std::fs::rename(&temp_manifest_cache, &manifest_cache_file);
        }
    }
}

fn build_cached_catalog_items(
    paths: &SzzPaths,
    entries: Vec<RemoteCatalogServerEntry>,
    is_offline_cache: bool,
) -> Vec<ServerCatalogItem> {
    let mut items = Vec::new();
    for entry in entries {
        if szz_core::validate_instance_id(&entry.id).is_err() {
            continue;
        }
        let status = szz_core::instance::get_instance_status_with_remote(
            paths,
            &entry.id,
            Some(entry.latest_manifest_version),
        )
        .ok();
        let (manifest, manifest_path) = load_local_entry_manifest(paths, &entry.id, status);
        items.push(ServerCatalogItem {
            id: entry.id,
            name: entry.name,
            manifest_path,
            manifest,
            tagline: entry.tagline,
            status,
            latest_manifest_version: Some(entry.latest_manifest_version),
            is_offline_cache,
            tags: entry.tags,
            live_players: entry.live_players,
            server_status: entry.status,
        });
    }
    items
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum LocalFallbackMode {
    OfflineCache,
    UpgradeRequired,
}

fn load_local_fallback_catalog(
    paths: &SzzPaths,
    fixtures_dir: &Path,
    mode: LocalFallbackMode,
) -> Vec<ServerCatalogItem> {
    let is_offline_cache = mode == LocalFallbackMode::OfflineCache;
    let mut catalog = Vec::new();
    let mut seen_ids = HashSet::new();

    let sample_path = fixtures_dir.join("sample-manifest.json");
    if let Ok(manifest) = ServerManifest::from_file(&sample_path) {
        let status = szz_core::instance::get_instance_status_with_remote(
            paths,
            &manifest.server_id,
            Some(manifest.manifest_version),
        )
        .ok();
        seen_ids.insert(manifest.server_id.clone());
        catalog.push(ServerCatalogItem {
            id: manifest.server_id.clone(),
            name: manifest.name.clone(),
            manifest_path: sample_path.to_string_lossy().to_string(),
            manifest: Some(manifest.clone()),
            tagline: "Official SZZ test server featuring Fabric 1.20.1 and Content-Addressable Storage hardlinking.".to_string(),
            status,
            latest_manifest_version: Some(manifest.manifest_version),
            is_offline_cache,
            tags: Vec::new(),
            live_players: None,
            server_status: None,
        });
    }

    let servers_dir = fixtures_dir.join("servers");
    if let Ok(entries) = std::fs::read_dir(servers_dir) {
        let mut server_files = Vec::new();
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) == Some("json") {
                server_files.push(path);
            }
        }
        server_files.sort();

        for path in server_files {
            if let Ok(manifest) = ServerManifest::from_file(&path) {
                let status = szz_core::instance::get_instance_status_with_remote(
                    paths,
                    &manifest.server_id,
                    Some(manifest.manifest_version),
                )
                .ok();
                let tagline = match manifest.server_id.as_str() {
                    "cobblemon-1-21-1" => "Gotta Catch 'Em All in Minecraft! Full Fabric 1.21.1 Cobblemon adventure server.",
                    "hypixel-26-2" => "Modern client optimized with Sodium for Hypixel multiplayer.",
                    "hypixel-1-8-9" => "Classic Minecraft 1.8.9 pure vanilla client for Hypixel PvP.",
                    "skyfactory-4" | "skyfactory4-1-12-2" => "SkyFactory 4 Legacy Forge 1.12.2 full automation modpack experience.",
                    _ => "Modded Minecraft multiplayer server powered by szz.",
                }.to_string();

                seen_ids.insert(manifest.server_id.clone());
                catalog.push(ServerCatalogItem {
                    id: manifest.server_id.clone(),
                    name: manifest.name.clone(),
                    manifest_path: path.to_string_lossy().to_string(),
                    manifest: Some(manifest.clone()),
                    tagline,
                    status,
                    latest_manifest_version: Some(manifest.manifest_version),
                    is_offline_cache,
                    tags: Vec::new(),
                    live_players: None,
                    server_status: None,
                });
            }
        }
    }

    if mode != LocalFallbackMode::UpgradeRequired {
        return catalog;
    }

    if let Ok(installed) = szz_core::instance::list_installed_instances(paths) {
        for inst in installed {
            if seen_ids.contains(&inst.instance_id) {
                continue;
            }
            let (manifest, manifest_path) =
                load_local_entry_manifest(paths, &inst.instance_id, Some(inst.status));
            let version = manifest.as_ref().map(|m| m.manifest_version);
            seen_ids.insert(inst.instance_id.clone());
            catalog.push(ServerCatalogItem {
                id: inst.instance_id,
                name: inst.server_name,
                manifest_path,
                manifest,
                tagline: format!("Minecraft {} ({})", inst.minecraft_version, inst.loader),
                status: Some(inst.status),
                latest_manifest_version: version,
                is_offline_cache,
                tags: Vec::new(),
                live_players: None,
                server_status: None,
            });
        }
    }

    catalog
}

fn default_fixtures_dir() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or(Path::new("."))
        .join("fixtures")
}

#[tauri::command]
pub async fn get_server_catalog(
    app: AppHandle,
    upgrade_state: State<'_, UpgradeRequiredState>,
) -> std::result::Result<Vec<ServerCatalogItem>, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    let catalog_url = szz_core::config::catalog_url();

    match szz_core::catalog::fetch_catalog_default(&paths, &catalog_url).await {
        Ok(result) => {
            let mut items = Vec::new();
            let is_offline = result.is_offline;
            let mut upgrade_detected: Option<UpgradeRequiredInfo> = None;

            for entry in result.catalog.servers {
                if szz_core::validate_instance_id(&entry.id).is_err() {
                    continue;
                }

                let status = szz_core::instance::get_instance_status_with_remote(
                    &paths,
                    &entry.id,
                    Some(entry.latest_manifest_version),
                )
                .ok();

                let (mut manifest, manifest_path) = load_local_entry_manifest(&paths, &entry.id, status);

                let needs_network_fetch = !is_offline
                    && upgrade_detected.is_none()
                    && manifest
                        .as_ref()
                        .map(|m| m.manifest_version < entry.latest_manifest_version)
                        .unwrap_or(true);

                if needs_network_fetch {
                    match szz_core::catalog::fetch_server_manifest_default(&entry.manifest_url).await {
                        Ok(mut m) => {
                            m.server_id = entry.id.clone();
                            cache_remote_manifest(&paths, &entry.id, &m);
                            manifest = Some(m);
                        }
                        Err(SzzError::UpgradeRequired(info))
                            if szz_core::catalog::urls_share_origin(&entry.manifest_url, &catalog_url) =>
                        {
                            record_upgrade_required(&app, &upgrade_state, &info);
                            upgrade_detected = Some(info);
                        }
                        Err(_) => {}
                    }
                }

                items.push(ServerCatalogItem {
                    id: entry.id,
                    name: entry.name,
                    manifest_path,
                    manifest,
                    tagline: entry.tagline,
                    status,
                    latest_manifest_version: Some(entry.latest_manifest_version),
                    is_offline_cache: is_offline && upgrade_detected.is_none(),
                    tags: entry.tags,
                    live_players: entry.live_players,
                    server_status: entry.status,
                });
            }

            if !is_offline && upgrade_detected.is_none() {
                clear_upgrade_required(&app, &upgrade_state);
            }

            if !items.is_empty() {
                return Ok(items);
            }

            let mode = if upgrade_detected.is_some() {
                LocalFallbackMode::UpgradeRequired
            } else {
                LocalFallbackMode::OfflineCache
            };
            Ok(load_local_fallback_catalog(
                &paths,
                &default_fixtures_dir(),
                mode,
            ))
        }
        Err(SzzError::UpgradeRequired(info)) => {
            record_upgrade_required(&app, &upgrade_state, &info);

            if let Some(cached) = szz_core::catalog::load_cached_catalog(&paths.catalog_cache_file()) {
                let items = build_cached_catalog_items(&paths, cached.servers, false);
                if !items.is_empty() {
                    return Ok(items);
                }
            }

            Ok(load_local_fallback_catalog(
                &paths,
                &default_fixtures_dir(),
                LocalFallbackMode::UpgradeRequired,
            ))
        }
        Err(_) => Ok(load_local_fallback_catalog(
            &paths,
            &default_fixtures_dir(),
            LocalFallbackMode::OfflineCache,
        )),
    }
}

#[tauri::command]
pub async fn update_instance(
    app: AppHandle,
    upgrade_state: State<'_, UpgradeRequiredState>,
    mut manifest: ServerManifest,
    instance_id: Option<String>,
) -> std::result::Result<(), String> {
    require_compatible_client(&app, &upgrade_state)?;

    if let Some(ref id) = instance_id {
        szz_core::validate_instance_id(id).map_err(|e| e.to_string())?;
        manifest.server_id = id.clone();
    }
    manifest.validate().map_err(|e| e.to_string())?;
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    let reporter = TauriProgressReporter::new(app.clone());

    szz_core::instance::update_instance(&paths, &manifest, &reporter)
        .await
        .map_err(|e| e.to_string())?;

    let payload = serde_json::json!({
        "instanceId": manifest.server_id,
        "status": "Installed"
    });
    let _ = app.emit("instance-status-changed", &payload);

    Ok(())
}

#[tauri::command]
pub async fn get_storage_usage() -> std::result::Result<szz_core::storage_gc::StorageUsageReport, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        szz_core::storage_gc::get_storage_usage(&paths)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clean_storage_cache(
    options: szz_core::storage_gc::CleanOptions,
) -> std::result::Result<szz_core::storage_gc::CleanSummary, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        szz_core::storage_gc::clean_unused_cache(&paths, &options)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_settings() -> std::result::Result<UserSettings, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || UserSettings::load(&paths))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_settings(settings: UserSettings) -> std::result::Result<UserSettings, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || settings.save(&paths))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reset_settings() -> std::result::Result<UserSettings, String> {
    let paths = SzzPaths::new().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || UserSettings::reset(&paths))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_system_memory_info() -> SystemMemoryInfo {
    szz_core::settings::get_system_memory_info()
}

#[tauri::command]
pub async fn get_server_status(app: AppHandle, server_id: String) -> RemoteServerStatus {
    let upgrade_state = app.state::<UpgradeRequiredState>();
    match szz_core::catalog::fetch_server_status_checked_default(&server_id).await {
        Ok(status) => {
            if status.status != RemoteServerStatusKind::Unknown {
                clear_upgrade_required(&app, &upgrade_state);
            }
            status
        }
        Err(SzzError::UpgradeRequired(info)) => {
            record_upgrade_required(&app, &upgrade_state, &info);
            RemoteServerStatus::unknown()
        }
        Err(_) => RemoteServerStatus::unknown(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use szz_core::catalog::RemoteCatalog;
    use szz_core::instance::InstanceMetadata;
    use szz_core::manifest::{LoaderConfig, LoaderType};

    struct TestDir(PathBuf);

    impl TestDir {
        fn new(label: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "szz-tauri-test-{}-{}",
                label,
                std::process::id()
            ));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn sample_upgrade_info(min_version: &str) -> UpgradeRequiredInfo {
        UpgradeRequiredInfo {
            current_version: "0.1.0".to_string(),
            min_version: Some(min_version.to_string()),
            download_url: "https://szz.nz/download".to_string(),
            message: "Upgrade needed".to_string(),
        }
    }

    #[test]
    fn test_upgrade_required_state_transitions() {
        let state = UpgradeRequiredState::default();
        assert_eq!(state.get(), None);
        assert!(check_upgrade_gate(&state).is_ok());
        assert!(!state.clear());

        let info = sample_upgrade_info("0.3.0");
        assert!(state.set(info.clone()));
        assert!(!state.set(info.clone()));
        assert_eq!(state.get(), Some(info.clone()));
        assert_eq!(check_upgrade_gate(&state), Err(info));

        assert!(state.clear());
        assert_eq!(state.get(), None);
        assert!(check_upgrade_gate(&state).is_ok());
        assert!(!state.clear());
    }

    #[test]
    fn test_426_cached_catalog_and_local_installed_fallback_assembly() {
        let temp = TestDir::new("catalog-426");
        let paths = SzzPaths::custom(&temp.0);

        // 1. Seed a cached catalog -> built with is_offline_cache = false
        let catalog_json = r#"{
            "version": 1,
            "servers": [
                {
                    "id": "cached-srv",
                    "name": "Cached Server",
                    "tagline": "",
                    "manifestUrl": "https://api.szz.nz/api/v1/servers/cached-srv/manifest",
                    "latestManifestVersion": 2,
                    "verified": true,
                    "tags": ["pokemon", "rpg"],
                    "livePlayers": 42,
                    "status": "online"
                }
            ]
        }"#;
        szz_core::catalog::save_cached_catalog(&paths, catalog_json, None, None).unwrap();
        let cached: RemoteCatalog =
            szz_core::catalog::load_cached_catalog(&paths.catalog_cache_file()).unwrap();
        let items = build_cached_catalog_items(&paths, cached.servers, false);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].id, "cached-srv");
        assert!(!items[0].is_offline_cache);
        assert_eq!(items[0].tags, vec!["pokemon".to_string(), "rpg".to_string()]);
        assert_eq!(items[0].live_players, Some(42));
        assert_eq!(
            items[0].server_status,
            Some(szz_core::catalog::RemoteServerStatusKind::Online)
        );
        let serialized_item = serde_json::to_value(&items[0]).unwrap();
        assert_eq!(serialized_item["livePlayers"], 42);
        assert_eq!(serialized_item["serverStatus"], "online");
        assert_eq!(serialized_item["tags"], serde_json::json!(["pokemon", "rpg"]));

        // 2. When catalog cache is missing, local fallback merges installed instances outside fixtures
        let installed_id = "custom-installed-srv";
        let inst_dir = paths.instance_dir(installed_id);
        std::fs::create_dir_all(&inst_dir).unwrap();
        let meta = InstanceMetadata::new(
            installed_id,
            ServerManifest {
                server_id: installed_id.to_string(),
                name: "Custom Installed Server".to_string(),
                server_address: "play.custom.example:25565".to_string(),
                minecraft_version: "1.21.1".to_string(),
                loader: LoaderConfig {
                    loader_type: LoaderType::Fabric,
                    version: "0.16.10".to_string(),
                },
                config: None,
                manifest_version: 4,
                mods: vec![],
            },
        );
        meta.save_to_dir(&inst_dir).unwrap();

        let empty_fixtures = temp.0.join("empty-fixtures");
        std::fs::create_dir_all(&empty_fixtures).unwrap();
        let fallback_items =
            load_local_fallback_catalog(&paths, &empty_fixtures, LocalFallbackMode::UpgradeRequired);
        assert_eq!(fallback_items.len(), 1);
        assert_eq!(fallback_items[0].id, installed_id);
        assert_eq!(fallback_items[0].status, Some(InstanceLifecycleStatus::Installed));
        assert!(fallback_items[0].manifest.is_some());
        assert!(!fallback_items[0].is_offline_cache);
    }
}
