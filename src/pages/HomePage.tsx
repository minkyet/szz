import React, { useRef } from "react";
import type { ServerCatalogItem } from "../types/launcher";
import { ServerMedia } from "../components/ServerMedia";
import { buildHomeDiscoveryView } from "../lib/tags";
import { useLinearScroll } from "../hooks/useLinearScroll";

export interface HomePageProps {
  servers: ServerCatalogItem[];
  isLoading: boolean;
  onSelectServer: (server: ServerCatalogItem) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  servers,
  isLoading,
  onSelectServer,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef);

  const { spotlight, gridServers } = buildHomeDiscoveryView(servers, null);

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base text-szz-text select-none"
    >
      <div className="w-full max-w-[900px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {isLoading ? (
          <div className="flex flex-col gap-6 animate-pulse" aria-busy="true">
            <div className="w-full aspect-[2.5/1] rounded-2xl bg-szz-surface-0 border border-szz-border" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="flex flex-col gap-2">
                  <div className="w-full aspect-[4/3] rounded-xl bg-szz-surface-0 border border-szz-border" />
                  <div className="h-4 w-2/3 rounded bg-szz-surface-0" />
                </div>
              ))}
            </div>
          </div>
        ) : servers.length === 0 ? (
          <div className="rounded-2xl border border-szz-border bg-szz-surface-0 p-10 text-center space-y-2">
            <p className="text-sm font-bold text-szz-text">
              현재 등록된 서버가 없습니다.
            </p>
            <p className="text-xs text-szz-subtext-0">
              잠시 후 다시 확인하거나 좌측 라이브러리에서 설치된 서버를 선택해 주세요.
            </p>
          </div>
        ) : (
          <>
            {/* Featured Spotlight (Top-1 featured server) */}
            {spotlight && (
              <button
                type="button"
                onClick={() => onSelectServer(spotlight)}
                className="w-full text-left group cursor-pointer focus:outline-none"
              >
                <div className="relative">
                  <ServerMedia
                    variant="banner"
                    src={spotlight.bannerUrl}
                    name={spotlight.name}
                    className="group-hover:border-szz-matcha transition-colors"
                  />
                </div>
                <div className="mt-2.5 px-0.5 flex items-center justify-between gap-3">
                  <span className="text-base sm:text-lg font-bold text-szz-text group-hover:text-szz-matcha transition-colors truncate">
                    {spotlight.name}
                  </span>
                </div>
              </button>
            )}

            {/* Ultra-minimal 4:3 Cards: Cover Image + Name only */}
            {gridServers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {gridServers.map((server) => (
                  <button
                    key={server.id}
                    type="button"
                    onClick={() => onSelectServer(server)}
                    className="w-full text-left group cursor-pointer flex flex-col gap-2 focus:outline-none"
                  >
                    <ServerMedia
                      variant="card"
                      src={server.bannerUrl}
                      name={server.name}
                      className="group-hover:border-szz-matcha transition-colors"
                    />
                    <span className="text-sm font-bold text-szz-text group-hover:text-szz-matcha transition-colors truncate px-0.5">
                      {server.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
