import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { usePlatform, isTauri, UnsubscribeFn } from "./platform";
import {
  createServerStatusFetchGate,
  type ServerStatusFetchGate,
} from "./platform/utils";
import {
  ServerCatalogItem,
  ProgressPayload,
  InstanceLifecycleStatus,
  InstalledInstanceInfo,
  UpgradeRequiredInfo,
  normalizeStatus,
} from "./types/launcher";
import { AccountProfile } from "./types/auth";
import {
  UserSettings,
  ServerStatusPayload,
  DEFAULT_USER_SETTINGS,
} from "./types/settings";
import { ServerSidebar } from "./components/ServerSidebar";
import { ServerDetail } from "./components/ServerDetail";
import { HomePage } from "./pages/HomePage";
import { LogDrawer, LogEntry } from "./components/LogDrawer";
import { LoginModal } from "./components/auth/LoginModal";
import { SettingsModal } from "./components/SettingsModal";
import { LauncherLayout } from "./components/LauncherLayout";
import { LauncherInstallModal } from "./components/LauncherInstallModal";
import { WarningModal } from "./components/WarningModal";
import {
  TopBannerStack,
  UpgradeRequiredModal,
  formatMinVersionLabel,
} from "./components/UpgradeRequiredModal";
import { useSmartDeepLink } from "./hooks/useSmartDeepLink";
import { useAppRouter } from "./hooks/useAppRouter";
import { DownloadLandingPage } from "./pages/DownloadLandingPage";
import { useTheme } from "./hooks/useTheme";
import {
  enrichServerPresentation,
  mergeCatalogWithInstalledInstances,
} from "./lib/catalogPresentation";
import {
  readRecentServers,
  recordRecentServer,
  type RecentServerSnapshot,
} from "./lib/recentServers";
import {
  buildSidebarLibraryServers,
  buildStatusMapPreserveInFlight,
  computeServerDetailOperationProps,
  resolveCatalogOfflineMode,
  resolveDetailServer,
  shouldNavigateHomeAfterUninstall,
} from "./lib/appState";

const MAX_LOG_ENTRIES = 500;

export const App: React.FC = () => {
  const adapter = usePlatform();
  const isWeb = !isTauri();
  const { theme, setTheme, toggleTheme } = useTheme();

  const [servers, setServers] = useState<ServerCatalogItem[]>([]);
  const [desktopLibraryServers, setDesktopLibraryServers] = useState<ServerCatalogItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [statusMap, setStatusMap] = useState<Record<string, InstanceLifecycleStatus>>({});
  const [operatingServerId, setOperatingServerId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressPayload | null>(null);
  const [dryRun, setDryRun] = useState<boolean>(true);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState<UpgradeRequiredInfo | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const lastLoggedUpgradeKeyRef = useRef<string | null>(null);

  // Recent servers for web logged-out sidebar library
  const [recentSnapshots, setRecentSnapshots] = useState<RecentServerSnapshot[]>(() =>
    isWeb ? readRecentServers() : []
  );

  // Authentication & Settings State (Desktop only)
  const [accounts, setAccounts] = useState<AccountProfile[]>([]);
  const activeAccount = accounts.find((a) => a.is_active) ?? null;
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isWebLoginInfoOpen, setIsWebLoginInfoOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);

  // Server Status State
  const [serverStatuses, setServerStatuses] = useState<Record<string, ServerStatusPayload>>({});
  const [fetchingStatusByServer, setFetchingStatusByServer] = useState<Record<string, number>>({});
  const statusFetchGateRef = useRef<ServerStatusFetchGate | null>(null);
  const getStatusFetchGate = useCallback(() => {
    if (!statusFetchGateRef.current) {
      statusFetchGateRef.current = createServerStatusFetchGate();
    }
    return statusFetchGateRef.current;
  }, []);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      statusFetchGateRef.current?.cancelAll();
    };
  }, []);

  const applyUserSettings = useCallback(
    (next: UserSettings) => {
      setSettings(next);
      setTheme(next.launcher.theme);
    },
    [setTheme]
  );

  const addLog = useCallback((level: LogEntry["level"], text: string) => {
    const timeStr = new Date().toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setLogs((prev) => {
      const next: LogEntry[] = [
        ...prev,
        {
          id: crypto.randomUUID(),
          timestamp: timeStr,
          level,
          text,
        },
      ];
      return next.length > MAX_LOG_ENTRIES ? next.slice(-MAX_LOG_ENTRIES) : next;
    });
  }, []);

  const syncUpgradeRequired = useCallback(
    (next: UpgradeRequiredInfo | null) => {
      setUpgradeRequired((prev) => {
        if (!prev && !next) return prev;
        if (
          prev &&
          next &&
          prev.currentVersion === next.currentVersion &&
          (prev.minVersion ?? null) === (next.minVersion ?? null) &&
          prev.downloadUrl === next.downloadUrl &&
          prev.message === next.message
        ) {
          return prev;
        }
        return next;
      });
      if (!next) {
        lastLoggedUpgradeKeyRef.current = null;
        setIsUpgradeModalOpen(false);
        return;
      }

      const key = `${next.minVersion ?? ""}|${next.downloadUrl}`;
      if (lastLoggedUpgradeKeyRef.current !== key) {
        lastLoggedUpgradeKeyRef.current = key;
        addLog(
          "info",
          `런처 업데이트 필요: 현재 v${next.currentVersion}, 최소 지원 ${formatMinVersionLabel(next.minVersion)} (${next.downloadUrl})`
        );
      }
    },
    [addLog]
  );

  const { view, serverId: routeServerId, navigate, navigateToServer } = useAppRouter();
  const currentRouteRef = useRef<{ view: string; serverId?: string }>({ view, serverId: routeServerId });
  currentRouteRef.current = { view, serverId: routeServerId };
  const catalogSyncSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const {
    triggerPlay,
    isPending: isDeepLinkPending,
    isFallbackOpen: isInstallModalOpen,
    closeFallback: closeInstallModal,
    lastServerId: deepLinkServerId,
  } = useSmartDeepLink({
    timeoutMs: 2000,
    onFallback: (serverId) => {
      addLog("info", `[Web] Launcher not detected for '${serverId}'. Displaying install guide modal.`);
    },
    onSuccess: (serverId) => {
      addLog("success", `[Web] szz launcher launched successfully for '${serverId}'!`);
    },
  });

  const applyCatalogSnapshot = useCallback(
    (rawCatalog: ServerCatalogItem[], installedInstances: InstalledInstanceInfo[]) => {
      if (isWeb) {
        const enriched = rawCatalog.map(enrichServerPresentation);
        setServers(enriched);
        setDesktopLibraryServers([]);
        setStatusMap((prev) => buildStatusMapPreserveInFlight(enriched, prev));
        return enriched;
      }

      const merged = mergeCatalogWithInstalledInstances(rawCatalog, installedInstances);
      setServers(merged.catalog);
      setDesktopLibraryServers(merged.libraryServers);
      setStatusMap((prev) => buildStatusMapPreserveInFlight(merged.catalog, prev));
      return merged.catalog;
    },
    [isWeb]
  );

  const refreshInstalledLibrary = useCallback(async () => {
    if (isWeb) return;
    const seq = ++catalogSyncSeqRef.current;
    try {
      const [rawCatalog, installed] = await Promise.all([
        adapter.getCatalog(),
        adapter.listInstalledInstances(),
      ]);
      if (!isMountedRef.current || seq !== catalogSyncSeqRef.current) return;
      applyCatalogSnapshot(rawCatalog, installed);
    } catch (err) {
      console.warn("[szz-ui] Could not refresh installed library:", err);
    }
  }, [adapter, applyCatalogSnapshot, isWeb]);

  useEffect(() => {
    let unlisten: UnsubscribeFn | undefined;
    let unlistenStatus: UnsubscribeFn | undefined;
    let unlistenDeepLink: UnsubscribeFn | undefined;
    let unlistenUpgrade: UnsubscribeFn | undefined;
    let isCancelled = false;

    const attachListeners = async () => {
      const bindListener = async (
        subscribe: () => Promise<UnsubscribeFn>,
        assign: (fn: UnsubscribeFn) => void
      ) => {
        const unsub = await subscribe();
        if (isCancelled) {
          unsub();
        } else {
          assign(unsub);
        }
      };

      try {
        await Promise.all([
          bindListener(
            () => adapter.onUpgradeRequired(syncUpgradeRequired),
            (fn) => {
              unlistenUpgrade = fn;
            }
          ),
          bindListener(
            () =>
              adapter.onLaunchProgress((payload) => {
                if (isCancelled) return;
                setProgress(payload);
                addLog("step", `[${payload.stepNumber}/${payload.totalSteps}] ${payload.message}`);

                if (payload.step === "complete") {
                  setOperatingServerId(null);
                }
              }),
            (fn) => {
              unlisten = fn;
            }
          ),
          bindListener(
            () =>
              adapter.onInstanceStatusChanged(({ instanceId, status: newStatus }) => {
                if (isCancelled) return;
                const norm = normalizeStatus(newStatus);
                setStatusMap((prev) => {
                  if (prev[instanceId] === "Running" && norm === "Installed") {
                    addLog("info", `Game client '${instanceId}' has exited. Status restored to Ready.`);
                  }
                  return prev[instanceId] === norm ? prev : { ...prev, [instanceId]: norm };
                });
              }),
            (fn) => {
              unlistenStatus = fn;
            }
          ),
          bindListener(
            () =>
              adapter.onDeepLink((targetServerId) => {
                if (isCancelled) return;
                navigateToServer(targetServerId);
                addLog("info", `[DeepLink] Activated server instance '${targetServerId}'`);
              }),
            (fn) => {
              unlistenDeepLink = fn;
            }
          ),
        ]);
      } catch (err) {
        console.warn("[szz-ui] Could not attach progress or status listeners:", err);
      }
    };

    const setupApp = async () => {
      try {
        addLog("info", "Initializing szz launcher platform connection...");
        const setupSeq = ++catalogSyncSeqRef.current;

        const [catalog, installed, authState, loadedSettings] = await Promise.all([
          adapter.getCatalog().catch((catErr) => {
            console.warn("Could not load catalog:", catErr);
            return [] as ServerCatalogItem[];
          }),
          adapter.listInstalledInstances().catch(() => [] as InstalledInstanceInfo[]),
          adapter.getAuthState().catch((authErr) => {
            console.warn("Could not load auth state:", authErr);
            return null;
          }),
          adapter.getSettings().catch((settingsErr) => {
            console.warn("Could not load user settings, using defaults:", settingsErr);
            return null;
          }),
        ]);

        if (isCancelled) return;

        if (loadedSettings) {
          applyUserSettings(loadedSettings);
        }

        if (setupSeq === catalogSyncSeqRef.current) {
          const resolvedCatalog = applyCatalogSnapshot(catalog, installed);
          addLog("success", `Loaded server catalog (${resolvedCatalog.length} servers configured)`);
        }

        if (authState) {
          setAccounts(authState.accounts);
          const active = authState.accounts.find((a) => a.is_active);
          if (active) {
            addLog("info", `Active session: ${active.username} (${active.account_type.toUpperCase()})`);
          }
        }
      } catch (err) {
        if (isCancelled) return;
        const errMsg = String(err);
        setErrorBanner(`Failed to load server catalog: ${errMsg}`);
        addLog("error", `Initialization error: ${errMsg}`);
      } finally {
        if (!isCancelled) {
          setIsCatalogLoading(false);
        }
      }
    };

    const initApp = async () => {
      await attachListeners();
      await setupApp();

      try {
        const upgradeState = await adapter.getUpgradeRequired();
        if (!isCancelled) {
          syncUpgradeRequired(upgradeState);
        }
      } catch (err) {
        console.warn("[szz-ui] Could not query upgrade state:", err);
      }
    };

    initApp();

    return () => {
      isCancelled = true;
      unlisten?.();
      unlistenStatus?.();
      unlistenDeepLink?.();
      unlistenUpgrade?.();
    };
  }, []);

  // Poll live status updates while any instance is Running
  useEffect(() => {
    const runningInstanceIds = Object.entries(statusMap)
      .filter(([_, s]) => s === "Running")
      .map(([id]) => id);

    if (runningInstanceIds.length === 0) return;

    const interval = setInterval(async () => {
      await Promise.all(
        runningInstanceIds.map(async (instanceId) => {
          try {
            const rawStatus = await adapter.getInstanceStatus(instanceId);
            const norm = normalizeStatus(rawStatus);
            if (norm !== "Running") {
              setStatusMap((prev) =>
                prev[instanceId] === norm ? prev : { ...prev, [instanceId]: norm }
              );
              addLog("info", `Game client '${instanceId}' exit detected. Status restored to Ready.`);
            }
          } catch (err) {
            console.warn(`[szz-ui] Status polling error for '${instanceId}':`, err);
          }
        })
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [statusMap]);

  const handleSwitchAccount = async (accountId: string) => {
    if (activeAccount?.id === accountId) {
      setIsDropdownOpen(false);
      return;
    }

    try {
      await adapter.switchAccount(accountId);
      setAccounts((prev) =>
        prev.map((a) => ({
          ...a,
          is_active: a.id === accountId,
        }))
      );
      setIsDropdownOpen(false);
      const switched = accounts.find((a) => a.id === accountId);
      if (switched) {
        addLog("info", `Switched active account to '${switched.username}' (${switched.account_type.toUpperCase()})`);
      }
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Failed to switch account: ${errMsg}`);
      addLog("error", `Failed to switch account: ${errMsg}`);
    }
  };

  const handleRemoveAccount = async (accountId: string) => {
    try {
      await adapter.removeAccount(accountId);
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
      addLog("info", "Removed account.");
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Failed to remove account: ${errMsg}`);
      addLog("error", `Failed to remove account: ${errMsg}`);
    }
  };

  const handleCreateDevAccount = async (username: string) => {
    try {
      const newProfile = await adapter.createDevAccount(username);
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
      setIsDropdownOpen(false);
      addLog("success", `Created and selected Dev account '${newProfile.username}'`);
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Failed to create dev account: ${errMsg}`);
      addLog("error", `Failed to create dev account: ${errMsg}`);
    }
  };

  const handleLoginSuccess = async (profile: AccountProfile) => {
    try {
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
      addLog("success", `Successfully authenticated Microsoft account: ${profile.username}`);
    } catch (err) {
      console.warn("Error refreshing auth state after login:", err);
    }
  };

  const detailServer = useMemo(
    () => (view === "detail" ? resolveDetailServer(servers, routeServerId) : null),
    [view, servers, routeServerId]
  );

  // Record valid web server visits into browser LRU recent list
  useEffect(() => {
    if (!isWeb || view !== "detail" || !detailServer) {
      return;
    }
    setRecentSnapshots(
      recordRecentServer({
        id: detailServer.id,
        name: detailServer.name,
        iconUrl: detailServer.iconUrl ?? null,
      })
    );
  }, [isWeb, view, detailServer]);

  const fetchServerStatus = useCallback(
    async (serverItem?: ServerCatalogItem | null) => {
      const target = serverItem ?? detailServer;
      if (!target) return;

      const gate = getStatusFetchGate();
      const token = gate.start(target.id);
      setFetchingStatusByServer((prev) => ({ ...prev, [target.id]: token }));
      let nextPayload: ServerStatusPayload = { status: "unknown" };
      try {
        nextPayload = await adapter.getServerStatus(target.id);
      } catch (err) {
        if (!gate.isLatest(target.id, token)) return;
        console.warn(`[szz-ui] Server status fetch error for '${target.id}':`, err);
      } finally {
        if (!gate.isLatest(target.id, token)) return;
        setServerStatuses((prev) => {
          const existing = prev[target.id];
          if (
            existing &&
            existing.status === nextPayload.status &&
            (existing.playersOnline ?? null) === (nextPayload.playersOnline ?? null) &&
            (existing.playersMax ?? null) === (nextPayload.playersMax ?? null)
          ) {
            return prev;
          }
          return { ...prev, [target.id]: nextPayload };
        });
        setFetchingStatusByServer((prev) => {
          if (prev[target.id] !== token) return prev;
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
      }
    },
    [detailServer, adapter, getStatusFetchGate]
  );

  useEffect(() => {
    if (view === "detail" && detailServer) {
      fetchServerStatus(detailServer);
    }
  }, [view, detailServer?.id, servers.length]);

  const handleSaveSettings = async (newSettings: UserSettings) => {
    const saved = await adapter.updateSettings(newSettings);
    applyUserSettings(saved);
    addLog("info", `Updated launcher settings (Allocated RAM: ${saved.java.allocatedMemoryMb} MB, Resolution: ${saved.game.resolutionWidth}x${saved.game.resolutionHeight})`);
  };

  const handleResetSettings = async () => {
    const reset = await adapter.resetSettings();
    applyUserSettings(reset);
    addLog("info", "Restored launcher settings to factory defaults.");
  };

  const handleToggleThemeWithSync = async () => {
    const nextTheme = theme === "latte" ? "dark" : "latte";
    toggleTheme();
    try {
      const updated = await adapter.updateSettings({
        ...settings,
        launcher: {
          ...settings.launcher,
          theme: nextTheme,
        },
      });
      applyUserSettings(updated);
    } catch {
      // ignore in web sandbox
    }
  };

  // Stage 1: Install instance
  const handleInstall = async (target: ServerCatalogItem) => {
    if (upgradeRequired) {
      setIsUpgradeModalOpen(true);
      return;
    }
    if (operatingServerId !== null) return;

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Installing" }));

    addLog("cmd", `Starting pre-install sync pipeline for '${target.name}' (dryRun=${dryRun})...`);

    try {
      await adapter.installInstance({
        manifestPath: target.manifestPath,
        instanceId: target.id,
        dryRun,
      });

      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setOperatingServerId(null);
      addLog("success", `Instance '${target.name}' pre-installed successfully! Ready to play.`);
      if (!dryRun) {
        await refreshInstalledLibrary();
      }
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Installation failed: ${errMsg}`);
      addLog("error", `Install error: ${errMsg}`);
      setStatusMap((prev) => ({ ...prev, [target.id]: "NotInstalled" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  // Stage 2: Launch installed instance
  const handleLaunch = async (target: ServerCatalogItem) => {
    if (operatingServerId !== null) return;

    if (
      statusMap[target.id] === "UpdateAvailable" ||
      statusMap[target.id] === "Updating"
    ) {
      setErrorBanner("최신 버전 매니페스트가 존재합니다. 게임을 실행하기 전에 먼저 업데이트를 완료해주세요.");
      return;
    }

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Running" }));

    addLog("cmd", `Launching instance '${target.id}' (dryRun=${dryRun})...`);

    try {
      const result = await adapter.launchInstance({
        instanceId: target.id,
        dryRun,
      });

      setLastCommand(result.commandLine);
      if (dryRun) {
        addLog("success", "Dry-run verification completed successfully! Game launch command generated.");
        setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      } else {
        addLog("success", `Game client launched successfully! (PID: ${result.pid ?? "Unknown"})`);
        setStatusMap((prev) => ({ ...prev, [target.id]: "Running" }));
      }
      setOperatingServerId(null);
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Launch failed: ${errMsg}`);
      addLog("error", `Launch error: ${errMsg}`);
      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  // Stage 3: Incremental Update
  const handleUpdate = async (target: ServerCatalogItem) => {
    if (upgradeRequired) {
      setIsUpgradeModalOpen(true);
      return;
    }
    if (operatingServerId !== null) return;
    if (!target.manifest) {
      setErrorBanner(`Cannot update '${target.name}': Remote manifest is missing.`);
      return;
    }

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Updating" }));

    addLog(
      "cmd",
      `Starting incremental update for '${target.name}' to manifest v${
        target.latestManifestVersion ?? target.manifest.manifestVersion
      }...`
    );

    try {
      await adapter.updateInstance({
        manifest: target.manifest,
        instanceId: target.id,
      });

      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setOperatingServerId(null);
      addLog("success", `Instance '${target.name}' incrementally updated successfully! Ready to play.`);
      await handleRefreshCatalog();
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Incremental update failed: ${errMsg}`);
      addLog("error", `Update error: ${errMsg}`);
      setStatusMap((prev) => ({ ...prev, [target.id]: "UpdateAvailable" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  // Web custom protocol play trigger with smart fallback detection
  const handlePlay = async (target: ServerCatalogItem) => {
    addLog("info", `[Web] Triggering szz:// protocol for '${target.name}'...`);
    try {
      await triggerPlay(target.id);
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Play failed: ${errMsg}`);
      addLog("error", `Play error: ${errMsg}`);
    }
  };

  // Refresh Catalog & Installed Library
  const handleRefreshCatalog = async () => {
    setIsRefreshingCatalog(true);
    addLog("cmd", "Refreshing server catalog from remote endpoint...");
    const seq = ++catalogSyncSeqRef.current;
    try {
      const [catalog, installed] = await Promise.all([
        adapter.getCatalog(),
        isWeb ? Promise.resolve([] as InstalledInstanceInfo[]) : adapter.listInstalledInstances(),
      ]);
      if (!isMountedRef.current || seq !== catalogSyncSeqRef.current) return;
      const resolved = applyCatalogSnapshot(catalog, installed);
      addLog("success", `Server catalog refreshed (${resolved.length} servers found).`);
    } catch (err) {
      if (!isMountedRef.current) return;
      const errMsg = String(err);
      setErrorBanner(`Failed to refresh catalog: ${errMsg}`);
      addLog("error", `Catalog refresh error: ${errMsg}`);
    } finally {
      if (isMountedRef.current) {
        setIsRefreshingCatalog(false);
      }
    }
  };

  // Uninstall instance
  const handleUninstall = async (target: ServerCatalogItem) => {
    if (operatingServerId !== null) return;

    const confirmed = window.confirm(
      `'${target.name}' 인스턴스를 삭제하시겠습니까? (다른 인스턴스에서 사용하지 않는 고아 모드 파일은 자동으로 정리됩니다)`
    );
    if (!confirmed) return;

    setErrorBanner(null);
    setOperatingServerId(target.id);
    try {
      await adapter.uninstallInstance(target.id);
      setStatusMap((prev) => ({ ...prev, [target.id]: "NotInstalled" }));
      addLog("info", `Uninstalled instance '${target.id}'.`);
      await refreshInstalledLibrary();
      const route = currentRouteRef.current;
      if (
        shouldNavigateHomeAfterUninstall(target) &&
        route.view === "detail" &&
        route.serverId === target.id
      ) {
        navigate("home");
      }
    } catch (err) {
      const errMsg = String(err);
      setErrorBanner(`Uninstall failed: ${errMsg}`);
      addLog("error", `Uninstall error: ${errMsg}`);
    } finally {
      setOperatingServerId(null);
    }
  };

  const runningInstanceEntry = Object.entries(statusMap).find(([_, s]) => s === "Running");
  const isAnyInstanceRunning = Boolean(runningInstanceEntry);
  const runningInstanceId = runningInstanceEntry ? runningInstanceEntry[0] : null;

  const sidebarLibraryServers = useMemo(
    () =>
      buildSidebarLibraryServers({
        isWeb,
        desktopLibraryServers,
        remoteCatalog: servers,
        recentSnapshots,
      }),
    [isWeb, desktopLibraryServers, servers, recentSnapshots]
  );

  const isOfflineMode = useMemo(() => resolveCatalogOfflineMode(servers), [servers]);
  const retryTargetServer =
    (deepLinkServerId ? servers.find((s) => s.id === deepLinkServerId) : null) ??
    detailServer ??
    servers[0] ??
    null;

  const renderMainContent = () => {
    if (view === "download") {
      return <DownloadLandingPage onBack={() => navigate("home")} />;
    }

    if (view === "detail") {
      if (isCatalogLoading && !detailServer) {
        return (
          <div className="flex-1 flex items-center justify-center text-szz-subtext-1 text-sm font-pixel">
            서버 정보를 불러오는 중입니다...
          </div>
        );
      }

      if (!detailServer) {
        return (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-base font-bold text-szz-text">
              요청한 서버를 찾을 수 없습니다.
            </p>
            <button
              type="button"
              onClick={() => navigate("home")}
              className="px-4 py-2 rounded-lg bg-szz-matcha text-szz-action-play-text text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              홈으로
            </button>
          </div>
        );
      }

      const detailOp = computeServerDetailOperationProps({
        serverId: detailServer.id,
        operatingServerId,
        progress,
        isDeepLinkPending,
        deepLinkServerId,
      });

      return (
        <ServerDetail
          server={detailServer}
          status={statusMap[detailServer.id] ?? "NotInstalled"}
          progress={detailOp.progress}
          isOperating={detailOp.isOperating}
          isAnyOperationInFlight={detailOp.isAnyOperationInFlight}
          onBack={() => navigate("home")}
          onInstall={() => handleInstall(detailServer)}
          onLaunch={() => handleLaunch(detailServer)}
          onUninstall={() => handleUninstall(detailServer)}
          onUpdate={() => handleUpdate(detailServer)}
          onPlay={() => handlePlay(detailServer)}
          dryRun={dryRun}
          serverStatus={serverStatuses[detailServer.id] ?? null}
          isPinging={Boolean(fetchingStatusByServer[detailServer.id])}
          onRefreshPing={() => fetchServerStatus(detailServer)}
          isUpgradeRequired={Boolean(upgradeRequired)}
          onUpgradeBlocked={() => setIsUpgradeModalOpen(true)}
        />
      );
    }

    return (
      <HomePage
        servers={servers.filter((s) => !s.isInstalledOnly)}
        isLoading={isCatalogLoading}
        onSelectServer={(s) => navigateToServer(s.id)}
      />
    );
  };

  return (
    <LauncherLayout
      sidebar={
        <ServerSidebar
          isWeb={isWeb}
          currentView={view}
          onNavigateHome={() => navigate("home")}
          onNavigateDownload={() => navigate("download")}
          servers={sidebarLibraryServers}
          selectedServerId={view === "detail" ? routeServerId ?? null : null}
          onSelectServer={(s) => navigateToServer(s.id)}
          isLaunching={operatingServerId !== null || isDeepLinkPending}
          isOfflineMode={isOfflineMode}
          statusMap={statusMap}
          activeAccount={activeAccount}
          accounts={accounts}
          isDropdownOpen={isDropdownOpen}
          onToggleDropdown={() => setIsDropdownOpen((prev) => !prev)}
          onSwitchAccount={handleSwitchAccount}
          onRemoveAccount={handleRemoveAccount}
          onCreateDevAccount={handleCreateDevAccount}
          onOpenLoginModal={() => {
            if (isWeb) {
              setIsWebLoginInfoOpen(true);
              return;
            }
            setIsDropdownOpen(false);
            setIsLoginModalOpen(true);
          }}
          onCloseDropdown={() => setIsDropdownOpen(false)}
          theme={theme}
          onToggleTheme={isWeb ? handleToggleThemeWithSync : undefined}
          onOpenSettingsModal={!isWeb ? () => setIsSettingsModalOpen(true) : undefined}
          onRefreshCatalog={!isWeb ? handleRefreshCatalog : undefined}
          isRefreshingCatalog={isRefreshingCatalog}
          isUpgradeRequired={Boolean(upgradeRequired)}
        />
      }
      errorBanner={
        <TopBannerStack
          upgradeInfo={upgradeRequired}
          onOpenUpgradeModal={() => setIsUpgradeModalOpen(true)}
          errorBanner={errorBanner}
          onDismissError={() => setErrorBanner(null)}
        />
      }
      drawer={
        <LogDrawer
          logs={logs}
          dryRun={dryRun}
          onToggleDryRun={setDryRun}
          lastCommand={lastCommand}
          onClearLogs={() => setLogs([])}
          isLaunching={operatingServerId !== null || isDeepLinkPending}
        />
      }
      modals={
        <>
          {!isWeb && isLoginModalOpen && (
            <LoginModal
              isOpen={isLoginModalOpen}
              onClose={() => setIsLoginModalOpen(false)}
              onLoginSuccess={handleLoginSuccess}
            />
          )}
          {!isWeb && isSettingsModalOpen && (
            <SettingsModal
              isOpen={isSettingsModalOpen}
              onClose={() => setIsSettingsModalOpen(false)}
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onResetSettings={handleResetSettings}
              isAnyInstanceRunning={isAnyInstanceRunning || operatingServerId !== null}
              runningInstanceId={runningInstanceId}
            />
          )}
          {isWeb && (
            <WarningModal
              isOpen={isWebLoginInfoOpen}
              variant="info"
              hideCancel
              title="웹 로그인 안내"
              confirmLabel="확인"
              onClose={() => setIsWebLoginInfoOpen(false)}
              onConfirm={() => setIsWebLoginInfoOpen(false)}
            >
              <p className="text-szz-subtext-1">
                웹 로그인 및 라이브러리 동기화는 Phase 5에서 제공될 예정입니다.
              </p>
            </WarningModal>
          )}
          <LauncherInstallModal
            isOpen={isInstallModalOpen}
            serverName={retryTargetServer?.name}
            onClose={closeInstallModal}
            onDownload={() => {
              closeInstallModal();
              navigate("download");
            }}
            onRetry={() => {
              if (retryTargetServer) {
                handlePlay(retryTargetServer);
              }
            }}
            isRetrying={isDeepLinkPending}
          />
          <UpgradeRequiredModal
            isOpen={isUpgradeModalOpen}
            upgradeInfo={upgradeRequired}
            onClose={() => setIsUpgradeModalOpen(false)}
            onOpenExternalUrl={(url) => adapter.openExternalUrl(url)}
          />
        </>
      }
    >
      {renderMainContent()}
    </LauncherLayout>
  );
};
