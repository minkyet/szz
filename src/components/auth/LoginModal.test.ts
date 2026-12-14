import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LoginModal } from "./LoginModal";

test("LoginModal renders Korean copy, ARIA tabs, and zero deprecated/slop classes", () => {
  const html = renderToStaticMarkup(
    React.createElement(LoginModal, {
      isOpen: true,
      onClose: () => {},
      onLoginSuccess: () => {},
    })
  );

  assert.ok(html.includes("Microsoft 계정으로 로그인"));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('role="tab"'));
  assert.ok(html.includes('aria-selected="true"'));
  assert.ok(html.includes("브라우저 로그인"));
  assert.ok(html.includes("기기 코드 로그인"));
  assert.ok(html.includes("브라우저로 로그인 열기"));
  assert.ok(!html.includes("Sign In with Microsoft"));
  assert.ok(!html.includes("Browser Login (Standard)"));
  assert.ok(!html.includes("Device Code (Fallback)"));
  assert.ok(!html.includes("backdrop-blur-sm"));
  assert.ok(!html.includes("shadow-szz-"));
  assert.ok(!html.includes("animate-in"));
  assert.ok(!html.includes("animate-pulse"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("tracking-widest"));
});

test("LoginModal waiting state renders single non-pulsing spinner and handles error alert via loopbackState", () => {
  const waitingHtml = renderToStaticMarkup(
    React.createElement(LoginModal, {
      isOpen: true,
      onClose: () => {},
      onLoginSuccess: () => {},
      loopbackState: {
        isWaiting: true,
        error: "브라우저 로그인을 완료하지 못했습니다.",
        onStart: () => {},
        onCancel: () => {},
      },
    })
  );
  assert.ok(waitingHtml.includes("로그인 확인 중..."));
  assert.ok(waitingHtml.includes('role="alert"'));
  assert.ok(waitingHtml.includes("브라우저 로그인을 완료하지 못했습니다."));
  assert.ok(waitingHtml.includes("animate-spin"));
  assert.ok(!waitingHtml.includes("animate-pulse"));

  const src = fs.readFileSync(path.join(import.meta.dirname, "LoginModal.tsx"), "utf8");
  assert.ok(src.includes("attemptSeqRef"));
  assert.ok(src.includes("setDeviceCodeData(null)"));
  assert.ok(src.includes("reissueCode"));
  assert.ok(src.includes("formatLauncherError"));

  const deviceCodeHtml = renderToStaticMarkup(
    React.createElement(LoginModal, {
      isOpen: true,
      initialTab: "devicecode",
      initialError: "기기 코드 로그인을 완료하지 못했습니다.",
      onClose: () => {},
      onLoginSuccess: () => {},
    })
  );
  assert.ok(deviceCodeHtml.includes("인증 코드 다시 받기"));
  assert.ok(deviceCodeHtml.includes('role="alert"'));
  assert.ok(deviceCodeHtml.includes("기기 코드 로그인을 완료하지 못했습니다."));
});
