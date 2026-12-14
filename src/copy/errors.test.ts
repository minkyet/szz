import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMON_COPY } from "./common";
import {
  ERROR_CONTEXT_MESSAGES,
  formatLauncherError,
  sanitizeErrorDetail,
  type ErrorContext,
} from "./errors";
import { AUTH_COPY } from "./auth";
import {
  LAUNCHER_COPY,
  STEP_TITLES,
  LAUNCH_STEP_LABELS,
  getPipelineTitleByStatus,
  getPrimaryActionLabel,
} from "./launcher";
import { SETTINGS_COPY, SETTINGS_TABS } from "./settings";
import { UnsupportedPlatformError } from "../platform/errors";
import type { LaunchStep } from "../types/launcher";
import type { LauncherBehaviorOnLaunch } from "../types/settings";
import type { ThemeMode } from "../types/theme";

const ALL_ERROR_CONTEXTS: ErrorContext[] = [
  "catalog",
  "install",
  "update",
  "launch",
  "play",
  "uninstall",
  "authSwitch",
  "authRemove",
  "authCreateDev",
  "loginLoopback",
  "loginDeviceCode",
  "settingsSave",
  "settingsReset",
  "storageUsage",
  "storageClean",
  "externalUrl",
];

const FORBIDDEN_ENGLISH_PREFIXES = [
  "Failed to",
  "Cannot update",
  "Cannot install",
  "Cannot launch",
  "Installation failed",
  "Launch failed",
  "Incremental update failed",
  "Play failed",
  "Uninstall failed",
];

test("formatLauncherError handles every ErrorContext with Error, string, empty string, null, and undefined without leaking English prefixes", () => {
  for (const ctx of ALL_ERROR_CONTEXTS) {
    assert.ok(ERROR_CONTEXT_MESSAGES[ctx], `Missing Korean base message for ${ctx}`);

    const inputs: unknown[] = [
      new Error("Failed to execute operation: 디스크 공간이 부족합니다."),
      new Error("Cannot update 'Server': Remote manifest is missing."),
      "Failed to connect to server",
      "Cannot update instance",
      "네트워크 연결이 시간 초과되었습니다.",
      "",
      "   \n\t  ",
      null,
      undefined,
      { message: "Error: Failed to load: 요청을 처리할 수 없습니다." },
      { error: "일시적인 서버 오류" },
    ];

    for (const input of inputs) {
      const formatted = formatLauncherError(ctx, input);
      assert.ok(formatted.length > 0, `Empty output for ${ctx}`);
      assert.ok(
        formatted.startsWith(ERROR_CONTEXT_MESSAGES[ctx]),
        `Output for ${ctx} must start with Korean base message, got: ${formatted}`
      );
      for (const prefix of FORBIDDEN_ENGLISH_PREFIXES) {
        assert.ok(
          !formatted.includes(prefix),
          `Output for ${ctx} leaked English prefix '${prefix}': ${formatted}`
        );
      }
    }
  }
});

test("formatLauncherError maps UnsupportedPlatformError cleanly to Korean", () => {
  const err = new UnsupportedPlatformError("canManageLocalInstances", "installInstance");
  const formatted = formatLauncherError("install", err);
  assert.ok(formatted.startsWith(ERROR_CONTEXT_MESSAGES.install));
  assert.ok(!formatted.includes("Platform does not support"));
  assert.ok(formatted.includes("데스크톱"));
});

test("sanitizeErrorDetail redacts Unix, macOS, Windows paths and URLs with userinfo/query tokens", () => {
  const unixPath = sanitizeErrorDetail("읽기 실패: /home/durumi/secret/token.json");
  assert.ok(!unixPath.includes("/home/durumi"));
  assert.ok(!unixPath.includes("secret"));
  assert.ok(unixPath.includes("[경로]"));

  const macPath = sanitizeErrorDetail("권한 없음: /Users/alice/Library/ApplicationSupport/szz/mods.jar");
  assert.ok(!macPath.includes("/Users/alice"));
  assert.ok(macPath.includes("[경로]"));

  const tmpPath = sanitizeErrorDetail("파일 손상: /tmp/szz-cache/manifest.json");
  assert.ok(!tmpPath.includes("/tmp"));
  assert.ok(tmpPath.includes("[경로]"));

  const winPath = sanitizeErrorDetail("접근 거부: C:\\Users\\alice\\AppData\\Local\\szz\\config.json");
  assert.ok(!winPath.includes("C:\\Users\\alice"));
  assert.ok(winPath.includes("[경로]"));

  const urlWithSecrets = sanitizeErrorDetail(
    "요청 실패: https://user:secretpass@login.live.com/oauth2?token=abc123&code=xyz"
  );
  assert.ok(!urlWithSecrets.includes("secretpass"));
  assert.ok(!urlWithSecrets.includes("token=abc123"));
  assert.ok(!urlWithSecrets.includes("login.live.com"));
  assert.ok(urlWithSecrets.includes("[URL]"));
});

test("sanitizeErrorDetail strips raw HTTP JSON/HTML response dumps, normalizes control chars, and caps detail length", () => {
  const oauthJsonDump = sanitizeErrorDetail(
    'OAuth token request failed HTTP 400 Bad Request: {"error":"invalid_grant","error_description":"AADSTS70000 secret trace"}'
  );
  assert.ok(!oauthJsonDump.includes("invalid_grant"));
  assert.ok(!oauthJsonDump.includes("AADSTS70000"));
  assert.ok(oauthJsonDump.includes("400"));

  const parenStatusJsonDump = sanitizeErrorDetail(
    'Token exchange failed (401 Unauthorized): {"error":"unauthorized_client"}'
  );
  assert.ok(!parenStatusJsonDump.includes("unauthorized_client"));
  assert.ok(parenStatusJsonDump.includes("401"));

  const pureJsonDump = sanitizeErrorDetail(
    '{"error":"server_error","error_description":"internal stack"}'
  );
  assert.equal(pureJsonDump, "");

  const htmlDump = sanitizeErrorDetail(
    "HTTP 502 Bad Gateway: <html><head><title>502</title></head><body>secret proxy</body></html>"
  );
  assert.ok(!htmlDump.includes("<html>"));
  assert.ok(!htmlDump.includes("secret proxy"));

  const statusBodyWithUrl = sanitizeErrorDetail(
    'HTTP 400 Bad Request: {"error":"invalid_grant","trace_url":"https://evil.internal/secret?token=abc"}'
  );
  assert.ok(statusBodyWithUrl.includes("400"));
  assert.ok(!statusBodyWithUrl.includes("[URL]"));
  assert.ok(!statusBodyWithUrl.includes("invalid_grant"));

  const authBearerHeader = sanitizeErrorDetail(
    "요청 거부 Authorization: Bearer eyJsecret.jwt.token"
  );
  assert.ok(authBearerHeader.includes("[인증정보]"));
  assert.ok(!authBearerHeader.includes("eyJsecret"));

  const standaloneBearer = sanitizeErrorDetail("Bearer eyJstandalone.secret");
  assert.equal(standaloneBearer, "[인증정보]");

  const bareTokenAndQuery = sanitizeErrorDetail(
    "콜백 오류 access_token=secret123 /oauth/callback?code=abc&state=xyz"
  );
  assert.ok(bareTokenAndQuery.includes("[인증정보]"));
  assert.ok(bareTokenAndQuery.includes("[경로]"));
  assert.ok(!bareTokenAndQuery.includes("secret123"));
  assert.ok(!bareTokenAndQuery.includes("code=abc"));
  assert.ok(!bareTokenAndQuery.includes("/oauth/callback"));

  const duplicatedFormatted = formatLauncherError(
    "catalog",
    ERROR_CONTEXT_MESSAGES.catalog
  );
  assert.equal(duplicatedFormatted, ERROR_CONTEXT_MESSAGES.catalog);

  const controlChars = sanitizeErrorDetail("연결\n오류\t발생\x00\x1b[31m상세\x07메시지");
  assert.ok(!/[\x00-\x1f\x7f]/.test(controlChars));
  assert.ok(controlChars.includes("연결 오류 발생"));

  const veryLong = sanitizeErrorDetail("가".repeat(250));
  assert.ok(veryLong.length <= 120);
  assert.ok(veryLong.endsWith("..."));
});

test("domain copy modules export complete Korean sentences without decorative English or parenthetical glosses", () => {
  assert.equal(COMMON_COPY.actions.close, "닫기");
  assert.equal(COMMON_COPY.actions.cancel, "취소");
  assert.equal(COMMON_COPY.actions.retry, "다시 시도");

  // Auth copy
  assert.ok(!AUTH_COPY.loginModal.tabs.loopback.includes("Standard"));
  assert.ok(!AUTH_COPY.loginModal.tabs.devicecode.includes("Fallback"));
  assert.ok(AUTH_COPY.loginModal.deviceCode.reissueCode.length > 0);
  assert.equal(
    AUTH_COPY.dropdown.removeAccountConfirmBody("Steve"),
    "'Steve' 계정을 런처에서 삭제하시겠습니까?"
  );
  assert.ok(AUTH_COPY.dropdown.accountCountLabel(3).includes("3"));

  // Launcher copy keyed by LaunchStep
  const steps: LaunchStep[] = [
    "preparingInstance",
    "checkingJavaRuntime",
    "syncingMods",
    "assemblingClasspath",
    "spawningClient",
    "complete",
  ];
  for (const step of steps) {
    assert.ok(STEP_TITLES[step].length > 0);
  }
  assert.equal(LAUNCH_STEP_LABELS.length, 6);
  assert.equal(LAUNCHER_COPY.installModal.downloadCta, "szz 런처 다운로드");
  assert.ok(!LAUNCHER_COPY.installModal.description.includes("fabric"));
  assert.ok(!LAUNCHER_COPY.installModal.description.includes("1.20.1"));
  assert.ok(LAUNCHER_COPY.uninstallConfirmBody("Cobblemon").includes("Cobblemon"));
  assert.ok(LAUNCHER_COPY.upgradeModal.bannerSummary("0.1.0", "0.3.0").includes("0.1.0"));
  assert.ok(LAUNCHER_COPY.upgradeModal.bannerSummary("0.1.0", "0.3.0").includes("0.3.0"));
  assert.ok(LAUNCHER_COPY.detail.unverifiedWarning.description(2).includes("2"));
  assert.ok(LAUNCHER_COPY.detail.offlineWarning.statusNotice("Sky").includes("Sky"));

  // Settings copy: zero decorative English titles or parenthetical glosses
  assert.ok(!SETTINGS_COPY.header.title.includes("Global Launcher Settings"));
  assert.ok(!SETTINGS_TABS.game.includes("(Game)"));
  assert.ok(!SETTINGS_COPY.game.resolutionTitle.includes("Game Window Resolution"));
  assert.ok(!SETTINGS_COPY.java.memoryTitle.includes("RAM"));
  assert.ok(!SETTINGS_COPY.launcher.themeTitle.includes("Matcha Theme System"));

  const behaviors: LauncherBehaviorOnLaunch[] = ["keep_open", "minimize", "close"];
  for (const b of behaviors) {
    assert.ok(SETTINGS_COPY.launcher.behaviorOptions[b].title.length > 0);
    assert.ok(SETTINGS_COPY.launcher.behaviorOptions[b].description.length > 0);
  }
  const themes: ThemeMode[] = ["latte", "dark"];
  for (const t of themes) {
    assert.ok(SETTINGS_COPY.launcher.themes[t].title.length > 0);
  }
  assert.ok(SETTINGS_COPY.storage.cleanConfirmBody("1.2 GB").includes("1.2 GB"));
  assert.ok(SETTINGS_COPY.storage.runningInstanceWarning("cobblemon").includes("cobblemon"));
  assert.ok(LAUNCHER_COPY.uninstallRunningWarning("Cobblemon").includes("삭제하려면"));

  assert.equal(getPipelineTitleByStatus("Installing"), "사전 동기화 파이프라인");
  assert.equal(getPipelineTitleByStatus("Updating"), "증분 업데이트 파이프라인");
  assert.equal(getPipelineTitleByStatus("Installed"), "클라이언트 실행 파이프라인");

  assert.equal(getPrimaryActionLabel({ canManageLocal: false, status: "NotInstalled", isOperating: false }), "플레이");
  assert.equal(getPrimaryActionLabel({ canManageLocal: false, status: "NotInstalled", isOperating: true }), "szz 런처 연결 확인 중...");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "NotInstalled", isOperating: false }), "설치");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "Installing", isOperating: false }), "설치 진행 중...");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "UpdateAvailable", isOperating: false }), "업데이트");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "Updating", isOperating: false }), "업데이트 진행 중...");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "Running", isOperating: false }), "실행 중");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "Installed", isOperating: true }), "실행 준비 중...");
  assert.equal(getPrimaryActionLabel({ canManageLocal: true, status: "Installed", isOperating: false }), "접속하기");
});
