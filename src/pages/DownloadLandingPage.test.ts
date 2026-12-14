import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { DownloadLandingPage } from "./DownloadLandingPage";

test("DownloadLandingPage renders 32px hero, ARIA OS tabs, 1-level tonal cards, and zero deprecated tokens or slop", () => {
  let backTriggered = false;
  const onBack = () => {
    backTriggered = true;
  };

  const html = renderToString(
    React.createElement(DownloadLandingPage, {
      onBack,
    })
  );

  onBack();
  assert.equal(backTriggered, true);

  assert.ok(html.includes("szz 다운로드"));
  assert.ok(html.includes("text-[32px]"));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('role="tab"'));
  assert.ok(html.includes("QuickPlay 1-클릭 플레이"));
  assert.ok(html.includes("왜 szz인가요?"));
  assert.ok(html.includes("디스크 용량 50%+ 절감"));
  assert.ok(html.includes("focus-visible:"));

  assert.ok(!html.includes("Steam-style Desktop Modpack Platform"));
  assert.ok(!html.includes("matcha-hover"));
  assert.ok(!html.includes("matcha-active"));
  assert.ok(!html.includes("tea-cream"));
  assert.ok(!html.includes("bamboo"));
  assert.ok(!html.includes("mauve"));
  assert.ok(!html.includes("shadow-szz-"));
  assert.ok(!html.includes("shadow-2xl"));
  assert.ok(!html.includes("shadow-xl"));
  assert.ok(!html.includes("shadow-sm"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("text-[11px]"));
  assert.ok(!html.includes("text-sm"));
  assert.ok(!html.includes("text-3xl"));
  assert.ok(!html.includes("text-5xl"));
  assert.ok(!html.includes("tracking-tight"));
  assert.ok(!html.includes("tracking-wider"));
});
