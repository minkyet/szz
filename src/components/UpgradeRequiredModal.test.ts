import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  UpgradeRequiredModal,
  UpgradeWarningBanner,
  TopBannerStack,
  executeUpgradeDownload,
} from "./UpgradeRequiredModal";
import { LAUNCHER_DOWNLOAD_URL, type UpgradeRequiredInfo } from "../types/launcher";
import { ServerSidebar } from "./ServerSidebar";

const SAMPLE_UPGRADE: UpgradeRequiredInfo = {
  currentVersion: "0.1.0",
  minVersion: "0.3.0",
  downloadUrl: "https://evil.example/ignored",
  message: "런처 최소 지원 버전이 0.3.0으로 상향되었습니다.",
};

test("UpgradeRequiredModal does not render when closed and renders minimal two-button z-50 layout when open", () => {
  const closedHtml = renderToStaticMarkup(
    React.createElement(UpgradeRequiredModal, {
      isOpen: false,
      upgradeInfo: SAMPLE_UPGRADE,
      onClose: () => {},
      onOpenExternalUrl: async () => {},
    })
  );
  assert.equal(closedHtml, "");

  const openHtml = renderToStaticMarkup(
    React.createElement(UpgradeRequiredModal, {
      isOpen: true,
      upgradeInfo: SAMPLE_UPGRADE,
      onClose: () => {},
      onOpenExternalUrl: async () => {},
    })
  );
  assert.ok(openHtml.includes("z-50"));
  assert.ok(openHtml.includes("0.1.0"));
  assert.ok(openHtml.includes("0.3.0"));
  assert.ok(openHtml.includes(SAMPLE_UPGRADE.message));
  assert.ok(openHtml.includes("다운로드 페이지 열기"));
  assert.ok(openHtml.includes("닫기"));
  assert.ok(!openHtml.includes("다시 확인"));
  assert.ok(!openHtml.includes("링크 복사"));
  assert.ok(!openHtml.includes("evil.example"));
});

test("UpgradeRequiredModal handles null minVersion cleanly and shows inline error with fixed URL on failure", () => {
  const htmlWithoutMin = renderToStaticMarkup(
    React.createElement(UpgradeRequiredModal, {
      isOpen: true,
      upgradeInfo: {
        ...SAMPLE_UPGRADE,
        minVersion: null,
      },
      initialError: "xdg-open failed",
      onClose: () => {},
      onOpenExternalUrl: async () => {},
    })
  );
  assert.ok(htmlWithoutMin.includes("최신 버전"));
  assert.ok(htmlWithoutMin.includes("xdg-open failed"));
  assert.ok(htmlWithoutMin.includes(LAUNCHER_DOWNLOAD_URL));
});

test("executeUpgradeDownload always uses fixed szz.nz/download URL and returns inline error on rejection", async () => {
  const openedUrls: string[] = [];
  const okRes = await executeUpgradeDownload(async (url) => {
    openedUrls.push(url);
  });
  assert.deepEqual(openedUrls, [LAUNCHER_DOWNLOAD_URL]);
  assert.deepEqual(okRes, { ok: true });

  const failRes = await executeUpgradeDownload(async () => {
    throw new Error("no browser binary");
  });
  assert.equal(failRes.ok, false);
  if (!failRes.ok) {
    assert.ok(failRes.error.includes("no browser binary"));
    assert.equal(failRes.downloadUrl, LAUNCHER_DOWNLOAD_URL);
  }

  const secretFailRes = await executeUpgradeDownload(async () => {
    throw new Error("Failed to open: /Users/alice/xdg-open Authorization: Bearer eyJsecret");
  });
  assert.equal(secretFailRes.ok, false);
  if (!secretFailRes.ok) {
    assert.ok(!secretFailRes.error.includes("/Users/alice"));
    assert.ok(!secretFailRes.error.includes("eyJsecret"));
    assert.ok(!secretFailRes.error.includes("Failed to open:"));
  }
});

test("TopBannerStack stacks non-dismissible upgrade banner above dismissible errorBanner", () => {
  const html = renderToStaticMarkup(
    React.createElement(TopBannerStack, {
      upgradeInfo: SAMPLE_UPGRADE,
      onOpenUpgradeModal: () => {},
      errorBanner: "Launch failed: disk full",
      onDismissError: () => {},
    })
  );

  const upgradeIdx = html.indexOf("런처 업데이트 필요");
  const errorIdx = html.indexOf("Launch failed: disk full");
  assert.ok(upgradeIdx !== -1);
  assert.ok(errorIdx !== -1);
  assert.ok(upgradeIdx < errorIdx);
  assert.ok(html.includes("업데이트"));
  assert.ok(html.includes("bg-szz-berry"));
  assert.ok(html.includes("text-szz-berry-text"));
  assert.ok(html.includes('role="alert"'));
  assert.ok(html.includes("bg-szz-amber/15"));
  assert.ok(!html.includes("text-white"));
  assert.ok(!html.includes("shadow-md"));
  assert.ok(!html.includes("shadow-sm"));

  const bannerOnlyHtml = renderToStaticMarkup(
    React.createElement(UpgradeWarningBanner, {
      upgradeInfo: SAMPLE_UPGRADE,
      onOpenUpgradeModal: () => {},
    })
  );
  assert.ok(bannerOnlyHtml.includes("0.1.0"));
  assert.ok(bannerOnlyHtml.includes("0.3.0"));
  assert.ok(!bannerOnlyHtml.includes(">닫기<"));
  assert.ok(!bannerOnlyHtml.includes("shadow-sm"));
});

test("UpgradeRequiredModal uses solid scrim and neutral borders without blur or glow shadows", () => {
  const html = renderToStaticMarkup(
    React.createElement(UpgradeRequiredModal, {
      isOpen: true,
      upgradeInfo: SAMPLE_UPGRADE,
      onClose: () => {},
      onOpenExternalUrl: async () => {},
    })
  );
  assert.ok(html.includes("bg-black/55"));
  assert.ok(html.includes("border-szz-border"));
  assert.ok(!html.includes("backdrop-blur-sm"));
  assert.ok(!html.includes("shadow-2xl"));
});

test("ServerSidebar suppresses offline cache badge when upgrade warning is active", () => {
  const offlineServerList = [
    {
      id: "demo",
      name: "Demo",
      manifestPath: "/tmp/demo.json",
      tagline: "",
      isOfflineCache: true,
    },
  ];
  const baseProps = {
    isWeb: false,
    currentView: "home" as const,
    onNavigateHome: () => {},
    servers: offlineServerList,
    selectedServerId: null,
    onSelectServer: () => {},
    isLaunching: false,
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
  };

  const offlineVisible = renderToStaticMarkup(
    React.createElement(ServerSidebar, { ...baseProps, isUpgradeRequired: false })
  );
  assert.ok(offlineVisible.includes("오프라인 캐시 모드"));

  const offlineSuppressed = renderToStaticMarkup(
    React.createElement(ServerSidebar, { ...baseProps, isUpgradeRequired: true })
  );
  assert.ok(!offlineSuppressed.includes("오프라인 캐시 모드"));
});
