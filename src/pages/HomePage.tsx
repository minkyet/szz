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
                <div
                  key={idx}
                  className="w-full aspect-[4/3] rounded-xl bg-szz-surface-0 border border-szz-border"
                />
              ))}
            </div>
          </div>
        ) : servers.length === 0 ? (
          <div className="rounded-2xl border border-szz-border bg-szz-surface-0 p-10 text-center space-y-2">
            <p className="text-base font-bold text-szz-text">
              현재 등록된 서버가 없습니다.
            </p>
            <p className="text-base text-szz-subtext-0">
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
                className="w-full text-left group cursor-pointer focus:outline-none block"
              >
                <ServerMedia
                  variant="banner"
                  src={spotlight.bannerUrl}
                  name={spotlight.name}
                  className="group-hover:border-szz-matcha transition-colors"
                  overlay={
                    <div className="absolute inset-x-0 bottom-0 pt-14 pb-4 px-5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end">
                      <span className="text-2xl font-bold leading-tight text-white drop-shadow-sm group-hover:text-szz-matcha transition-colors truncate">
                        {spotlight.name}
                      </span>
                    </div>
                  }
                />
              </button>
            )}

            {/* Ultra-minimal 4:3 Cards: Cover Image with bottom-inside server name */}
            {gridServers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {gridServers.map((server) => (
                  <button
                    key={server.id}
                    type="button"
                    onClick={() => onSelectServer(server)}
                    className="w-full text-left group cursor-pointer block focus:outline-none"
                  >
                    <ServerMedia
                      variant="card"
                      src={server.bannerUrl}
                      name={server.name}
                      className="group-hover:border-szz-matcha transition-colors"
                      overlay={
                        <div className="absolute inset-x-0 bottom-0 pt-10 pb-3 px-3.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end">
                          <span className="text-base font-bold leading-snug text-white drop-shadow-sm group-hover:text-szz-matcha transition-colors truncate">
                            {server.name}
                          </span>
                        </div>
                      }
                    />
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
