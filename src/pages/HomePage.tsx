import React, { useRef, useState } from "react";
import type { ServerCatalogItem } from "../types/launcher";
import { ServerMedia } from "../components/ServerMedia";
import { CATEGORY_TAGS, buildHomeDiscoveryView } from "../lib/tags";
import { useLinearScroll } from "../hooks/useLinearScroll";

export interface HomePageProps {
  servers: ServerCatalogItem[];
  isLoading: boolean;
  onSelectServer: (server: ServerCatalogItem) => void;
  initialTag?: string | null;
}

export const HomePage: React.FC<HomePageProps> = ({
  servers,
  isLoading,
  onSelectServer,
  initialTag = null,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef);

  const [activeTag, setActiveTag] = useState<string | null>(initialTag);
  const { spotlight, gridServers } = buildHomeDiscoveryView(servers, activeTag);

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base text-szz-text select-none"
    >
      <div className="w-full max-w-[900px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {isLoading ? (
          <div className="flex flex-col gap-6 animate-pulse" aria-busy="true">
            <div className="flex gap-2 overflow-hidden">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-8 w-20 rounded-lg bg-szz-surface-0 border border-szz-border shrink-0"
                />
              ))}
            </div>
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
            {/* Tag Filter Chips (Only discovery control; no search or sort UI) */}
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1"
              role="tablist"
              aria-label="서버 카테고리 필터"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTag === null}
                onClick={() => setActiveTag(null)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                  activeTag === null
                    ? "bg-szz-matcha text-szz-action-play-text border-szz-matcha"
                    : "bg-szz-surface-0 text-szz-subtext-1 border-szz-border hover:bg-szz-surface-1 hover:text-szz-text"
                }`}
              >
                전체
              </button>
              {CATEGORY_TAGS.map((tag) => {
                const isSelected = activeTag === tag.slug;
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTag(isSelected ? null : tag.slug)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-szz-matcha text-szz-action-play-text border-szz-matcha"
                        : "bg-szz-surface-0 text-szz-subtext-1 border-szz-border hover:bg-szz-surface-1 hover:text-szz-text"
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>

            {/* Featured Spotlight (Top-1 featured, visible only when unfiltered) */}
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

            {/* Empty Tag Filter Result */}
            {gridServers.length === 0 && !spotlight ? (
              <div className="rounded-2xl border border-szz-border bg-szz-surface-0 p-10 text-center space-y-3">
                <p className="text-sm font-bold text-szz-text">
                  해당 태그에 맞는 서버가 없습니다.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  className="px-4 py-2 rounded-lg bg-szz-matcha text-szz-action-play-text text-xs font-bold hover:opacity-90 cursor-pointer"
                >
                  전체 보기
                </button>
              </div>
            ) : (
              /* Ultra-minimal 4:3 Cards: Cover Image + Name only */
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
