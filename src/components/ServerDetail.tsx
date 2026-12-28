import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  Loader2,
  MoreHorizontal,
  Play,
  Radio,
  RefreshCw,
  Share2,
  Trash2,
} from "lucide-react";
import { formatLauncherError } from "../copy/errors";
import {
  LAUNCHER_COPY,
  getPipelineTitleByStatus,
  getPrimaryActionLabel,
} from "../copy/launcher";
import { viewToPathname } from "../hooks/useAppRouter";
import { useClipboard } from "../hooks/useClipboard";
import { useLinearScroll } from "../hooks/useLinearScroll";
import { extractUrlDisplayHost, sanitizeExternalHttpsUrl } from "../lib/urlPolicy";
import { isTauri, usePlatform } from "../platform";
import {
  InstanceLifecycleStatus,
  ProgressPayload,
  ServerCatalogItem,
  isInstanceInstalled,
  isInstanceRunning,
  isInstanceUpdateAvailable,
  isInstanceUpdating,
  isManifestVerified,
  isModEntryVerified,
} from "../types/launcher";
import { ServerStatusPayload } from "../types/settings";
import { LaunchProgressBar } from "./LaunchProgressBar";
import { PureMarkdown } from "./PureMarkdown";
import { ServerMedia } from "./ServerMedia";
import { Alert, Button, ConfirmModal } from "./ui";

export interface ServerDetailProps {
  server: ServerCatalogItem;
  status: InstanceLifecycleStatus;
  progress: ProgressPayload | null;
  isOperating: boolean;
  isAnyOperationInFlight?: boolean;
  onBack?: () => void;
  onInstall: () => void;
  onLaunch: () => void;
  onUninstall: () => void;
  onUpdate?: () => void;
  onPlay?: () => void;
  serverStatus?: ServerStatusPayload | null;
  isPinging?: boolean;
  isUpgradeRequired?: boolean;
  onUpgradeBlocked?: () => void;
  allowedBlobUrls?: ReadonlySet<string>;
  isStudioPreview?: boolean;
}

export type WhitelistPrimaryCta =
  | { mode: "none" }
  | { mode: "apply"; safeUrl: string }
  | { mode: "unavailable" };

export const resolveWhitelistPrimaryCta = (
  server: Pick<ServerCatalogItem, "whitelistEnabled" | "whitelistApplyUrl">
): WhitelistPrimaryCta => {
  if (!server.whitelistEnabled) {
    return { mode: "none" };
  }
  const safeUrl = sanitizeExternalHttpsUrl(server.whitelistApplyUrl);
  if (safeUrl) {
    return { mode: "apply", safeUrl };
  }
  return { mode: "unavailable" };
};

export const isServerOffline = (
  serverStatus: ServerStatusPayload | null | undefined,
  isPinging: boolean
): boolean => Boolean(serverStatus && !isPinging && serverStatus.status === "offline");

export const formatPlayerCount = (
  playersOnline?: number | null,
  playersMax?: number | null
): string | null => {
  if (playersOnline === null || playersOnline === undefined) {
    return null;
  }
  if (playersMax !== null && playersMax !== undefined) {
    return LAUNCHER_COPY.detail.liveStatus.playerCountWithMax(playersOnline, playersMax);
  }
  return LAUNCHER_COPY.detail.liveStatus.playerCountOnly(playersOnline);
};

export const shouldOpenOfflineModal = (params: {
  canManageLocal: boolean;
  isOffline: boolean;
}): boolean => params.canManageLocal && params.isOffline;

export const resolveActionGate = (params: {
  isUpgradeRequired: boolean;
  isVerified: boolean;
  customModCount: number;
}): "upgrade-blocked" | "unverified-warning" | "proceed" => {
  if (params.isUpgradeRequired) {
    return "upgrade-blocked";
  }
  if (!params.isVerified && params.customModCount > 0) {
    return "unverified-warning";
  }
  return "proceed";
};

export const resolveMoreMenuItems = (params: {
  canManageLocal: boolean;
  isInstalled: boolean;
  isStudioPreview?: boolean;
}): Array<"share" | "uninstall"> => {
  if (params.isStudioPreview) {
    return [];
  }
  if (params.canManageLocal && params.isInstalled) {
    return ["share", "uninstall"];
  }
  return ["share"];
};

export const isUninstallActionDisabled = (params: {
  isAnyOperationInFlight: boolean;
  isRunning: boolean;
}): boolean => params.isAnyOperationInFlight || params.isRunning;

export const ServerDetail: React.FC<ServerDetailProps> = ({
  server,
  status,
  progress,
  isOperating,
  isAnyOperationInFlight = false,
  onBack,
  onInstall,
  onLaunch,
  onUninstall,
  onUpdate,
  onPlay,
  serverStatus,
  isPinging = false,
  isUpgradeRequired = false,
  onUpgradeBlocked,
  allowedBlobUrls,
  isStudioPreview = false,
}) => {
  const adapter = usePlatform();
  const canManageLocal = adapter.capabilities.canManageLocalInstances;

  const [showUnverifiedModal, setShowUnverifiedModal] = useState(false);
  const [unverifiedAction, setUnverifiedAction] = useState<"install" | "update">("install");
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);
  const [externalLinkError, setExternalLinkError] = useState<string | null>(null);
  const [isOpeningExternalUrl, setIsOpeningExternalUrl] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [previewPlayNotice, setPreviewPlayNotice] = useState(false);

  const { copied: copiedShareLink, copy: copyShareLink } = useClipboard();
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const shareCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareAttemptSeqRef = useRef(0);
  const externalUrlSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef);

  const manifest = server.manifest;
  const mods = manifest?.mods ?? [];
  const isVerified = useMemo(() => isManifestVerified(manifest), [manifest]);
  const customMods = useMemo(
    () => mods.filter((m) => !isModEntryVerified(m)),
    [mods]
  );

  const isInstalled = isInstanceInstalled(status);
  const isRunning = isInstanceRunning(status);
  const isUpdateAvailable = isInstanceUpdateAvailable(status);
  const isUpdating = isInstanceUpdating(status);
  const isOffline = isServerOffline(serverStatus, isPinging);
  const otherServerBusy = isAnyOperationInFlight && !isOperating;
  const progressBarVisible = canManageLocal && (isOperating || Boolean(progress));
  const progressBarOwnsSpinner = canManageLocal && isOperating;

  const externalLinkButtons = useMemo(() => {
    if (server.externalLinks !== undefined && server.externalLinks !== null) {
      return server.externalLinks.flatMap((item) => {
        const safeUrl = sanitizeExternalHttpsUrl(item.url);
        if (!safeUrl) return [];
        return [
          {
            label: item.label.trim() || extractUrlDisplayHost(safeUrl) || safeUrl,
            url: safeUrl,
          },
        ];
      });
    }
    const items: Array<{ label: string; url: string }> = [];
    const safeDiscordUrl = sanitizeExternalHttpsUrl(server.discordUrl);
    const safeWebsiteUrl = sanitizeExternalHttpsUrl(server.websiteUrl);
    if (safeDiscordUrl) {
      items.push({ label: LAUNCHER_COPY.detail.externalLinks.discord, url: safeDiscordUrl });
    }
    if (safeWebsiteUrl) {
      items.push({ label: LAUNCHER_COPY.detail.externalLinks.website, url: safeWebsiteUrl });
    }
    return items;
  }, [server.externalLinks, server.discordUrl, server.websiteUrl]);
  const whitelistCta = useMemo(
    () => resolveWhitelistPrimaryCta(server),
    [server.whitelistEnabled, server.whitelistApplyUrl]
  );

  const clearShareCloseTimer = () => {
    if (shareCloseTimerRef.current) {
      clearTimeout(shareCloseTimerRef.current);
      shareCloseTimerRef.current = null;
    }
  };

  const closeMoreMenu = () => {
    shareAttemptSeqRef.current += 1;
    clearShareCloseTimer();
    setIsMoreMenuOpen(false);
  };

  useEffect(() => {
    shareAttemptSeqRef.current += 1;
    externalUrlSeqRef.current += 1;
    clearShareCloseTimer();
    setIsMoreMenuOpen(false);
    setPendingExternalUrl(null);
    setExternalLinkError(null);
    setIsOpeningExternalUrl(false);
    setShowUnverifiedModal(false);
    setShowOfflineModal(false);
    setPreviewPlayNotice(false);
  }, [server.id, isStudioPreview]);

  useEffect(() => {
    setShowOfflineModal(false);
  }, [server.id, isOffline, isOperating, isUpdateAvailable, isUpdating]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      shareAttemptSeqRef.current += 1;
      externalUrlSeqRef.current += 1;
      clearShareCloseTimer();
    };
  }, []);

  useEffect(() => {
    if (!isMoreMenuOpen || typeof document === "undefined") {
      return;
    }
    const handleMouseDown = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        closeMoreMenu();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMoreMenu();
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMoreMenuOpen]);

  const handleCopyShareLink = async () => {
    const isLocal =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1");

    const baseOrigin =
      isTauri() || isLocal || typeof window === "undefined"
        ? "https://szz.nz"
        : window.location.origin;

    const attemptSeq = ++shareAttemptSeqRef.current;
    const path = viewToPathname("detail", server.id);
    await copyShareLink(`${baseOrigin}${path}`);

    if (attemptSeq !== shareAttemptSeqRef.current) {
      return;
    }

    clearShareCloseTimer();
    shareCloseTimerRef.current = setTimeout(() => {
      if (attemptSeq === shareAttemptSeqRef.current) {
        setIsMoreMenuOpen(false);
      }
    }, 900);
  };

  const handleDesktopLaunchClick = () => {
    if (shouldOpenOfflineModal({ canManageLocal, isOffline })) {
      setShowOfflineModal(true);
      return;
    }
    onLaunch();
  };

  const runGatedAction = (action: "install" | "update", onProceed?: () => void) => {
    const gate = resolveActionGate({
      isUpgradeRequired,
      isVerified,
      customModCount: customMods.length,
    });
    if (gate === "upgrade-blocked") {
      onUpgradeBlocked?.();
      return;
    }
    if (gate === "unverified-warning") {
      setUnverifiedAction(action);
      setShowUnverifiedModal(true);
    } else {
      onProceed?.();
    }
  };

  const openExternalWarning = (url: string) => {
    externalUrlSeqRef.current += 1;
    setIsOpeningExternalUrl(false);
    setExternalLinkError(null);
    setPendingExternalUrl(url);
  };

  const handleConfirmExternalUrl = async () => {
    if (!pendingExternalUrl || isOpeningExternalUrl) return;
    const urlToOpen = pendingExternalUrl;
    const seq = ++externalUrlSeqRef.current;
    setIsOpeningExternalUrl(true);
    setExternalLinkError(null);
    try {
      await adapter.openExternalUrl(urlToOpen);
      if (!isMountedRef.current || seq !== externalUrlSeqRef.current) return;
      setPendingExternalUrl(null);
    } catch (err) {
      if (!isMountedRef.current || seq !== externalUrlSeqRef.current) return;
      setExternalLinkError(formatLauncherError("externalUrl", err));
    } finally {
      if (isMountedRef.current && seq === externalUrlSeqRef.current) {
        setIsOpeningExternalUrl(false);
      }
    }
  };

  const renderLiveStatusLabel = () => {
    if (isPinging) {
      return (
        <span className="inline-flex items-center gap-2 text-xs text-szz-subtext-1">
          {!progressBarOwnsSpinner ? (
            <Loader2 className="w-3.5 h-3.5 text-szz-amber animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <span className="w-3 h-3 rounded-full bg-szz-amber shrink-0" aria-hidden="true" />
          )}
          <span>{LAUNCHER_COPY.detail.liveStatus.pinging}</span>
        </span>
      );
    }
    if (serverStatus?.status === "online") {
      const playerCountText = formatPlayerCount(
        serverStatus.playersOnline,
        serverStatus.playersMax
      );
      return (
        <span className="inline-flex items-center gap-2 text-xs font-bold text-szz-matcha">
          <span className="w-3 h-3 rounded-full bg-szz-matcha shrink-0" aria-hidden="true" />
          <span>{LAUNCHER_COPY.detail.liveStatus.online}</span>
          {playerCountText !== null && (
            <span className="text-szz-text font-mono font-bold">
              {playerCountText}
            </span>
          )}
        </span>
      );
    }
    if (serverStatus?.status === "offline") {
      return (
        <span className="inline-flex items-center gap-2 text-xs font-bold text-szz-berry">
          <span className="w-3 h-3 rounded-full bg-szz-berry shrink-0" aria-hidden="true" />
          <span>{LAUNCHER_COPY.detail.liveStatus.offline}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-2 text-xs text-szz-subtext-1">
        <span className="w-3 h-3 rounded-full bg-szz-overlay-1 shrink-0" aria-hidden="true" />
        <span>{LAUNCHER_COPY.detail.liveStatus.unknown}</span>
      </span>
    );
  };

  const renderPrimaryCta = () => {
    if (whitelistCta.mode === "apply") {
      return (
        <Button
          variant="primary"
          size="md"
          onClick={() => openExternalWarning(whitelistCta.safeUrl)}
          className="px-6"
        >
          <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{LAUNCHER_COPY.detail.whitelistApplyCta}</span>
        </Button>
      );
    }

    if (whitelistCta.mode === "unavailable") {
      return (
        <Button variant="secondary" size="md" disabled className="px-6">
          <span>{LAUNCHER_COPY.detail.whitelistUnavailableCta}</span>
        </Button>
      );
    }

    const label = getPrimaryActionLabel({ canManageLocal, status, isOperating });

    if (!canManageLocal) {
      return (
        <Button
          variant="primary"
          size="md"
          loading={isOperating}
          onClick={() => {
            if (isStudioPreview) {
              setPreviewPlayNotice(true);
              return;
            }
            if (onPlay) {
              onPlay();
            } else {
              adapter.play(server.id);
            }
          }}
          className="px-6"
        >
          {!isOperating && <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />}
          <span>{label}</span>
        </Button>
      );
    }

    if (!isInstalled) {
      return (
        <Button
          variant="secondary"
          size="md"
          disabled={isOperating || otherServerBusy}
          onClick={() => runGatedAction("install", onInstall)}
          className="px-6"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </Button>
      );
    }

    if (isUpdateAvailable || isUpdating) {
      const updatingBusy = isOperating || isUpdating;
      const showBtnSpinner = updatingBusy && !progressBarOwnsSpinner;
      return (
        <Button
          variant="warning"
          size="md"
          loading={showBtnSpinner}
          disabled={updatingBusy || otherServerBusy}
          onClick={() => runGatedAction("update", onUpdate)}
          className="px-6"
        >
          {!showBtnSpinner && <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{label}</span>
        </Button>
      );
    }

    return (
      <Button
        variant="primary"
        size="md"
        disabled={isOperating || isRunning || otherServerBusy}
        onClick={handleDesktopLaunchClick}
        className="px-6"
      >
        {isRunning ? (
          <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
      </Button>
    );
  };

  const menuItems = resolveMoreMenuItems({
    canManageLocal,
    isInstalled,
    isStudioPreview,
  });
  const pendingExternalHost = pendingExternalUrl
    ? extractUrlDisplayHost(pendingExternalUrl)
    : null;
  const backLabel = isStudioPreview
    ? LAUNCHER_COPY.detail.previewBackToEditor
    : LAUNCHER_COPY.detail.backAriaLabel;
  const backTitle = isStudioPreview
    ? LAUNCHER_COPY.detail.previewBackToEditor
    : LAUNCHER_COPY.detail.backTitle;

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base select-none text-szz-text"
    >
      <div className="w-full max-w-[928px] mx-auto px-4 sm:px-6 lg:px-16 py-6 sm:py-8">
        <div className="relative max-w-[800px] w-full mx-auto flex flex-col gap-6">
          {onBack && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              aria-label={backLabel}
              title={backTitle}
              className="lg:absolute lg:-left-12 lg:top-0 text-szz-subtext-1 hover:text-szz-text"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </Button>
          )}

          {isStudioPreview && (
            <Alert variant="info">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{LAUNCHER_COPY.detail.previewBanner}</span>
                {onBack && (
                  <Button variant="secondary" size="sm" onClick={onBack}>
                    {LAUNCHER_COPY.detail.previewBackToEditor}
                  </Button>
                )}
              </div>
            </Alert>
          )}

          <ServerMedia
            variant="banner"
            src={server.bannerUrl}
            name={server.name}
            allowedBlobUrls={allowedBlobUrls}
          />

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-3">
              <h1 className="text-[32px] leading-tight font-bold text-szz-text font-pixel break-words select-text cursor-text">
                {server.name}
              </h1>

              <div className="flex flex-wrap items-center gap-4">
                {renderPrimaryCta()}
                {renderLiveStatusLabel()}
              </div>

              {server.tagline && (
                <p className="text-base leading-relaxed text-szz-subtext-1 select-text cursor-text">
                  {server.tagline}
                </p>
              )}

              {isStudioPreview && previewPlayNotice && (
                <Alert variant="info">{LAUNCHER_COPY.detail.previewPlayDisabledNotice}</Alert>
              )}

              {whitelistCta.mode === "unavailable" && (
                <Alert variant="warning">{LAUNCHER_COPY.detail.whitelistUnavailableNotice}</Alert>
              )}

              {whitelistCta.mode === "none" && isOffline && !isRunning && (
                <Alert variant="warning">{LAUNCHER_COPY.detail.offlineInlineNotice}</Alert>
              )}
            </div>

            {(menuItems.length > 0 || externalLinkButtons.length > 0) && (
              <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
                {menuItems.length > 0 && (
                  <div className="relative" ref={moreMenuRef}>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={LAUNCHER_COPY.detail.moreAriaLabel}
                      aria-expanded={isMoreMenuOpen}
                      onClick={() => {
                        if (isMoreMenuOpen) {
                          closeMoreMenu();
                        } else {
                          setIsMoreMenuOpen(true);
                        }
                      }}
                    >
                      <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
                    </Button>

                    {isMoreMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-48 rounded-xl bg-szz-base border border-szz-border shadow-md py-1.5 z-30"
                      >
                        {menuItems.includes("share") && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleCopyShareLink}
                            className="w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-szz-surface-1 text-szz-text cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-inset"
                          >
                            {copiedShareLink ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-szz-matcha shrink-0" aria-hidden="true" />
                                <span className="text-szz-matcha font-bold">
                                  {LAUNCHER_COPY.detail.shareCopied}
                                </span>
                              </>
                            ) : (
                              <>
                                <Share2 className="w-3.5 h-3.5 text-szz-subtext-1 shrink-0" aria-hidden="true" />
                                <span>{LAUNCHER_COPY.detail.sharePage}</span>
                              </>
                            )}
                          </button>
                        )}

                        {menuItems.includes("uninstall") && (
                          <button
                            type="button"
                            role="menuitem"
                            disabled={isUninstallActionDisabled({
                              isAnyOperationInFlight,
                              isRunning,
                            })}
                            onClick={() => {
                              closeMoreMenu();
                              onUninstall();
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-szz-surface-1 text-szz-berry cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-inset"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{LAUNCHER_COPY.detail.uninstallInstance}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {externalLinkButtons.length > 0 && (
                  <div className="flex flex-col items-start sm:items-end gap-1.5">
                    {externalLinkButtons.map((link, index) => (
                      <button
                        key={`${link.url}-${index}`}
                        type="button"
                        onClick={() => openExternalWarning(link.url)}
                        className="inline-flex items-center gap-1 py-0.5 text-xs text-szz-subtext-1 hover:text-szz-matcha hover:underline underline-offset-4 cursor-pointer transition-colors duration-150 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
                      >
                        <span>{link.label}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-szz-subtext-0" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {progressBarVisible && (
            <LaunchProgressBar
              progress={progress}
              isActive={isOperating}
              isCompleted={status === "Installed" && !isOperating}
              title={getPipelineTitleByStatus(status)}
            />
          )}

          <div className="pt-2">
            <PureMarkdown
              content={server.descriptionMd || server.tagline || ""}
              allowedBlobUrls={allowedBlobUrls}
              onRequestOpenExternal={openExternalWarning}
            />
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={showUnverifiedModal}
        variant="warning"
        title={LAUNCHER_COPY.detail.unverifiedWarning.title}
        confirmLabel={LAUNCHER_COPY.detail.unverifiedWarning.confirmLabel(unverifiedAction)}
        onClose={() => setShowUnverifiedModal(false)}
        onConfirm={() => {
          setShowUnverifiedModal(false);
          if (unverifiedAction === "update") {
            onUpdate?.();
          } else {
            onInstall();
          }
        }}
      >
        <p className="text-szz-subtext-1">
          {LAUNCHER_COPY.detail.unverifiedWarning.description(customMods.length)}
        </p>

        <div className="rounded-xl bg-szz-surface-1 p-3 max-h-40 overflow-y-auto space-y-1.5">
          {customMods.map((mod, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between text-xs font-mono text-szz-text"
            >
              <span className="truncate font-bold">{mod.name}</span>
              <span className="text-xs text-szz-amber shrink-0 ml-2">
                {LAUNCHER_COPY.detail.unverifiedWarning.sourceLabel(mod.source)}
              </span>
            </div>
          ))}
        </div>
      </ConfirmModal>

      <ConfirmModal
        isOpen={showOfflineModal}
        variant="warning"
        title={LAUNCHER_COPY.detail.offlineWarning.title}
        confirmLabel={LAUNCHER_COPY.detail.offlineWarning.confirmLabel}
        onClose={() => setShowOfflineModal(false)}
        onConfirm={() => {
          setShowOfflineModal(false);
          onLaunch();
        }}
      >
        <p className="text-szz-text font-bold">
          {LAUNCHER_COPY.detail.offlineWarning.statusNotice(server.name)}
        </p>
        <p className="text-szz-subtext-1">
          {LAUNCHER_COPY.detail.offlineWarning.detailNotice}
        </p>
      </ConfirmModal>

      <ConfirmModal
        isOpen={Boolean(pendingExternalUrl)}
        variant="warning"
        title={LAUNCHER_COPY.detail.externalLinkWarning.title}
        confirmLabel={LAUNCHER_COPY.detail.externalLinkWarning.confirmLabel}
        loading={isOpeningExternalUrl}
        dismissible={!isOpeningExternalUrl}
        onClose={() => {
          if (isOpeningExternalUrl) return;
          externalUrlSeqRef.current += 1;
          setExternalLinkError(null);
          setPendingExternalUrl(null);
        }}
        onConfirm={handleConfirmExternalUrl}
      >
        {pendingExternalUrl && (
          <div className="rounded-xl bg-szz-surface-1 p-3 space-y-1">
            {pendingExternalHost && (
              <div className="text-xs font-bold text-szz-text">
                {LAUNCHER_COPY.detail.externalLinkWarning.hostLabel}:{" "}
                <span className="text-szz-amber">{pendingExternalHost}</span>
              </div>
            )}
            <div className="font-mono text-xs text-szz-subtext-1 break-all select-text">
              {pendingExternalUrl}
            </div>
          </div>
        )}
        <p className="text-szz-subtext-1">
          {LAUNCHER_COPY.detail.externalLinkWarning.description}
        </p>
        {externalLinkError && <Alert variant="danger">{externalLinkError}</Alert>}
      </ConfirmModal>
    </div>
  );
};
