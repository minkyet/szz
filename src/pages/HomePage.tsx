import React, { useRef } from "react";
import { ServerMedia } from "../components/ServerMedia";
import { LAUNCHER_COPY } from "../copy/launcher";
import { useLinearScroll } from "../hooks/useLinearScroll";
import { buildHomeDiscoveryView } from "../lib/tags";
import { resolveServerAllowedBlobUrls } from "../lib/urlPolicy";
import type { ServerCatalogItem } from "../types/launcher";

export interface HomePageProps {
  servers: ServerCatalogItem[];
  isLoading: boolean;
  onSelectServer: (server: ServerCatalogItem) => void;
  studioChannelId?: string | null;
  studioBlobUrls?: ReadonlySet<string>;
}

export const HomePage: React.FC<HomePageProps> = ({
  servers,
  isLoading,
  onSelectServer,
  studioChannelId,
  studioBlobUrls,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef);

  const { spotlight, gridServers } = buildHomeDiscoveryView(servers, null);
  const resolveAllowedBlobUrls = (serverId: string) =>
    resolveServerAllowedBlobUrls(serverId, studioChannelId, studioBlobUrls);

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base text-szz-text select-none"
    >
      <div className="w-full max-w-[900px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {isLoading ? (
          <div className="flex flex-col gap-6 animate-pulse" aria-busy="true">
            <div className="w-full aspect-[2.5/1] rounded-2xl bg-szz-surface-1" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="w-full aspect-[4/3] rounded-2xl bg-szz-surface-1"
                />
              ))}
            </div>
          </div>
        ) : servers.length === 0 ? (
          <div className="rounded-2xl bg-szz-surface-1 p-10 text-center space-y-2">
            <p className="text-base font-bold text-szz-text">
              {LAUNCHER_COPY.home.emptyTitle}
            </p>
            <p className="text-base text-szz-subtext-1">
              {LAUNCHER_COPY.home.emptySubtitle}
            </p>
          </div>
        ) : (
          <>
            {spotlight && (
              <button
                type="button"
                onClick={() => onSelectServer(spotlight)}
                className="w-full text-left group cursor-pointer block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-offset-2 focus-visible:ring-offset-szz-base"
              >
                <ServerMedia
                  variant="banner"
                  src={spotlight.bannerUrl}
                  name={spotlight.name}
                  allowedBlobUrls={resolveAllowedBlobUrls(spotlight.id)}
                  className="group-hover:ring-2 group-hover:ring-szz-matcha/60 transition-colors duration-150"
                  overlay={
                    <div className="absolute inset-x-0 bottom-0 pt-14 pb-4 px-5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end">
                      <span className="text-2xl font-bold leading-tight text-white group-hover:text-szz-matcha transition-colors duration-150 truncate">
                        {spotlight.name}
                      </span>
                    </div>
                  }
                />
              </button>
            )}

            {gridServers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {gridServers.map((server) => (
                  <button
                    key={server.id}
                    type="button"
                    onClick={() => onSelectServer(server)}
                    className="w-full text-left group cursor-pointer block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-offset-2 focus-visible:ring-offset-szz-base"
                  >
                    <ServerMedia
                      variant="card"
                      src={server.bannerUrl}
                      name={server.name}
                      allowedBlobUrls={resolveAllowedBlobUrls(server.id)}
                      className="group-hover:ring-2 group-hover:ring-szz-matcha/60 transition-colors duration-150"
                      overlay={
                        <div className="absolute inset-x-0 bottom-0 pt-10 pb-3 px-3.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end">
                          <span className="text-base font-bold leading-snug text-white group-hover:text-szz-matcha transition-colors duration-150 truncate">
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
