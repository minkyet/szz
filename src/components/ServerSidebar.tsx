import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Download, LogIn, Moon, PencilLine, Settings, Sun } from "lucide-react";
import { LAUNCHER_COPY } from "../copy/launcher";
import type { AppView } from "../hooks/useAppRouter";
import { useLinearScroll } from "../hooks/useLinearScroll";
import { resolveCatalogOfflineMode } from "../lib/appState";
import { MAX_VISIBLE_RECENT, computeVisibleRecentCount } from "../lib/recentServers";
import { AccountProfile } from "../types/auth";
import {
  InstanceLifecycleStatus,
  ServerCatalogItem,
  isInstanceUpdateAvailable,
} from "../types/launcher";
import { ThemeMode } from "../types/theme";
import { ServerMedia } from "./ServerMedia";
import { AccountDropdown } from "./auth/AccountDropdown";
import { AccountHeader } from "./auth/AccountHeader";

export interface ServerSidebarProps {
  isWeb?: boolean;
  currentView: AppView;
  onNavigateHome: () => void;
  onNavigateDownload?: () => void;
  onNavigateStudio?: () => void;
  servers: ServerCatalogItem[];
  studioChannelId?: string | null;
  studioBlobUrls?: ReadonlySet<string>;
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
  isUpgradeRequired?: boolean;
}

export const ServerSidebar: React.FC<ServerSidebarProps> = ({
  isWeb = false,
  currentView,
  onNavigateHome,
  onNavigateDownload,
  onNavigateStudio,
  servers,
  studioChannelId,
  studioBlobUrls,
  selectedServerId,
  onSelectServer,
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
  isUpgradeRequired = false,
}) => {
  const navRef = useRef<HTMLElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const [measuredCap, setMeasuredCap] = useState<number>(MAX_VISIBLE_RECENT);

  const isScrollableLibrary = !isWeb;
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

  const effectiveOfflineMode = !isUpgradeRequired && (isOfflineMode ?? resolveCatalogOfflineMode(servers));

  const visibleServers = isScrollableLibrary
    ? servers
    : servers.slice(0, maxVisibleCount ?? measuredCap);

  const rowButtonClass =
    "w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl transition-colors duration-150 text-left relative cursor-pointer hover:bg-szz-surface-1 hover:text-szz-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-szz-matcha";

  return (
    <aside className="fixed left-0 top-0 bottom-0 z-40 w-[56px] sm:w-[72px] [@media(hover:hover)]:hover:w-[260px] bg-szz-crust border-r border-szz-border transition-[width] duration-300 ease-out group flex flex-col px-1.5 sm:px-2 py-3 select-none transform-gpu [backface-visibility:hidden] will-change-[width]">
      <div className="flex flex-col h-full justify-between">
        {/* Top: Home & Web-only Launcher Download */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            data-focus-inset=""
            onClick={onNavigateHome}
            className={clsx(
              rowButtonClass,
              currentView === "home" ? "text-szz-text font-bold" : "text-szz-subtext-1"
            )}
            title={LAUNCHER_COPY.sidebar.home}
          >
            {currentView === "home" && (
              <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r" />
            )}
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
              <span
                aria-hidden="true"
                className="font-pixel text-2xl leading-none select-none"
              >
                🐣
              </span>
            </div>
            <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel">
              {LAUNCHER_COPY.sidebar.home}
            </span>
          </button>

          {isWeb && onNavigateDownload && (
            <button
              type="button"
              data-focus-inset=""
              onClick={onNavigateDownload}
              className={clsx(
                rowButtonClass,
                currentView === "download"
                  ? "text-szz-text font-bold"
                  : "text-szz-subtext-1"
              )}
              title={LAUNCHER_COPY.sidebar.download}
            >
              {currentView === "download" && (
                <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r" />
              )}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
                <Download className="w-5 h-5 text-szz-matcha" aria-hidden="true" />
              </div>
              <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel">
                {LAUNCHER_COPY.sidebar.download}
              </span>
            </button>
          )}

          {isWeb && onNavigateStudio && (
            <button
              type="button"
              data-focus-inset=""
              onClick={onNavigateStudio}
              className={clsx(
                rowButtonClass,
                currentView === "studio"
                  ? "text-szz-text font-bold"
                  : "text-szz-subtext-1"
              )}
              title={LAUNCHER_COPY.sidebar.studio}
            >
              {currentView === "studio" && (
                <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r" />
              )}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
                <PencilLine className="w-5 h-5 text-szz-matcha" aria-hidden="true" />
              </div>
              <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel">
                {LAUNCHER_COPY.sidebar.studio}
              </span>
            </button>
          )}

          {effectiveOfflineMode && (
            <div
              className="mx-1 px-2 py-1 rounded-lg bg-szz-amber/15 text-szz-text flex items-center gap-2"
              title={LAUNCHER_COPY.sidebar.offlineModeTooltip}
            >
              <span className="w-2 h-2 rounded-full bg-szz-amber shrink-0" aria-hidden="true" />
              <span className="text-xs font-pixel font-bold opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
                {LAUNCHER_COPY.sidebar.offlineMode}
              </span>
            </div>
          )}
        </div>

        <nav
          ref={navRef}
          className={clsx(
            "flex-1 flex flex-col justify-center gap-2 overflow-x-hidden py-3",
            isScrollableLibrary ? "overflow-y-auto" : "overflow-hidden"
          )}
          aria-label={LAUNCHER_COPY.sidebar.libraryAriaLabel}
        >
          {visibleServers.map((server) => {
            const isSelected = currentView === "detail" && server.id === selectedServerId;
            const status = statusMap[server.id] ?? server.status ?? "NotInstalled";
            const isUpdateAvailable = !isWeb && isInstanceUpdateAvailable(status);

            return (
              <button
                key={server.id}
                type="button"
                data-focus-inset=""
                onClick={() => onSelectServer(server)}
                className={clsx(
                  rowButtonClass,
                  isSelected ? "text-szz-text font-bold" : "text-szz-subtext-1"
                )}
                title={server.name}
              >
                {isSelected && (
                  <div className="absolute left-0 top-2 bottom-2 w-1 bg-szz-matcha rounded-r" />
                )}

                <div className="relative shrink-0">
                  <ServerMedia
                    variant="icon"
                    src={server.iconUrl}
                    name={server.name}
                    allowedBlobUrls={
                      studioChannelId && server.id === studioChannelId
                        ? studioBlobUrls
                        : undefined
                    }
                  />
                  {isUpdateAvailable && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-szz-amber rounded-full ring-2 ring-szz-crust"
                      title={LAUNCHER_COPY.sidebar.updateAvailable}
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

        <div className="border-t border-szz-border pt-2 flex flex-col gap-1.5 relative shrink-0">
          {isWeb ? (
            <>
              {onToggleTheme && (
                <button
                  type="button"
                  data-focus-inset=""
                  onClick={onToggleTheme}
                  className={clsx(rowButtonClass, "text-szz-subtext-1")}
                  title={
                    theme === "dark"
                      ? LAUNCHER_COPY.sidebar.switchToLatteTheme
                      : LAUNCHER_COPY.sidebar.switchToDarkTheme
                  }
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
                    {theme === "dark" ? (
                      <Sun className="w-5 h-5 text-szz-amber" aria-hidden="true" />
                    ) : (
                      <Moon className="w-5 h-5 text-szz-matcha" aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel text-szz-text">
                    {LAUNCHER_COPY.sidebar.themeToggle}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-focus-inset=""
                onClick={onOpenLoginModal}
                className={clsx(rowButtonClass, "text-szz-subtext-1")}
                title={LAUNCHER_COPY.sidebar.login}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
                  <LogIn className="w-5 h-5 text-szz-matcha" aria-hidden="true" />
                </div>
                <span className="text-xs font-bold truncate opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-pixel text-szz-text">
                  {LAUNCHER_COPY.sidebar.login}
                </span>
              </button>
            </>
          ) : (
            <>
              <AccountHeader
                activeAccount={activeAccount}
                isOpen={isDropdownOpen}
                onToggle={onToggleDropdown}
                triggerRef={accountTriggerRef}
              />

              {isDropdownOpen && (
                <AccountDropdown
                  accounts={accounts}
                  onSwitchAccount={onSwitchAccount}
                  onRemoveAccount={onRemoveAccount}
                  onCreateDevAccount={onCreateDevAccount}
                  onOpenLoginModal={onOpenLoginModal}
                  onClose={onCloseDropdown}
                  triggerRef={accountTriggerRef}
                />
              )}

              {onOpenSettingsModal && (
                <button
                  type="button"
                  data-focus-inset=""
                  onClick={onOpenSettingsModal}
                  className={clsx(rowButtonClass, "text-szz-subtext-1")}
                  title={LAUNCHER_COPY.sidebar.settings}
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
                    <Settings className="w-5 h-5 text-szz-matcha" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col min-w-0 opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
                    <span className="text-xs font-bold truncate block text-szz-text font-pixel">
                      {LAUNCHER_COPY.sidebar.settings}
                    </span>
                    <span className="text-xs text-szz-subtext-0">
                      {LAUNCHER_COPY.sidebar.settingsSubtitle}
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
