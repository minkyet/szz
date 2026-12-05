import React, { useEffect, useRef, useState } from "react";
import {
  ServerCatalogItem,
  InstanceLifecycleStatus,
  isInstanceUpdateAvailable,
} from "../types/launcher";
import { AccountProfile } from "../types/auth";
import { AccountHeader } from "./auth/AccountHeader";
import { AccountDropdown } from "./auth/AccountDropdown";
import { ServerMedia } from "./ServerMedia";
import { computeVisibleRecentCount, MAX_VISIBLE_RECENT } from "../lib/recentServers";
import { useLinearScroll } from "../hooks/useLinearScroll";
import type { AppView } from "../hooks/useAppRouter";
import { ThemeMode } from "../types/theme";
import { Download, Home, LogIn, Moon, RefreshCw, Settings, Sun } from "lucide-react";

export interface ServerSidebarProps {
  isWeb?: boolean;
  isAuthenticatedWeb?: boolean;
  currentView: AppView;
  onNavigateHome: () => void;
  onNavigateDownload?: () => void;
  servers: ServerCatalogItem[];
  selectedServerId: string | null;
  onSelectServer: (server: ServerCatalogItem) => void;
  isLaunching?: boolean;
  isOfflineMode?: boolean;
  maxVisibleCount?: number;
  statusMap: Record<string, InstanceLifecycleStatus>;
  activeAccount: AccountProfile | null;
  accounts: AccountProfile[];
  isDropdownOpen: boolean;
  onToggleDropdown: () => void;
  onSwitchAccount: (id: string) => void;
  onRemoveAccount: (id: string) => void;
  onCreateDevAccount: (username: string) => void;
  onOpenLoginModal: () => void;
  onCloseDropdown: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onOpenSettingsModal?: () => void;
  onRefreshCatalog?: () => void;
  isRefreshingCatalog?: boolean;
  isUpgradeRequired?: boolean;
}

export const ServerSidebar: React.FC<ServerSidebarProps> = ({
  isWeb = false,
  isAuthenticatedWeb = false,
  currentView,
  onNavigateHome,
  onNavigateDownload,
  servers,
  selectedServerId,
  onSelectServer,
  isLaunching = false,
  isOfflineMode,
  maxVisibleCount,
  statusMap,
  activeAccount,
  accounts,
  isDropdownOpen,
  onToggleDropdown,
  onSwitchAccount,
  onRemoveAccount,
  onCreateDevAccount,
  onOpenLoginModal,
  onCloseDropdown,
  theme = "latte",
  onToggleTheme,
  onOpenSettingsModal,
  onRefreshCatalog,
  isRefreshingCatalog = false,
  isUpgradeRequired = false,
}) => {
  const navRef = useRef<HTMLElement>(null);
  const [measuredCap, setMeasuredCap] = useState<number>(MAX_VISIBLE_RECENT);

  const isScrollableLibrary = !isWeb || isAuthenticatedWeb;
  useLinearScroll(navRef, { enabled: isScrollableLibrary, keyboard: false });

  useEffect(() => {
    if (isScrollableLibrary || maxVisibleCount !== undefined) {
      return;
    }
    const element = navRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    const updateCap = () => {
      setMeasuredCap(computeVisibleRecentCount(element.clientHeight));
    };
    updateCap();
    const observer = new ResizeObserver(updateCap);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isScrollableLibrary, maxVisibleCount]);

  const effectiveOfflineMode =
    !isUpgradeRequired && (isOfflineMode ?? servers.some((s) => s.isOfflineCache));

  const visibleServers = isScrollableLibrary
    ? servers
    : servers.slice(0, maxVisibleCount ?? measuredCap);

  return (
    <aside className="fixed left-0 top-0 bottom-0 z-40 w-[56px] sm:w-[72px] [@media(hover:hover)]:hover:w-[260px] bg-szz-crust border-r border-szz-border transition-[width] duration-300 ease-out group flex flex-col px-1.5 sm:px-2 py-3 select-none transform-gpu [backface-visibility:hidden] will-change-[width]">
      <div className="flex flex-col h-full justify-between">
        {/* Top: Home & Web-only Launcher Download */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateHome}
            className={`w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left relative cursor-pointer ${
              currentView === "home"
                ? "bg-szz-surface-0 text-szz-text font-bold"
                : "text-szz-subtext-1 hover:bg-szz-surface-1 hover:text-szz-text"
            }`}
            title="홈"
          >
            {currentView === "home" && (
              <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r shadow-sm" />
            )}
            <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-szz-surface-2">
              <Home className="w-5 h-5 text-szz-matcha" />
            </div>
            <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel">
              홈
            </span>
          </button>

          {isWeb && onNavigateDownload && (
            <button
              type="button"
              onClick={onNavigateDownload}
              className={`w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left relative cursor-pointer ${
                currentView === "download"
                  ? "bg-szz-surface-0 text-szz-text font-bold"
                  : "text-szz-subtext-1 hover:bg-szz-surface-1 hover:text-szz-text"
              }`}
              title="런처 다운로드"
            >
              {currentView === "download" && (
                <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r shadow-sm" />
              )}
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-szz-surface-2">
                <Download className="w-5 h-5 text-szz-matcha" />
              </div>
              <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel">
                런처 다운로드
              </span>
            </button>
          )}

          {effectiveOfflineMode && (
            <div
              className="mx-1 px-2 py-1 rounded-lg bg-szz-surface-0 border border-szz-amber text-szz-amber flex items-center gap-2"
              title="원격 카탈로그 연결 불가로 로컬 오프라인 캐시를 사용 중입니다."
            >
              <span className="w-2 h-2 rounded-full bg-szz-amber animate-pulse shrink-0" />
              <span className="text-[10px] font-pixel font-bold opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
                오프라인 캐시 모드
              </span>
            </div>
          )}
        </div>

        {/* Middle: Sidebar Library (1:1 Circular Icons) */}
        <nav
          ref={navRef}
          className={`flex-1 flex flex-col justify-center gap-2 overflow-x-hidden py-3 ${
            isScrollableLibrary ? "overflow-y-auto" : "overflow-hidden"
          }`}
          aria-label="서버 라이브러리"
        >
          {onRefreshCatalog && !isWeb && visibleServers.length > 0 && (
            <div className="px-2 flex items-center justify-between shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-szz-subtext-1 font-pixel opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
                라이브러리 ({servers.length})
              </span>
              <button
                type="button"
                onClick={onRefreshCatalog}
                disabled={isRefreshingCatalog || isLaunching}
                className="p-1 rounded hover:bg-szz-surface-1 text-szz-subtext-0 hover:text-szz-text transition-colors opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs cursor-pointer disabled:opacity-40"
                title="카탈로그 새로고침"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isRefreshingCatalog ? "animate-spin text-szz-amber" : ""
                  }`}
                />
              </button>
            </div>
          )}

          {visibleServers.map((server) => {
            const isSelected = currentView === "detail" && server.id === selectedServerId;
            const status = statusMap[server.id] ?? server.status ?? "NotInstalled";
            const isUpdateAvailable = !isWeb && isInstanceUpdateAvailable(status);

            return (
              <button
                key={server.id}
                type="button"
                onClick={() => onSelectServer(server)}
                className={`w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left relative cursor-pointer hover:bg-szz-surface-1 ${
                  isSelected
                    ? "text-szz-text bg-szz-surface-0 font-bold"
                    : "text-szz-subtext-1"
                }`}
                title={server.name}
              >
                {isSelected && (
                  <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r shadow-sm" />
                )}

                <div className="relative shrink-0">
                  <ServerMedia
                    variant="icon"
                    src={server.iconUrl}
                    name={server.name}
                  />
                  {isUpdateAvailable && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-szz-amber rounded-full ring-2 ring-szz-crust"
                      title="업데이트 가능"
                    />
                  )}
                </div>

                <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap text-szz-text font-pixel">
                  {server.name}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom: Platform-specific Footer Actions (Desktop: Account + Settings / Web: Theme + Login) */}
        <div className="border-t border-szz-border pt-2 flex flex-col gap-1.5 relative shrink-0">
          {isWeb ? (
            <>
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left hover:bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text cursor-pointer"
                  title={theme === "dark" ? "라떼 테마로 전환" : "다크 테마로 전환"}
                >
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-szz-surface-2">
                    {theme === "dark" ? (
                      <Sun className="w-5 h-5 text-szz-amber" />
                    ) : (
                      <Moon className="w-5 h-5 text-szz-matcha" />
                    )}
                  </div>
                  <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel text-szz-text">
                    테마 전환
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenLoginModal}
                className="w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left hover:bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text cursor-pointer"
                title="로그인"
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-szz-surface-2">
                  <LogIn className="w-5 h-5 text-szz-matcha" />
                </div>
                <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel text-szz-text">
                  로그인
                </span>
              </button>
            </>
          ) : (
            <>
              <AccountHeader
                activeAccount={activeAccount}
                isOpen={isDropdownOpen}
                onToggle={onToggleDropdown}
              />

              {isDropdownOpen && (
                <AccountDropdown
                  accounts={accounts}
                  onSwitchAccount={onSwitchAccount}
                  onRemoveAccount={onRemoveAccount}
                  onCreateDevAccount={onCreateDevAccount}
                  onOpenLoginModal={onOpenLoginModal}
                  onClose={onCloseDropdown}
                />
              )}

              {onOpenSettingsModal && (
                <button
                  type="button"
                  onClick={onOpenSettingsModal}
                  className="w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl border border-transparent transition-colors text-left hover:bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text cursor-pointer"
                  title="환경설정"
                >
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-szz-surface-2">
                    <Settings className="w-5 h-5 text-szz-matcha" />
                  </div>
                  <div className="flex flex-col min-w-0 opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
                    <span className="text-xs font-bold truncate block text-szz-text font-pixel">
                      환경설정
                    </span>
                    <span className="text-[10px] text-szz-subtext-0">
                      Java · 테마 · 저장공간
                    </span>
                  </div>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
