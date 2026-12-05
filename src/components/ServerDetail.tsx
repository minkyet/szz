import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  ServerCatalogItem,
  ProgressPayload,
  InstanceLifecycleStatus,
  isInstanceInstalled,
  isInstanceRunning,
  isInstanceUpdateAvailable,
  isInstanceUpdating,
  isModEntryVerified,
  isManifestVerified,
} from "../types/launcher";
import { ServerStatusPayload } from "../types/settings";
import { LaunchProgressBar } from "./LaunchProgressBar";
import { ServerMedia } from "./ServerMedia";
import { PureMarkdown } from "./PureMarkdown";
import { WarningModal } from "./WarningModal";
import { useClipboard } from "../hooks/useClipboard";
import { useLinearScroll } from "../hooks/useLinearScroll";
import { usePlatform, isTauri } from "../platform";
import { viewToPathname } from "../hooks/useAppRouter";
import { sanitizeExternalHttpsUrl } from "../lib/urlPolicy";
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
  dryRun?: boolean;
  serverStatus?: ServerStatusPayload | null;
  isPinging?: boolean;
  onRefreshPing?: () => void;
  isUpgradeRequired?: boolean;
  onUpgradeBlocked?: () => void;
}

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
    return `${playersOnline}/${playersMax}`;
  }
  return `${playersOnline}명`;
};

export const shouldOpenOfflineModal = (params: {
  canManageLocal: boolean;
  dryRun: boolean;
  isOffline: boolean;
}): boolean => params.canManageLocal && !params.dryRun && params.isOffline;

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
}): Array<"share" | "uninstall"> => {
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
  dryRun = false,
  serverStatus,
  isPinging = false,
  onRefreshPing,
  isUpgradeRequired = false,
  onUpgradeBlocked,
}) => {
  const adapter = usePlatform();
  const canManageLocal = adapter.capabilities.canManageLocalInstances;

  const [showUnverifiedModal, setShowUnverifiedModal] = useState(false);
  const [unverifiedAction, setUnverifiedAction] = useState<"install" | "update">("install");
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);
  const [externalLinkError, setExternalLinkError] = useState<string | null>(null);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const { copied: copiedShareLink, copy: copyShareLink } = useClipboard();
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const shareCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareAttemptSeqRef = useRef(0);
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

  const safeDiscordUrl = useMemo(
    () => sanitizeExternalHttpsUrl(server.discordUrl),
    [server.discordUrl]
  );
  const safeWebsiteUrl = useMemo(
    () => sanitizeExternalHttpsUrl(server.websiteUrl),
    [server.websiteUrl]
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

  // Reset transient overlays and timers whenever switching servers
  useEffect(() => {
    shareAttemptSeqRef.current += 1;
    clearShareCloseTimer();
    setIsMoreMenuOpen(false);
    setPendingExternalUrl(null);
    setExternalLinkError(null);
    setShowUnverifiedModal(false);
    setShowOfflineModal(false);
  }, [server.id]);

  useEffect(() => {
    setShowOfflineModal(false);
  }, [server.id, dryRun, isOffline, isOperating, isUpdateAvailable, isUpdating]);

  useEffect(() => {
    return () => {
      shareAttemptSeqRef.current += 1;
      clearShareCloseTimer();
    };
  }, []);

  // Dismiss overflow dropdown on outside click or Escape key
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
    if (shouldOpenOfflineModal({ canManageLocal, dryRun, isOffline })) {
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
    setExternalLinkError(null);
    setPendingExternalUrl(url);
  };

  const handleConfirmExternalUrl = async () => {
    if (!pendingExternalUrl) return;
    const urlToOpen = pendingExternalUrl;
    setExternalLinkError(null);
    try {
      await adapter.openExternalUrl(urlToOpen);
      setPendingExternalUrl(null);
    } catch (err) {
      setExternalLinkError(
        `외부 링크를 열지 못했습니다: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const renderLiveStatusPill = () => {
    if (isPinging) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-szz-subtext-0">
          <Loader2 className="w-3.5 h-3.5 text-szz-amber animate-spin" />
          <span>상태 확인 중...</span>
        </span>
      );
    }
    if (serverStatus?.status === "online") {
      const playerCountText = formatPlayerCount(
        serverStatus.playersOnline,
        serverStatus.playersMax
      );
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-szz-matcha">
          <span className="w-2 h-2 rounded-full bg-szz-matcha animate-pulse" />
          <span>온라인</span>
          {playerCountText !== null && (
            <span className="text-szz-text font-mono font-semibold ml-0.5">
              {playerCountText}
            </span>
          )}
        </span>
      );
    }
    if (serverStatus?.status === "offline") {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-szz-berry">
          <span className="w-2 h-2 rounded-full bg-szz-berry" />
          <span>오프라인</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-szz-subtext-0">
        <span className="w-2 h-2 rounded-full bg-szz-overlay-0" />
        <span>상태 미확인</span>
      </span>
    );
  };

  const renderPrimaryCta = () => {
    if (!canManageLocal) {
      return (
        <button
          type="button"
          onClick={() => (onPlay ? onPlay() : adapter.play(server.id))}
          disabled={isOperating}
          className="h-11 px-6 rounded-lg bg-szz-matcha hover:opacity-90 active:scale-[0.98] text-szz-action-play-text font-pixel font-bold text-sm tracking-wide flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          {isOperating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
          <span>{isOperating ? "szz 런처 연결 확인 중..." : "플레이"}</span>
        </button>
      );
    }

    if (!isInstalled) {
      return (
        <button
          type="button"
          onClick={() => runGatedAction("install", onInstall)}
          disabled={isOperating || otherServerBusy}
          className="h-11 px-6 rounded-lg bg-szz-surface-2 hover:bg-szz-surface-1 border border-szz-matcha text-szz-matcha active:scale-[0.98] font-pixel font-bold text-sm tracking-wide flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isOperating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>{isOperating ? "설치 진행 중..." : "설치"}</span>
        </button>
      );
    }

    if (isUpdateAvailable || isUpdating) {
      return (
        <button
          type="button"
          onClick={() => runGatedAction("update", onUpdate)}
          disabled={isOperating || isUpdating || otherServerBusy}
          className="h-11 px-6 rounded-lg bg-szz-amber hover:opacity-90 active:scale-[0.98] text-szz-crust font-pixel font-bold text-sm tracking-wide flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isOperating || isUpdating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          <span>
            {isOperating || isUpdating ? "업데이트 진행 중..." : "업데이트"}
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleDesktopLaunchClick}
        disabled={isOperating || isRunning || otherServerBusy}
        className="h-11 px-6 rounded-lg bg-szz-matcha hover:opacity-90 active:scale-[0.98] text-szz-action-play-text font-pixel font-bold text-sm tracking-wide flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isRunning ? (
          <Radio className="w-4 h-4 animate-pulse" />
        ) : isOperating ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Play className="w-4 h-4 fill-current" />
        )}
        <span>
          {isRunning
            ? "실행 중"
            : isOperating
            ? "실행 준비 중..."
            : dryRun
            ? "드라이런 검증"
            : "접속하기"}
        </span>
      </button>
    );
  };

  const menuItems = resolveMoreMenuItems({ canManageLocal, isInstalled });

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base select-none text-szz-text"
    >
      <div className="w-full max-w-[928px] mx-auto px-4 sm:px-6 lg:px-16 py-6 sm:py-8">
        <div className="relative max-w-[800px] w-full mx-auto flex flex-col gap-6">
          {/* Rounded-square Back button: collapses above banner <lg, sits outer-left on lg+ */}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="뒤로가기"
              title="홈으로 돌아가기"
              className="lg:absolute lg:-left-14 lg:top-0 w-10 h-10 rounded-lg bg-szz-surface-0 hover:bg-szz-surface-1 border border-szz-border flex items-center justify-center text-szz-subtext-1 hover:text-szz-text transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          {/* Single 2.5:1 Banner */}
          <ServerMedia
            variant="banner"
            src={server.bannerUrl}
            name={server.name}
          />

          {/* Dividerless Header: Left (Title · CTA · Live Count · Tagline) / Right (... · External Links) */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-szz-text font-pixel tracking-wide break-words">
                {server.name}
              </h1>

              <div className="flex flex-wrap items-center gap-3">
                {renderPrimaryCta()}

                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-szz-surface-0 border border-szz-border">
                  {renderLiveStatusPill()}
                  {onRefreshPing && (
                    <button
                      type="button"
                      onClick={onRefreshPing}
                      disabled={isPinging}
                      aria-label="서버 상태 새로고침"
                      title="서버 상태 새로고침"
                      className="p-0.5 rounded hover:bg-szz-surface-1 text-szz-subtext-0 hover:text-szz-text transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isPinging ? "animate-spin" : ""}`}
                      />
                    </button>
                  )}
                </div>
              </div>

              {server.tagline && (
                <p className="text-sm text-szz-subtext-1 leading-relaxed">
                  {server.tagline}
                </p>
              )}

              {isOffline && !isRunning && (
                <p className="text-xs text-szz-berry bg-szz-surface-0 border border-szz-berry rounded-lg px-3 py-2">
                  현재 서버가 오프라인이거나 핑에 응답하지 않을 수 있습니다. 실행 시 확인 후 접속을 시도합니다.
                </p>
              )}
            </div>

            {/* Right Auxiliary Controls */}
            <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
              <div className="relative" ref={moreMenuRef}>
                <button
                  type="button"
                  aria-label="더보기"
                  aria-expanded={isMoreMenuOpen}
                  onClick={() => {
                    if (isMoreMenuOpen) {
                      closeMoreMenu();
                    } else {
                      setIsMoreMenuOpen(true);
                    }
                  }}
                  className="w-10 h-10 rounded-lg bg-szz-surface-0 hover:bg-szz-surface-1 border border-szz-border flex items-center justify-center text-szz-subtext-1 hover:text-szz-text transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>

                {isMoreMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 rounded-xl bg-szz-base border border-szz-border shadow-xl py-1.5 z-30"
                  >
                    {menuItems.includes("share") && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleCopyShareLink}
                        className="w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-szz-surface-1 text-szz-text cursor-pointer"
                      >
                        {copiedShareLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-szz-matcha shrink-0" />
                            <span className="text-szz-matcha font-bold">링크 복사됨!</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5 text-szz-subtext-0 shrink-0" />
                            <span>페이지 공유</span>
                          </>
                        )}
                      </button>
                    )}

                    {menuItems.includes("uninstall") && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isUninstallActionDisabled({ isAnyOperationInFlight, isRunning })}
                        onClick={() => {
                          closeMoreMenu();
                          onUninstall();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-szz-surface-1 text-szz-berry cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>인스턴스 삭제</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {(safeDiscordUrl || safeWebsiteUrl) && (
                <div className="flex flex-wrap items-center gap-2">
                  {safeDiscordUrl && (
                    <button
                      type="button"
                      onClick={() => openExternalWarning(safeDiscordUrl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-szz-surface-0 hover:bg-szz-surface-1 border border-szz-border text-xs font-bold text-szz-text cursor-pointer transition-colors"
                    >
                      <span>디스코드</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-szz-subtext-0" />
                    </button>
                  )}
                  {safeWebsiteUrl && (
                    <button
                      type="button"
                      onClick={() => openExternalWarning(safeWebsiteUrl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-szz-surface-0 hover:bg-szz-surface-1 border border-szz-border text-xs font-bold text-szz-text cursor-pointer transition-colors"
                    >
                      <span>웹사이트</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-szz-subtext-0" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Desktop Real-time Launch / Install Progress Bar */}
          {canManageLocal && (isOperating || progress) && (
            <div>
              <LaunchProgressBar
                progress={progress}
                isActive={isOperating}
                isCompleted={status === "Installed" && !isOperating}
                title={
                  status === "Installing"
                    ? "사전 동기화 파이프라인"
                    : status === "Updating"
                    ? "증분 업데이트 파이프라인"
                    : "클라이언트 실행 파이프라인"
                }
              />
            </div>
          )}

          {/* Freeform Pure Markdown Server Introduction */}
          <div className="pt-2">
            <PureMarkdown
              content={server.descriptionMd || server.tagline || ""}
              onRequestOpenExternal={openExternalWarning}
            />
          </div>
        </div>
      </div>

      {/* Unverified Custom Mod Security Warning Modal */}
      {showUnverifiedModal && (
        <WarningModal
          title="미검증 외부 모드 보안 경고"
          confirmLabel={`신뢰하고 ${unverifiedAction === "update" ? "업데이트" : "설치"} 진행`}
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
          <div className="space-y-4">
            <p className="text-szz-subtext-0">
              이 서버 매니페스트에는 공식 레지스트리(Modrinth / CurseForge)에서 검증되지 않은{" "}
              <strong className="text-szz-amber">
                외부 커스텀 모드({customMods.length}개)
              </strong>
              가 포함되어 있습니다. 신뢰할 수 있는 서버 운영자가 배포한 경우에만 설치를 진행해 주세요.
            </p>

            <div className="rounded-xl bg-szz-surface-0 border border-szz-border p-3 max-h-40 overflow-y-auto space-y-1.5">
              {customMods.map((mod, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-[11px] font-mono text-szz-text"
                >
                  <span className="truncate font-bold">{mod.name}</span>
                  <span className="text-[10px] text-szz-amber shrink-0 ml-2">
                    source: {mod.source}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </WarningModal>
      )}

      {/* Offline Confirmation Modal (without exposing raw server IP) */}
      {showOfflineModal && (
        <WarningModal
          title="서버 오프라인 경고"
          confirmLabel="무시하고 실행"
          onClose={() => setShowOfflineModal(false)}
          onConfirm={() => {
            setShowOfflineModal(false);
            onLaunch();
          }}
        >
          <div className="space-y-3 text-szz-subtext-0">
            <p>
              <strong className="text-szz-text">{server.name}</strong> 서버가 현재{" "}
              <span className="text-szz-berry font-bold">오프라인</span> 상태로 조회되었습니다.
            </p>
            <p>
              방화벽 정책(enable-status=false), SRV 레코드 변경, 또는 일시적인 핑 응답 지연으로 오프라인으로 표시될 수 있습니다. 계속 게임을 실행해 접속을 시도하시겠습니까?
            </p>
          </div>
        </WarningModal>
      )}

      {/* External HTTPS Link Confirmation Modal */}
      {pendingExternalUrl && (
        <WarningModal
          title="외부 링크 이동 경고"
          confirmLabel="외부 브라우저로 열기"
          targetUrl={pendingExternalUrl}
          onClose={() => {
            setExternalLinkError(null);
            setPendingExternalUrl(null);
          }}
          onConfirm={handleConfirmExternalUrl}
        >
          <p className="text-szz-subtext-0">
            신뢰할 수 있는 공식 커뮤니티 또는 웹사이트인지 확인한 뒤 이동해 주세요.
          </p>
          {externalLinkError && (
            <p role="alert" className="mt-2 text-xs text-szz-berry font-bold">
              {externalLinkError}
            </p>
          )}
        </WarningModal>
      )}
    </div>
  );
};
