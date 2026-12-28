import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ServerSidebar } from "./ServerSidebar";
import { ServerMedia } from "./ServerMedia";
import type { ServerCatalogItem } from "../types/launcher";

const SAMPLE_SERVERS: ServerCatalogItem[] = Array.from({ length: 9 }, (_, idx) => ({
  id: `server-${idx + 1}`,
  name: `Server ${idx + 1}`,
  manifestPath: `/fixtures/server-${idx + 1}.json`,
  tagline: "테스트 서버",
  status: "Installed",
  manifest: {
    serverId: `server-${idx + 1}`,
    name: `Server ${idx + 1}`,
    serverAddress: "play.example.com",
    minecraftVersion: "1.21.1",
    loader: { type: "fabric", version: "0.16.10" },
    manifestVersion: 1,
    mods: [],
  },
}));

test("ServerMedia enforces R2 URL allowlist, aspect ratios, and Matcha fallback", () => {
  const validHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "banner",
      src: "https://cdn.szz.nz/banners/cobblemon.webp",
      name: "Cobblemon",
    })
  );
  assert.ok(validHtml.includes('src="https://cdn.szz.nz/banners/cobblemon.webp"'));
  assert.ok(validHtml.includes("aspect-[2.5/1]"));
  assert.ok(validHtml.includes("object-cover object-center"));

  const blockedHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "card",
      src: "https://evil.example/tracker.png",
      name: "Cobblemon",
    })
  );
  assert.ok(!blockedHtml.includes("<img"));
  assert.ok(blockedHtml.includes("aspect-[4/3]"));

  const fallbackIconHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "icon",
      src: null,
      name: "Cobblemon",
    })
  );
  assert.ok(!fallbackIconHtml.includes("<img"));
  assert.ok(fallbackIconHtml.includes("rounded-full"));
  assert.ok(fallbackIconHtml.includes("aspect-square"));
  assert.ok(fallbackIconHtml.includes("C"));
});

test("ServerSidebar Desktop shows Home, scrollable circular library without tech badges, and Account/Settings footer", () => {
  const html = renderToStaticMarkup(
    React.createElement(ServerSidebar, {
      isWeb: false,
      currentView: "detail",
      onNavigateHome: () => {},
      onNavigateStudio: () => {},
      servers: SAMPLE_SERVERS,
      selectedServerId: "server-1",
      onSelectServer: () => {},
      isLaunching: true,
      statusMap: { "server-1": "Installing", "server-2": "UpdateAvailable" },
      activeAccount: null,
      accounts: [],
      isDropdownOpen: false,
      onToggleDropdown: () => {},
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onCloseDropdown: () => {},
      onOpenSettingsModal: () => {},
    })
  );

  // Action tiles are rounded-xl (Option A) while server icons are rounded-full circles
  assert.ok(html.includes("홈"));
  assert.ok(html.includes("🐣"));
  assert.ok(html.includes("font-pixel"));
  assert.ok(html.includes("환경설정"));
  assert.ok(html.includes("rounded-xl"));
  assert.ok(html.includes("focus-visible:ring-inset"));
  assert.ok(!html.includes("shadow-sm"));
  assert.ok(!html.includes("라이브러리 ("));
  assert.ok(!html.includes("카탈로그 새로고침"));
  assert.ok(!html.includes("런처 다운로드"));
  assert.ok(!html.includes("테마 전환"));
  assert.ok(!html.includes("스튜디오"));
  assert.ok(!html.includes("크리에이터 스튜디오"));
  assert.ok(html.includes("overflow-y-auto"));
  assert.ok(html.includes("rounded-full"));
  // Selected rail item keeps left indicator bar without background fill
  assert.ok(html.includes("bg-szz-matcha rounded-r"));
  assert.ok(!html.includes("bg-szz-surface-0 "));
  assert.ok(!html.includes("text-szz-text bg-szz-surface-0"));

  // Tech badges removed
  assert.ok(!html.includes("1.21.1"));
  assert.ok(!html.includes("fabric"));

  // Server navigation remains enabled during install/launch operations
  assert.ok(!html.includes('disabled=""'));
});

test("ServerSidebar Web shows Home, Download, Studio, Theme/Login footer, and unscrollable capped recent library", () => {
  const html = renderToStaticMarkup(
    React.createElement(ServerSidebar, {
      isWeb: true,
      currentView: "studio",
      onNavigateHome: () => {},
      onNavigateDownload: () => {},
      onNavigateStudio: () => {},
      servers: SAMPLE_SERVERS,
      maxVisibleCount: 5,
      selectedServerId: null,
      onSelectServer: () => {},
      isLaunching: false,
      statusMap: {},
      activeAccount: null,
      accounts: [],
      isDropdownOpen: false,
      onToggleDropdown: () => {},
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onCloseDropdown: () => {},
      theme: "latte",
      onToggleTheme: () => {},
    })
  );

  assert.ok(html.includes("홈"));
  assert.ok(html.includes("런처 다운로드"));
  assert.ok(html.includes("스튜디오"));
  assert.ok(html.includes("bg-szz-matcha rounded-r"));
  assert.ok(html.includes("테마 전환"));
  assert.ok(html.includes("로그인"));
  assert.ok(!html.includes("환경설정"));
  assert.ok(!html.includes("크리에이터 스튜디오"));
  assert.ok(html.includes("overflow-hidden"));
  assert.ok(!html.includes("overflow-y-auto"));
  assert.ok(!html.includes("bg-szz-surface-0 "));

  // Capped at 5 visible items when maxVisibleCount=5
  assert.ok(html.includes("Server 5"));
  assert.ok(!html.includes("Server 6"));
  assert.ok(!html.includes("Server 7"));

  // Defaults to MAX_VISIBLE_RECENT (7) when maxVisibleCount is omitted
  const defaultCapHtml = renderToStaticMarkup(
    React.createElement(ServerSidebar, {
      isWeb: true,
      currentView: "home",
      onNavigateHome: () => {},
      onNavigateDownload: () => {},
      servers: SAMPLE_SERVERS,
      selectedServerId: null,
      onSelectServer: () => {},
      isLaunching: false,
      statusMap: {},
      activeAccount: null,
      accounts: [],
      isDropdownOpen: false,
      onToggleDropdown: () => {},
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onCloseDropdown: () => {},
      theme: "latte",
      onToggleTheme: () => {},
    })
  );
  assert.ok(defaultCapHtml.includes("Server 7"));
  assert.ok(!defaultCapHtml.includes("Server 8"));
  assert.ok(!defaultCapHtml.includes("Server 9"));
});

test("ServerSidebar offline cache badge uses borderless tint, static amber dot, and text-szz-text", () => {
  const html = renderToStaticMarkup(
    React.createElement(ServerSidebar, {
      isWeb: false,
      currentView: "home",
      onNavigateHome: () => {},
      servers: [{ ...SAMPLE_SERVERS[0], isOfflineCache: true }],
      selectedServerId: null,
      onSelectServer: () => {},
      isOfflineMode: true,
      statusMap: {},
      activeAccount: null,
      accounts: [],
      isDropdownOpen: false,
      onToggleDropdown: () => {},
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onCloseDropdown: () => {},
    })
  );

  assert.ok(html.includes("오프라인 캐시 모드"));
  assert.ok(html.includes("bg-szz-amber/15"));
  assert.ok(html.includes("text-szz-text"));
  assert.ok(!html.includes("border-szz-amber"));
  assert.ok(!html.includes("animate-pulse"));
});

test("ServerSidebar scopes allowedBlobUrls strictly to studioChannelId icons", () => {
  const studioBlob = "blob:https://szz.nz/sidebar-studio-icon";
  const remoteBlob = "blob:https://szz.nz/sidebar-remote-icon";
  const servers: ServerCatalogItem[] = [
    { ...SAMPLE_SERVERS[0], id: "studio-a1b2c3d4", name: "Studio Ch", iconUrl: studioBlob },
    { ...SAMPLE_SERVERS[1], id: "test-02", name: "Remote Ch", iconUrl: remoteBlob },
  ];

  const html = renderToStaticMarkup(
    React.createElement(ServerSidebar, {
      isWeb: true,
      currentView: "home",
      onNavigateHome: () => {},
      onNavigateStudio: () => {},
      servers,
      studioChannelId: "studio-a1b2c3d4",
      studioBlobUrls: new Set([studioBlob, remoteBlob]),
      selectedServerId: null,
      onSelectServer: () => {},
      statusMap: {},
      activeAccount: null,
      accounts: [],
      isDropdownOpen: false,
      onToggleDropdown: () => {},
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onCloseDropdown: () => {},
    })
  );

  assert.ok(html.includes(`src="${studioBlob}"`));
  assert.ok(!html.includes(`src="${remoteBlob}"`));
});
