import React, { Suspense, useEffect, useState, useCallback, useRef, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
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
import { LoginModal } from "./components/auth/LoginModal";
import { SettingsModal } from "./components/SettingsModal";
import { LauncherLayout } from "./components/LauncherLayout";
import { LauncherInstallModal } from "./components/LauncherInstallModal";
import {
  TopBannerStack,
  UpgradeRequiredModal,
} from "./components/UpgradeRequiredModal";
import { Button, ConfirmModal } from "./components/ui";
import { useSmartDeepLink } from "./hooks/useSmartDeepLink";
import { useAppRouter } from "./hooks/useAppRouter";
import { DownloadLandingPage } from "./pages/DownloadLandingPage";
import { useTheme } from "./hooks/useTheme";
import {
  enrichServerPresentation,
  mergeCatalogWithInstalledInstances,
} from "./lib/catalogPresentation";
import {
  advanceStudioRecentPosition,
  mergeRecentServersWithSession,
  readRecentServers,
  recordRecentServer,
  type RecentServerSnapshot,
  type StudioRecentEntry,
} from "./lib/recentServers";
import {
  buildSidebarLibraryServers,
  buildStatusMapPreserveInFlight,
  computeServerDetailOperationProps,
  reconcileStaleLoopback,
  resolveCatalogOfflineMode,
  resolveDetailServer,
  resolveInstallModalTargetServer,
  shouldNavigateHomeAfterUninstall,
} from "./lib/appState";
import {
  collectStudioBlobUrlsForCleanup,
  createInitialStudioSession,
  generateStudioChannelId,
  mergeCatalogWithStudioChannel,
  publishStudioChannel,
  registerStudioBlobUrl,
  revertStudioDraft,
  saveStudioDraft,
  unpublishStudioChannel,
  validateStudioImageFile,
  type StudioChannelData,
  type StudioSessionState,
  type StudioTransitionResult,
} from "./lib/studioSession";
import { resolveServerAllowedBlobUrls } from "./lib/urlPolicy";
import { AUTH_COPY } from "./copy/auth";
import { COMMON_COPY } from "./copy/common";
import { formatLauncherError } from "./copy/errors";
import { LAUNCHER_COPY } from "./copy/launcher";
import { STUDIO_COPY } from "./copy/studio";

const LazyStudioPage = React.lazy(() =>
  import("./pages/StudioPage").then((m) => ({ default: m.StudioPage }))
);

export const App: React.FC = () => {
  const adapter = usePlatform();
  const isWeb = !isTauri();
  const canAccessCreatorStudio = adapter.capabilities.canAccessCreatorStudio;
  const { theme, setTheme, toggleTheme } = useTheme();

  const [servers, setServers] = useState<ServerCatalogItem[]>([]);
  const [desktopLibraryServers, setDesktopLibraryServers] = useState<ServerCatalogItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [statusMap, setStatusMap] = useState<Record<string, InstanceLifecycleStatus>>({});
  const [operatingServerId, setOperatingServerId] = useState<string | null>(null);
  const [uninstallingServerId, setUninstallingServerId] = useState<string | null>(null);
  const [pendingUninstallTarget, setPendingUninstallTarget] =
    useState<ServerCatalogItem | null>(null);
  const [progress, setProgress] = useState<ProgressPayload | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState<UpgradeRequiredInfo | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);

  const [recentSnapshots, setRecentSnapshots] = useState<RecentServerSnapshot[]>(() =>
    isWeb ? readRecentServers() : []
  );
  const [studioSession, setStudioSession] = useState<StudioSessionState | null>(null);
  const studioSessionRef = useRef<StudioSessionState | null>(null);
  studioSessionRef.current = studioSession;
  const [studioRecentInsertIndex, setStudioRecentInsertIndex] = useState<number | null>(null);
  const lastRecordedDetailIdRef = useRef<string | null>(null);

  const commitStudioSession = useCallback(
    (
      updater:
        | StudioSessionState
        | null
        | ((prev: StudioSessionState | null) => StudioSessionState | null)
    ): StudioSessionState | null => {
      const next =
        typeof updater === "function" ? updater(studioSessionRef.current) : updater;
      studioSessionRef.current = next;
      setStudioSession(next);
      return next;
    },
    []
  );

  const revokeStudioBlobUrls = useCallback((session: StudioSessionState | null) => {
    if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") {
      return;
    }
    for (const url of collectStudioBlobUrlsForCleanup(session)) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeStudioBlobUrls(studioSessionRef.current);
    };
  }, [revokeStudioBlobUrls]);

  const [accounts, setAccounts] = useState<AccountProfile[]>([]);
  const activeAccount = accounts.find((a) => a.is_active) ?? null;
  const activeAccountIdRef = useRef<string | null>(null);
  activeAccountIdRef.current = activeAccount?.id ?? null;

  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isWebLoginInfoOpen, setIsWebLoginInfoOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);

  const [isLoopbackWaiting, setIsLoopbackWaiting] = useState<boolean>(false);
  const [loopbackError, setLoopbackError] = useState<string | null>(null);
  const loopbackSeqRef = useRef(0);
  const loopbackActiveRef = useRef(false);

  const uninstallingRef = useRef(false);

  const [serverStatuses, setServerStatuses] = useState<Record<string, ServerStatusPayload>>({});
  const [fetchingStatusByServer, setFetchingStatusByServer] = useState<Record<string, number>>({});
  const statusFetchGateRef = useRef<ServerStatusFetchGate | null>(null);
  const getStatusFetchGate = useCallback(() => {
    if (!statusFetchGateRef.current) {
      statusFetchGateRef.current = createServerStatusFetchGate();
    }
    return statusFetchGateRef.current;
  }, []);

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
        setIsUpgradeModalOpen(false);
      }
    },
    []
  );

  const { view, serverId: routeServerId, navigate, navigateToServer } = useAppRouter(
    undefined,
    undefined,
    { allowStudio: canAccessCreatorStudio }
  );
  const currentRouteRef = useRef<{ view: string; serverId?: string }>({
    view,
    serverId: routeServerId,
  });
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
    cancelPending: cancelDeepLinkPending,
    lastServerId: deepLinkServerId,
  } = useSmartDeepLink({
    timeoutMs: 2000,
  });

  useEffect(() => {
    cancelDeepLinkPending();
  }, [view, routeServerId, cancelDeepLinkPending]);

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
                setStatusMap((prev) =>
                  prev[instanceId] === norm ? prev : { ...prev, [instanceId]: norm }
                );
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
          applyCatalogSnapshot(catalog, installed);
        }

        if (authState) {
          setAccounts(authState.accounts);
        }
      } catch (err) {
        if (isCancelled) return;
        setErrorBanner(formatLauncherError("catalog", err));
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
    } catch (err) {
      setErrorBanner(formatLauncherError("authSwitch", err));
    }
  };

  const handleRemoveAccount = async (accountId: string) => {
    try {
      await adapter.removeAccount(accountId);
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
    } catch (err) {
      setErrorBanner(formatLauncherError("authRemove", err));
    }
  };

  const handleCreateDevAccount = async (username: string) => {
    try {
      await adapter.createDevAccount(username);
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
      setIsDropdownOpen(false);
    } catch (err) {
      setErrorBanner(formatLauncherError("authCreateDev", err));
    }
  };

  const handleLoginSuccess = async (_profile: AccountProfile) => {
    try {
      const authState = await adapter.getAuthState();
      setAccounts(authState.accounts);
    } catch (err) {
      console.warn("Error refreshing auth state after login:", err);
    }
  };

  const handleCancelLoopback = useCallback(() => {
    loopbackSeqRef.current += 1;
    loopbackActiveRef.current = false;
    setIsLoopbackWaiting(false);
    setLoopbackError(null);
  }, []);

  const handleStartLoopback = useCallback(async () => {
    const seq = ++loopbackSeqRef.current;
    const expectedAccountId = activeAccountIdRef.current;
    loopbackActiveRef.current = true;
    setLoopbackError(null);
    setIsLoopbackWaiting(true);

    try {
      const profile = await invoke<AccountProfile>("start_login_loopback");
      if (!isMountedRef.current) return;

      const isStaleOrCancelled =
        !loopbackActiveRef.current ||
        seq !== loopbackSeqRef.current ||
        activeAccountIdRef.current !== expectedAccountId;

      if (isStaleOrCancelled) {
        const restoreTargetId = activeAccountIdRef.current ?? expectedAccountId;
        await reconcileStaleLoopback({
          resolvedProfileId: profile.id,
          expectedAccountId: restoreTargetId,
          switchAccount: (id) => adapter.switchAccount(id),
          refreshAuthState: async () => {
            const authState = await adapter.getAuthState();
            if (isMountedRef.current) {
              setAccounts(authState.accounts);
            }
          },
        });
        return;
      }

      loopbackActiveRef.current = false;
      await handleLoginSuccess(profile);
      if (!isMountedRef.current || seq !== loopbackSeqRef.current) {
        return;
      }
      setIsLoopbackWaiting(false);
      setIsLoginModalOpen(false);
    } catch (err) {
      if (!isMountedRef.current || !loopbackActiveRef.current || seq !== loopbackSeqRef.current) {
        return;
      }
      loopbackActiveRef.current = false;
      setIsLoopbackWaiting(false);
      setLoopbackError(formatLauncherError("loginLoopback", err));
    }
  }, [adapter]);

  const publicSavedChannel =
    canAccessCreatorStudio && studioSession?.saved.visibility === "public"
      ? studioSession.saved
      : null;

  const effectiveServers = useMemo(
    () =>
      publicSavedChannel
        ? mergeCatalogWithStudioChannel(servers, publicSavedChannel)
        : servers,
    [servers, publicSavedChannel]
  );

  const studioChannelId = studioSession?.saved.id ?? null;
  const studioBlobUrls = studioSession?.blobUrls;

  const detailServer = useMemo(
    () => (view === "detail" ? resolveDetailServer(effectiveServers, routeServerId) : null),
    [view, effectiveServers, routeServerId]
  );

  const detailServerId = detailServer?.id ?? null;
  const detailServerName = detailServer?.name ?? "";
  const detailServerIconUrl = detailServer?.iconUrl ?? null;

  useEffect(() => {
    if (!isWeb || view !== "detail" || !detailServerId) {
      lastRecordedDetailIdRef.current = null;
      return;
    }
    if (lastRecordedDetailIdRef.current === detailServerId) {
      return;
    }
    lastRecordedDetailIdRef.current = detailServerId;
    if (studioChannelId && detailServerId === studioChannelId) {
      setStudioRecentInsertIndex((prev) => (prev === 0 ? prev : 0));
      return;
    }
    const previousPersisted = readRecentServers();
    const currentSaved = studioSessionRef.current?.saved;
    setRecentSnapshots(
      recordRecentServer({
        id: detailServerId,
        name: detailServerName,
        iconUrl: detailServerIconUrl,
      })
    );
    if (currentSaved && currentSaved.visibility === "public") {
      setStudioRecentInsertIndex((prev) => {
        if (prev === null) {
          return prev;
        }
        const next = advanceStudioRecentPosition(
          {
            id: currentSaved.id,
            name: currentSaved.name,
            iconUrl: currentSaved.iconUrl,
            insertIndex: prev,
          },
          previousPersisted,
          detailServerId
        );
        return next ? next.insertIndex : null;
      });
    }
  }, [isWeb, view, detailServerId, detailServerName, detailServerIconUrl, studioChannelId]);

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
  };

  const handleResetSettings = async () => {
    const reset = await adapter.resetSettings();
    applyUserSettings(reset);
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

  const isInstanceOperationLocked = () =>
    operatingServerId !== null || uninstallingServerId !== null || uninstallingRef.current;

  const handleInstall = async (target: ServerCatalogItem) => {
    if (upgradeRequired) {
      setIsUpgradeModalOpen(true);
      return;
    }
    if (isInstanceOperationLocked()) {
      return;
    }

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Installing" }));

    try {
      await adapter.installInstance({
        manifestPath: target.manifestPath,
        instanceId: target.id,
        dryRun: false,
      });

      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setOperatingServerId(null);
      await refreshInstalledLibrary();
    } catch (err) {
      setErrorBanner(formatLauncherError("install", err));
      setStatusMap((prev) => ({ ...prev, [target.id]: "NotInstalled" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  const handleLaunch = async (target: ServerCatalogItem) => {
    if (isInstanceOperationLocked()) {
      return;
    }

    if (
      statusMap[target.id] === "UpdateAvailable" ||
      statusMap[target.id] === "Updating"
    ) {
      setErrorBanner(LAUNCHER_COPY.detail.updateRequiredBeforeLaunch);
      return;
    }

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Running" }));

    try {
      await adapter.launchInstance({
        instanceId: target.id,
        dryRun: false,
      });

      setStatusMap((prev) => ({ ...prev, [target.id]: "Running" }));
      setOperatingServerId(null);
    } catch (err) {
      setErrorBanner(formatLauncherError("launch", err));
      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  const handleUpdate = async (target: ServerCatalogItem) => {
    if (upgradeRequired) {
      setIsUpgradeModalOpen(true);
      return;
    }
    if (isInstanceOperationLocked()) {
      return;
    }
    if (!target.manifest) {
      setErrorBanner(LAUNCHER_COPY.detail.missingManifestForUpdate(target.name));
      return;
    }

    setErrorBanner(null);
    setOperatingServerId(target.id);
    setProgress(null);
    setStatusMap((prev) => ({ ...prev, [target.id]: "Updating" }));

    try {
      await adapter.updateInstance({
        manifest: target.manifest,
        instanceId: target.id,
      });

      setStatusMap((prev) => ({ ...prev, [target.id]: "Installed" }));
      setOperatingServerId(null);
      await handleRefreshCatalog();
    } catch (err) {
      setErrorBanner(formatLauncherError("update", err));
      setStatusMap((prev) => ({ ...prev, [target.id]: "UpdateAvailable" }));
      setProgress(null);
      setOperatingServerId(null);
    }
  };

  const handleCreateStudioChannel = useCallback(() => {
    const existingIds = new Set(servers.map((s) => s.id));
    if (studioSessionRef.current) {
      existingIds.add(studioSessionRef.current.saved.id);
    }
    const next = createInitialStudioSession(generateStudioChannelId(existingIds));
    commitStudioSession(next);
    setStudioRecentInsertIndex(null);
  }, [servers, commitStudioSession]);

  const handleUpdateStudioDraft = useCallback(
    (updater: (prev: StudioChannelData) => StudioChannelData) => {
      commitStudioSession((prev) => (prev ? { ...prev, draft: updater(prev.draft) } : prev));
    },
    [commitStudioSession]
  );

  const handleRegisterStudioImage = useCallback(
    (file: File): { ok: true; url: string } | { ok: false; error: string } => {
      const check = validateStudioImageFile(file);
      if (!check.ok) {
        return {
          ok: false,
          error:
            check.reason === "size"
              ? STUDIO_COPY.media.invalidSize
              : STUDIO_COPY.media.invalidMime,
        };
      }
      if (!studioSessionRef.current) {
        return { ok: false, error: STUDIO_COPY.editor.invalidFileNotice };
      }
      const url = URL.createObjectURL(file);
      const committed = commitStudioSession((prev) =>
        prev ? registerStudioBlobUrl(prev, url) : prev
      );
      if (!committed) {
        if (typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
        return { ok: false, error: STUDIO_COPY.editor.invalidFileNotice };
      }
      return { ok: true, url };
    },
    [commitStudioSession]
  );

  const applyStudioTransition = useCallback(
    (transition: (session: StudioSessionState) => StudioTransitionResult): StudioTransitionResult => {
      const current = studioSessionRef.current;
      if (!current) {
        return { ok: false, errors: {} };
      }
      const res = transition(current);
      if (res.ok) {
        commitStudioSession(res.session);
        if (res.session.saved.visibility !== "public") {
          setStudioRecentInsertIndex(null);
        }
      }
      return res;
    },
    [commitStudioSession]
  );

  const handleSaveStudio = useCallback(
    (): StudioTransitionResult => applyStudioTransition(saveStudioDraft),
    [applyStudioTransition]
  );

  const handleRevertStudio = useCallback(() => {
    commitStudioSession((prev) => (prev ? revertStudioDraft(prev) : prev));
  }, [commitStudioSession]);

  const handlePublishStudio = useCallback(
    (): StudioTransitionResult => applyStudioTransition(publishStudioChannel),
    [applyStudioTransition]
  );

  const handleUnpublishStudio = useCallback(() => {
    const current = studioSessionRef.current;
    if (!current) return;
    const next = unpublishStudioChannel(current);
    commitStudioSession(next);
    setStudioRecentInsertIndex(null);
    if (
      currentRouteRef.current.view === "detail" &&
      currentRouteRef.current.serverId === current.saved.id
    ) {
      navigate("home");
    }
  }, [navigate, commitStudioSession]);

  const handleDeleteStudio = useCallback(() => {
    const current = studioSessionRef.current;
    commitStudioSession(null);
    revokeStudioBlobUrls(current);
    setStudioRecentInsertIndex(null);
    if (
      current &&
      currentRouteRef.current.view === "detail" &&
      currentRouteRef.current.serverId === current.saved.id
    ) {
      navigate("home");
    }
  }, [navigate, revokeStudioBlobUrls, commitStudioSession]);

  const handlePlay = async (target: ServerCatalogItem) => {
    if (target.whitelistEnabled) {
      return;
    }
    try {
      await triggerPlay(target.id);
    } catch (err) {
      setErrorBanner(formatLauncherError("play", err));
    }
  };

  const handleRefreshCatalog = async () => {
    const seq = ++catalogSyncSeqRef.current;
    try {
      const [catalog, installed] = await Promise.all([
        adapter.getCatalog(),
        isWeb ? Promise.resolve([] as InstalledInstanceInfo[]) : adapter.listInstalledInstances(),
      ]);
      if (!isMountedRef.current || seq !== catalogSyncSeqRef.current) return;
      applyCatalogSnapshot(catalog, installed);
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorBanner(formatLauncherError("catalog", err));
    }
  };

  const handleRequestUninstall = (target: ServerCatalogItem) => {
    if (isInstanceOperationLocked()) {
      return;
    }
    setPendingUninstallTarget(target);
  };

  const handleConfirmUninstall = async () => {
    const target = pendingUninstallTarget;
    if (!target || isInstanceOperationLocked()) {
      return;
    }

    uninstallingRef.current = true;
    setUninstallingServerId(target.id);
    setErrorBanner(null);

    try {
      const latestStatus = await adapter
        .getInstanceStatus(target.id)
        .catch(() => statusMap[target.id] ?? "NotInstalled");
      if (normalizeStatus(latestStatus) === "Running") {
        setStatusMap((prev) => ({ ...prev, [target.id]: "Running" }));
        setErrorBanner(LAUNCHER_COPY.uninstallRunningWarning(target.name));
        setPendingUninstallTarget(null);
        return;
      }

      await adapter.uninstallInstance(target.id);
      setStatusMap((prev) => ({ ...prev, [target.id]: "NotInstalled" }));
      setPendingUninstallTarget(null);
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
      setErrorBanner(formatLauncherError("uninstall", err));
      setPendingUninstallTarget(null);
    } finally {
      uninstallingRef.current = false;
      setUninstallingServerId(null);
    }
  };

  const runningInstanceEntry = Object.entries(statusMap).find(([_, s]) => s === "Running");
  const isAnyInstanceRunning = Boolean(runningInstanceEntry);
  const runningInstanceId = runningInstanceEntry ? runningInstanceEntry[0] : null;

  const mergedRecentSnapshots = useMemo(() => {
    const entry: StudioRecentEntry | null =
      publicSavedChannel && studioRecentInsertIndex !== null
        ? {
            id: publicSavedChannel.id,
            name: publicSavedChannel.name.trim(),
            iconUrl: publicSavedChannel.iconUrl,
            insertIndex: studioRecentInsertIndex,
          }
        : null;
    return mergeRecentServersWithSession(recentSnapshots, entry);
  }, [recentSnapshots, publicSavedChannel, studioRecentInsertIndex]);

  const sidebarLibraryServers = useMemo(
    () =>
      buildSidebarLibraryServers({
        isWeb,
        desktopLibraryServers,
        remoteCatalog: effectiveServers,
        recentSnapshots: mergedRecentSnapshots,
      }),
    [isWeb, desktopLibraryServers, effectiveServers, mergedRecentSnapshots]
  );

  const isOfflineMode = useMemo(() => resolveCatalogOfflineMode(servers), [servers]);
  const handleStaleAuthResolution = useCallback(
    async (resolvedProfileId: string, expectedAccountId: string | null) => {
      await reconcileStaleLoopback({
        resolvedProfileId,
        expectedAccountId,
        switchAccount: (id) => adapter.switchAccount(id),
        refreshAuthState: async () => {
          const authState = await adapter.getAuthState();
          if (isMountedRef.current) {
            setAccounts(authState.accounts);
          }
        },
      });
    },
    [adapter]
  );

  const loopbackModalState = useMemo(
    () => ({
      isWaiting: isLoopbackWaiting,
      error: loopbackError,
      onStart: handleStartLoopback,
      onCancel: handleCancelLoopback,
    }),
    [isLoopbackWaiting, loopbackError, handleStartLoopback, handleCancelLoopback]
  );
  const retryTargetServer = useMemo(
    () => resolveInstallModalTargetServer(effectiveServers, deepLinkServerId),
    [effectiveServers, deepLinkServerId]
  );

  const renderMainContent = () => {
    if (view === "download") {
      return <DownloadLandingPage onBack={() => navigate("home")} />;
    }

    if (canAccessCreatorStudio && view === "studio") {
      return (
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-szz-subtext-1 text-base font-pixel">
              {LAUNCHER_COPY.detail.loading}
            </div>
          }
        >
          <LazyStudioPage
            session={studioSession}
            onCreateChannel={handleCreateStudioChannel}
            onUpdateDraft={handleUpdateStudioDraft}
            onRegisterLocalImage={handleRegisterStudioImage}
            onSave={handleSaveStudio}
            onRevertDraft={handleRevertStudio}
            onPublish={handlePublishStudio}
            onUnpublish={handleUnpublishStudio}
            onDeleteChannel={handleDeleteStudio}
            onOpenPublicDetail={(id) => navigateToServer(id)}
          />
        </Suspense>
      );
    }

    if (view === "detail") {
      if (isCatalogLoading && !detailServer) {
        return (
          <div className="flex-1 flex items-center justify-center text-szz-subtext-1 text-base font-pixel">
            {LAUNCHER_COPY.detail.loading}
          </div>
        );
      }

      if (!detailServer) {
        return (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-base font-bold text-szz-text">{LAUNCHER_COPY.detail.notFound}</p>
            <Button variant="primary" size="md" onClick={() => navigate("home")}>
              {COMMON_COPY.actions.goHome}
            </Button>
          </div>
        );
      }

      const detailOp = computeServerDetailOperationProps({
        serverId: detailServer.id,
        operatingServerId,
        uninstallingServerId,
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
          onUninstall={() => handleRequestUninstall(detailServer)}
          onUpdate={() => handleUpdate(detailServer)}
          onPlay={() => handlePlay(detailServer)}
          serverStatus={serverStatuses[detailServer.id] ?? null}
          isPinging={Boolean(fetchingStatusByServer[detailServer.id])}
          isUpgradeRequired={Boolean(upgradeRequired)}
          onUpgradeBlocked={() => setIsUpgradeModalOpen(true)}
          allowedBlobUrls={resolveServerAllowedBlobUrls(
            detailServer.id,
            studioChannelId,
            studioBlobUrls
          )}
        />
      );
    }

    return (
      <HomePage
        servers={effectiveServers.filter((s) => !s.isInstalledOnly)}
        isLoading={isCatalogLoading}
        onSelectServer={(s) => navigateToServer(s.id)}
        studioChannelId={studioChannelId}
        studioBlobUrls={studioBlobUrls}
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
          onNavigateStudio={canAccessCreatorStudio ? () => navigate("studio") : undefined}
          servers={sidebarLibraryServers}
          studioChannelId={studioChannelId}
          studioBlobUrls={studioBlobUrls}
          selectedServerId={view === "detail" ? routeServerId ?? null : null}
          onSelectServer={(s) => navigateToServer(s.id)}
          isLaunching={
            operatingServerId !== null || uninstallingServerId !== null || isDeepLinkPending
          }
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
          onOpenSettingsModal={
            !isWeb
              ? () => {
                  setIsDropdownOpen(false);
                  setIsSettingsModalOpen(true);
                }
              : undefined
          }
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
      modals={
        <>
          {!isWeb && isLoginModalOpen && (
            <LoginModal
              isOpen={isLoginModalOpen}
              onClose={() => {
                handleCancelLoopback();
                setIsLoginModalOpen(false);
              }}
              onLoginSuccess={handleLoginSuccess}
              activeAccountId={activeAccount?.id ?? null}
              onStaleAuthResolution={handleStaleAuthResolution}
              loopbackState={loopbackModalState}
            />
          )}
          {!isWeb && isSettingsModalOpen && (
            <SettingsModal
              isOpen={isSettingsModalOpen}
              onClose={() => setIsSettingsModalOpen(false)}
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onResetSettings={handleResetSettings}
              isAnyInstanceRunning={
                isAnyInstanceRunning ||
                operatingServerId !== null ||
                uninstallingServerId !== null
              }
              runningInstanceId={runningInstanceId ?? operatingServerId ?? uninstallingServerId}
            />
          )}
          {isWeb && (
            <ConfirmModal
              isOpen={isWebLoginInfoOpen}
              variant="info"
              hideCancel
              title={AUTH_COPY.webLoginNotice.title}
              confirmLabel={COMMON_COPY.actions.confirm}
              onClose={() => setIsWebLoginInfoOpen(false)}
              onConfirm={() => setIsWebLoginInfoOpen(false)}
            >
              <p className="text-szz-subtext-1">{AUTH_COPY.webLoginNotice.body}</p>
            </ConfirmModal>
          )}
          {!isWeb && (
            <ConfirmModal
              isOpen={Boolean(pendingUninstallTarget)}
              variant="danger"
              title={LAUNCHER_COPY.uninstallConfirmTitle}
              confirmLabel={COMMON_COPY.actions.delete}
              loading={uninstallingServerId !== null}
              dismissible={uninstallingServerId === null}
              onClose={() => {
                if (uninstallingServerId === null) {
                  setPendingUninstallTarget(null);
                }
              }}
              onConfirm={handleConfirmUninstall}
            >
              {pendingUninstallTarget && (
                <p>{LAUNCHER_COPY.uninstallConfirmBody(pendingUninstallTarget.name)}</p>
              )}
            </ConfirmModal>
          )}
          <LauncherInstallModal
            isOpen={isInstallModalOpen && Boolean(retryTargetServer)}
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
