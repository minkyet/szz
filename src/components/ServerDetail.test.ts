import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformProvider } from "../platform/context";
import type { PlatformAdapter } from "../platform/types";
import type { ServerCatalogItem } from "../types/launcher";
import {
  ServerDetail,
  formatPlayerCount,
  isServerOffline,
  resolveActionGate,
  shouldOpenOfflineModal,
} from "./ServerDetail";

const SAMPLE_SERVER: ServerCatalogItem = {
  id: "cobblemon-1-21-1",
  name: "Cobblemon Official",
  manifestPath: "/fixtures/cobblemon.json",
  tagline: "Adventure awaits",
  status: "Installed",
  manifest: {
    serverId: "cobblemon-1-21-1",
    name: "Cobblemon Official",
    serverAddress: "play.cobblemon.example:25565",
    minecraftVersion: "1.21.1",
    loader: { type: "fabric", version: "0.16.10" },
    manifestVersion: 1,
    mods: [],
  },
};

function createDesktopMockAdapter(): PlatformAdapter {
  return {
    capabilities: {
      canManageLocalInstances: true,
      canManageAuth: true,
      canConfigureJvm: true,
      canPruneStorage: true,
    },
    getCatalog: async () => [SAMPLE_SERVER],
    loadManifest: async () => SAMPLE_SERVER.manifest!,
    listInstalledInstances: async () => [],
    play: async () => {},
    installInstance: async () => {},
    launchInstance: async () => ({ commandLine: "" }),
    uninstallInstance: async () => {},
    updateInstance: async () => {},
    getInstanceStatus: async () => "Installed",
    getServerStatus: async () => ({ status: "online" }),
    getSettings: async () => ({
      game: { resolutionWidth: 1280, resolutionHeight: 720, fullscreen: false, autoConnect: true },
      java: { allocatedMemoryMb: 4096, customJvmArgs: [] },
      launcher: { behaviorOnLaunch: "keep_open", theme: "latte" },
    }),
    updateSettings: async (s) => s,
    resetSettings: async (s?: any) => s,
    getAuthState: async () => ({ accounts: [], active_account: null }),
    switchAccount: async () => {},
    removeAccount: async () => {},
    createDevAccount: async () => ({
      id: "dev",
      account_type: "dev",
      uuid: "0000",
      username: "Dev",
      skin_url: null,
      is_active: true,
    }),
    onLaunchProgress: async () => () => {},
    onInstanceStatusChanged: async () => () => {},
    onDeepLink: async () => () => {},
    getUpgradeRequired: async () => null,
    onUpgradeRequired: async () => () => {},
    openExternalUrl: async () => {},
  } as PlatformAdapter;
}

function renderDetailHtml(overrides: Partial<React.ComponentProps<typeof ServerDetail>>): string {
  return renderToStaticMarkup(
    React.createElement(PlatformProvider, {
      adapter: createDesktopMockAdapter(),
      children: React.createElement(ServerDetail, {
        server: SAMPLE_SERVER,
        status: "Installed",
        progress: null,
        isOperating: false,
        onInstall: () => {},
        onLaunch: () => {},
        onUninstall: () => {},
        dryRun: false,
        onToggleDryRun: () => {},
        onRefreshPing: () => {},
        ...overrides,
      }),
    })
  );
}

test("ServerDetail pure helpers evaluate offline status, player count formatting, and modal gating", () => {
  assert.equal(isServerOffline(null, false), false);
  assert.equal(isServerOffline({ status: "unknown" }, false), false);
  assert.equal(isServerOffline({ status: "online" }, false), false);
  assert.equal(isServerOffline({ status: "offline" }, true), false);
  assert.equal(isServerOffline({ status: "offline" }, false), true);

  assert.equal(formatPlayerCount(null, null), null);
  assert.equal(formatPlayerCount(undefined, 100), null);
  assert.equal(formatPlayerCount(12, 100), "12/100");
  assert.equal(formatPlayerCount(12, null), "12명");
  assert.equal(formatPlayerCount(0, null), "0명");

  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: true, dryRun: false, isOffline: true }),
    true
  );
  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: false, dryRun: false, isOffline: true }),
    false
  );
  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: true, dryRun: true, isOffline: true }),
    false
  );
  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: true, dryRun: false, isOffline: false }),
    false
  );
});

test("ServerDetail renders UNKNOWN badge for null and unknown serverStatus", () => {
  const nullHtml = renderDetailHtml({ serverStatus: null });
  assert.ok(nullHtml.includes("UNKNOWN"));
  assert.ok(nullHtml.includes("상태 미확인"));
  assert.ok(!nullHtml.includes(">ONLINE<"));

  const unknownHtml = renderDetailHtml({ serverStatus: { status: "unknown" } });
  assert.ok(unknownHtml.includes("UNKNOWN"));
  assert.ok(!unknownHtml.includes(">OFFLINE<"));
});

test("ServerDetail renders solo player count without playersMax and keeps launch button enabled on offline", () => {
  const onlineSoloHtml = renderDetailHtml({
    serverStatus: { status: "online", playersOnline: 12, playersMax: null },
  });
  assert.ok(onlineSoloHtml.includes("ONLINE"));
  assert.ok(onlineSoloHtml.includes("12명"));

  const offlineHtml = renderDetailHtml({
    status: "Installed",
    serverStatus: { status: "offline", playersOnline: null, playersMax: null },
  });
  assert.ok(offlineHtml.includes("OFFLINE"));
  assert.ok(offlineHtml.includes("접속하기 (PLAY)"));
  assert.ok(
    offlineHtml.includes(
      "현재 서버가 오프라인이거나 핑에 응답하지 않을 수 있습니다. 실행 시 확인 후 접속을 시도합니다."
    )
  );
  assert.ok(offlineHtml.includes("서버 상태 새로고침"));
  assert.ok(!offlineHtml.includes("SLP Ping"));
  assert.ok(!offlineHtml.includes("서버 오프라인 (점검 중)"));

  // Mandatory UpdateAvailable gate stays intact even when server is offline
  const updateOfflineHtml = renderDetailHtml({
    status: "UpdateAvailable",
    serverStatus: { status: "offline" },
  });
  assert.ok(updateOfflineHtml.includes("업데이트 (UPDATE)"));
  assert.ok(!updateOfflineHtml.includes("접속하기 (PLAY)"));
});

test("ServerDetail prioritizes upgrade-blocked gate over unverified custom-mod warning", () => {
  assert.equal(
    resolveActionGate({ isUpgradeRequired: true, isVerified: false, customModCount: 3 }),
    "upgrade-blocked"
  );
  assert.equal(
    resolveActionGate({ isUpgradeRequired: false, isVerified: false, customModCount: 3 }),
    "unverified-warning"
  );
  assert.equal(
    resolveActionGate({ isUpgradeRequired: false, isVerified: true, customModCount: 0 }),
    "proceed"
  );
});
