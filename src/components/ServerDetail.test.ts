import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ServerDetail,
  isServerOffline,
  formatPlayerCount,
  shouldOpenOfflineModal,
  resolveActionGate,
  resolveMoreMenuItems,
  resolveWhitelistPrimaryCta,
  isUninstallActionDisabled,
} from "./ServerDetail";
import { ConfirmModal } from "./ui";
import { PlatformProvider } from "../platform/context";
import type { PlatformAdapter } from "../platform/types";
import type { ServerCatalogItem } from "../types/launcher";

const SAMPLE_SERVER: ServerCatalogItem = {
  id: "cobblemon-1-21-1",
  name: "Cobblemon Community",
  manifestPath: "/fixtures/cobblemon.json",
  tagline: "커스텀 포켓몬, 체육관 배지, 퀘스트를 한곳에서 즐기는 서버",
  tags: ["pokemon", "rpg"],
  discordUrl: "https://discord.gg/szz-cobblemon",
  websiteUrl: "https://szz.nz",
  descriptionMd: "# 코블몬 서버 소개\n\n안전한 순수 **마크다운** 본문입니다.",
  manifest: {
    serverId: "cobblemon-1-21-1",
    name: "Cobblemon Community",
    serverAddress: "play.cobblemon.example:25565",
    minecraftVersion: "1.21.1",
    loader: { type: "fabric", version: "0.16.10" },
    manifestVersion: 1,
    mods: [],
  },
};

function createMockAdapter(canManageLocalInstances = true): PlatformAdapter {
  return {
    capabilities: {
      canManageLocalInstances,
      canManageAuth: canManageLocalInstances,
      canConfigureJvm: canManageLocalInstances,
      canPruneStorage: canManageLocalInstances,
      canAccessCreatorStudio: !canManageLocalInstances,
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
    resetSettings: async () => ({
      game: { resolutionWidth: 1280, resolutionHeight: 720, fullscreen: false, autoConnect: true },
      java: { allocatedMemoryMb: 4096, customJvmArgs: [] },
      launcher: { behaviorOnLaunch: "keep_open", theme: "latte" },
    }),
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
  };
}

function renderDetailHtml(
  overrides: Partial<React.ComponentProps<typeof ServerDetail>> = {},
  canManageLocal = true
): string {
  return renderToStaticMarkup(
    React.createElement(PlatformProvider, {
      adapter: createMockAdapter(canManageLocal),
      children: React.createElement(ServerDetail, {
        server: SAMPLE_SERVER,
        status: "Installed",
        progress: null,
        isOperating: false,
        onBack: () => {},
        onInstall: () => {},
        onLaunch: () => {},
        onUninstall: () => {},
        ...overrides,
      }),
    })
  );
}

test("ServerDetail pure helpers evaluate offline status, player count, gating, and overflow menu items", () => {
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
    shouldOpenOfflineModal({ canManageLocal: true, isOffline: true }),
    true
  );
  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: false, isOffline: true }),
    false
  );
  assert.equal(
    shouldOpenOfflineModal({ canManageLocal: true, isOffline: false }),
    false
  );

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

  assert.deepEqual(
    resolveMoreMenuItems({ canManageLocal: false, isInstalled: true }),
    ["share"]
  );
  assert.deepEqual(
    resolveMoreMenuItems({ canManageLocal: true, isInstalled: false }),
    ["share"]
  );
  assert.deepEqual(
    resolveMoreMenuItems({ canManageLocal: true, isInstalled: true }),
    ["share", "uninstall"]
  );

  assert.equal(isUninstallActionDisabled({ isAnyOperationInFlight: false, isRunning: false }), false);
  assert.equal(isUninstallActionDisabled({ isAnyOperationInFlight: true, isRunning: false }), true);
  assert.equal(isUninstallActionDisabled({ isAnyOperationInFlight: false, isRunning: true }), true);
  assert.equal(isUninstallActionDisabled({ isAnyOperationInFlight: true, isRunning: true }), true);
});

test("ServerDetail renders single ~800px column, 2.5:1 banner, back button, pure markdown, and excludes technical/tab clutter", () => {
  const html = renderDetailHtml({
    status: "NotInstalled",
    serverStatus: { status: "online", playersOnline: 45, playersMax: 100 },
  });

  assert.ok(html.includes("max-w-[800px]"));
  assert.ok(html.includes("aspect-[2.5/1]"));
  assert.ok(html.includes("뒤로가기"));
  assert.ok(html.includes("설치"));
  assert.ok(html.includes("45/100"));
  assert.ok(html.includes("코블몬 서버 소개"));
  assert.ok(html.includes("디스코드"));
  assert.ok(html.includes("웹사이트"));

  // Status uses static 12px dot (no animate-pulse) without refresh button
  assert.ok(html.includes("w-3 h-3 rounded-full bg-szz-matcha"));
  assert.ok(!html.includes("w-2 h-2 rounded-full bg-szz-matcha animate-pulse"));
  assert.ok(!html.includes("서버 상태 새로고침"));

  // External links are stacked in a column as plain text labels (not badge boxes)
  assert.ok(html.includes("flex flex-col items-start sm:items-end gap-1.5"));
  assert.ok(!html.includes("px-3 py-1.5 rounded-lg bg-szz-surface-0"));

  // Title (32px) and tagline (16px) allow drag text selection
  assert.match(html, /<h1[^>]*text-\[32px\][^>]*select-text[^>]*>Cobblemon Community<\/h1>/);
  assert.match(html, /<p[^>]*text-base[^>]*select-text[^>]*>커스텀 포켓몬/);

  // External links rendered as buttons without href
  assert.ok(!html.includes("<a "));
  assert.ok(!html.includes("href="));

  // Excluded UI artifacts
  assert.ok(!html.includes("서버 개요"));
  assert.ok(!html.includes("모드 목록"));
  assert.ok(!html.includes("ServerManifest"));
  assert.ok(!html.includes("play.cobblemon.example"));
  assert.ok(!html.includes("SERVER IP"));
  assert.ok(!html.includes("Dry-Run 모드"));
  assert.ok(!html.includes("Official Verified"));
  assert.ok(!html.includes("MC 1.21.1"));
  assert.ok(!html.includes("0 Mods"));
});

test("ServerDetail shows status-specific Desktop CTAs, disables on other server operation, and fixes Web CTA label to 플레이", () => {
  const installedHtml = renderDetailHtml({
    status: "Installed",
    serverStatus: { status: "offline", playersOnline: null, playersMax: null },
  });
  assert.ok(installedHtml.includes("접속하기"));
  assert.ok(installedHtml.includes("오프라인"));

  const updateOfflineHtml = renderDetailHtml({
    status: "UpdateAvailable",
    serverStatus: { status: "offline" },
  });
  assert.ok(updateOfflineHtml.includes("업데이트"));
  assert.ok(!updateOfflineHtml.includes("접속하기"));

  const blockedOtherOpHtml = renderDetailHtml({
    status: "NotInstalled",
    isOperating: false,
    isAnyOperationInFlight: true,
  });
  assert.ok(blockedOtherOpHtml.includes('disabled=""'));

  const webHtml = renderDetailHtml({ status: "NotInstalled" }, false);
  assert.ok(webHtml.includes(">플레이<"));
  assert.ok(!webHtml.includes("szz로 플레이"));
});

test("ServerDetail renders Running, Updating, pinging/unknown status, LaunchProgressBar visibility, and drops unsafe external URLs", () => {
  const runningHtml = renderDetailHtml({
    status: "Running",
    serverStatus: { status: "unknown" },
  });
  assert.ok(runningHtml.includes("실행 중"));
  assert.ok(runningHtml.includes('disabled=""'));
  assert.ok(runningHtml.includes("상태 미확인"));

  const updatingHtml = renderDetailHtml({
    status: "Updating",
    serverStatus: null,
  });
  assert.ok(updatingHtml.includes("업데이트 진행 중..."));
  assert.ok(updatingHtml.includes('disabled=""'));
  assert.ok(updatingHtml.includes("상태 미확인"));

  const pingingHtml = renderDetailHtml({
    status: "Installed",
    isPinging: true,
  });
  assert.ok(pingingHtml.includes("접속하기"));
  assert.ok(pingingHtml.includes("상태 확인 중..."));
  assert.ok(!pingingHtml.includes("드라이런 검증"));

  const progressPayload = {
    step: "syncingMods" as const,
    stepNumber: 3,
    totalSteps: 6,
    message: "모드 파일 동기화 중",
    percentage: 50,
  };
  const desktopProgressHtml = renderDetailHtml({
    status: "Installing",
    isOperating: true,
    progress: progressPayload,
  });
  assert.ok(desktopProgressHtml.includes("사전 동기화 파이프라인"));
  assert.ok(desktopProgressHtml.includes("50%"));
  const spinnerMatches = desktopProgressHtml.match(/animate-spin/g) ?? [];
  assert.equal(spinnerMatches.length, 1, "desktop ServerDetail + LaunchProgressBar must emit at most 1 spinner");
  assert.ok(!desktopProgressHtml.includes("active:scale"));
  assert.ok(!desktopProgressHtml.includes("animate-ping"));
  assert.ok(!desktopProgressHtml.includes("backdrop-blur-sm"));
  assert.ok(!desktopProgressHtml.includes("bg-gradient-to-r"));
  assert.ok(!runningHtml.includes("animate-pulse"));

  const webProgressHtml = renderDetailHtml(
    {
      status: "NotInstalled",
      isOperating: true,
      progress: progressPayload,
    },
    false
  );
  assert.ok(!webProgressHtml.includes("사전 동기화 파이프라인"));
  assert.ok(!webProgressHtml.includes("클라이언트 실행 파이프라인"));

  const unsafeLinksHtml = renderDetailHtml({
    server: {
      ...SAMPLE_SERVER,
      discordUrl: "http://discord.gg/insecure",
      websiteUrl: "javascript:alert(1)",
    },
  });
  assert.ok(!unsafeLinksHtml.includes("디스코드"));
  assert.ok(!unsafeLinksHtml.includes("웹사이트"));
});

test("ConfirmModal renders accessible dialog structure, neutral border, and alert children", () => {
  const modalHtml = renderToStaticMarkup(
    React.createElement(
      ConfirmModal,
      {
        isOpen: true,
        title: "외부 링크 이동 경고",
        confirmLabel: "외부 브라우저로 열기",
        variant: "warning",
        onClose: () => {},
        onConfirm: () => {},
      },
      React.createElement("span", { className: "select-text" }, "https://discord.gg/szz-cobblemon"),
      React.createElement("p", { role: "alert" }, "외부 링크를 열지 못했습니다.")
    )
  );

  assert.ok(modalHtml.includes('role="dialog"'));
  assert.ok(modalHtml.includes('aria-modal="true"'));
  assert.ok(modalHtml.includes("border-szz-border"));
  assert.ok(!modalHtml.includes("border-szz-amber"));
  assert.ok(modalHtml.includes("discord.gg"));
  assert.ok(modalHtml.includes("외부 브라우저로 열기"));
  assert.ok(modalHtml.includes('role="alert"'));
  assert.ok(modalHtml.includes("외부 링크를 열지 못했습니다."));
});

test("ServerDetail prioritizes whitelist CTA ahead of play/install, blocks fallback on invalid apply link, and hides offline warning", () => {
  assert.deepEqual(
    resolveWhitelistPrimaryCta({ whitelistEnabled: false, whitelistApplyUrl: "https://forms.example/apply" }),
    { mode: "none" }
  );
  assert.deepEqual(
    resolveWhitelistPrimaryCta({ whitelistEnabled: true, whitelistApplyUrl: "https://forms.example/apply" }),
    { mode: "apply", safeUrl: "https://forms.example/apply" }
  );
  assert.deepEqual(
    resolveWhitelistPrimaryCta({ whitelistEnabled: true, whitelistApplyUrl: "http://forms.example/apply" }),
    { mode: "unavailable" }
  );
  assert.deepEqual(
    resolveWhitelistPrimaryCta({ whitelistEnabled: true, whitelistApplyUrl: null }),
    { mode: "unavailable" }
  );

  // Valid whitelist on Web & Desktop replaces Play/Install CTA and hides offline warning
  for (const canManageLocal of [false, true]) {
    const html = renderDetailHtml(
      {
        server: {
          ...SAMPLE_SERVER,
          whitelistEnabled: true,
          whitelistApplyUrl: "https://forms.example/apply",
          discordUrl: "https://discord.gg/fallback",
          websiteUrl: "https://website.example",
        },
        status: "NotInstalled",
        serverStatus: { status: "offline" },
      },
      canManageLocal
    );
    assert.ok(html.includes("화이트리스트 신청"));
    assert.ok(!html.includes(">플레이<"));
    assert.ok(!html.includes(">설치<"));
    assert.ok(!html.includes("현재 서버가 오프라인이거나 응답하지 않을 수 있습니다"));
  }

  // Invalid whitelist link falls back to disabled notice without falling back to Discord/Website/Play
  const brokenWhitelistHtml = renderDetailHtml(
    {
      server: {
        ...SAMPLE_SERVER,
        whitelistEnabled: true,
        whitelistApplyUrl: "http://insecure.example/apply",
        discordUrl: "https://discord.gg/should-not-replace",
        websiteUrl: "https://website.example",
      },
      status: "NotInstalled",
    },
    false
  );
  assert.ok(brokenWhitelistHtml.includes("신청 링크 준비 중"));
  assert.ok(brokenWhitelistHtml.includes('disabled=""'));
  assert.ok(!brokenWhitelistHtml.includes(">플레이<"));
  assert.ok(brokenWhitelistHtml.includes("유효한 화이트리스트 신청 링크가 등록되지 않아"));
});

test("ServerDetail studio preview mode hides share menu trigger, shows preview alert, and passes allowedBlobUrls", () => {
  assert.deepEqual(
    resolveMoreMenuItems({ canManageLocal: false, isInstalled: false, isStudioPreview: true }),
    []
  );
  assert.deepEqual(
    resolveMoreMenuItems({ canManageLocal: true, isInstalled: true, isStudioPreview: true }),
    []
  );

  const blobBanner = "blob:https://szz.nz/studio-preview-banner";
  const blobBody = "blob:https://szz.nz/studio-preview-body";
  const previewHtml = renderDetailHtml(
    {
      server: {
        ...SAMPLE_SERVER,
        bannerUrl: blobBanner,
        descriptionMd: `![본문](${blobBody})`,
      },
      isStudioPreview: true,
      allowedBlobUrls: new Set([blobBanner, blobBody]),
      onBack: () => {},
    },
    false
  );
  assert.ok(previewHtml.includes("미리보기"));
  assert.ok(previewHtml.includes("편집으로 돌아가기"));
  assert.ok(!previewHtml.includes('aria-label="더보기"'));
  assert.ok(previewHtml.includes(`src="${blobBanner}"`));
  assert.ok(previewHtml.includes(`src="${blobBody}"`));
});

test("ServerDetail renders custom externalLinks with host fallback and filters unsafe schemes", () => {
  const html = renderDetailHtml(
    {
      server: {
        ...SAMPLE_SERVER,
        discordUrl: "https://discord.gg/legacy",
        websiteUrl: "https://legacy.example",
        externalLinks: [
          { label: "공식 카페", url: "https://cafe.example.com" },
          { label: "", url: "https://wiki.example.com/guide" },
          { label: "위험", url: "javascript:alert(1)" },
        ],
      },
    },
    false
  );

  assert.ok(html.includes("공식 카페"));
  assert.ok(html.includes("wiki.example.com"));
  assert.ok(!html.includes("위험"));
  assert.ok(!html.includes("디스코드"));
  assert.ok(!html.includes("웹사이트"));
});
