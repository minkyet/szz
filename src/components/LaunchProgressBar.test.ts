import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LaunchProgressBar } from "./LaunchProgressBar";

test("LaunchProgressBar renders Korean step labels, solid progress bar, single spinner, and no slop classes", () => {
  const html = renderToStaticMarkup(
    React.createElement(LaunchProgressBar, {
      isActive: true,
      isCompleted: false,
      progress: {
        step: "syncingMods",
        stepNumber: 3,
        totalSteps: 6,
        message: "모드 파일 동기화 중...",
        percentage: 50,
      },
    })
  );

  assert.ok(html.includes("3/6단계: 모드 파일 동기화 중"));
  assert.ok(html.includes("인스턴스"));
  assert.ok(html.includes("런타임"));
  assert.ok(html.includes("모드"));
  assert.ok(html.includes("에셋"));
  assert.ok(html.includes("클래스패스"));
  assert.ok(html.includes("준비 완료"));
  assert.ok(html.includes("grid-cols-3 sm:grid-cols-6"));
  assert.ok(html.includes("bg-szz-matcha"));
  assert.equal((html.match(/animate-spin/g) ?? []).length, 1);

  assert.ok(!html.includes("Step "));
  assert.ok(!html.includes("shadow-xl"));
  assert.ok(!html.includes("backdrop-blur-sm"));
  assert.ok(!html.includes("bg-gradient-to-r"));
  assert.ok(!html.includes("bamboo"));
  assert.ok(!html.includes("animate-pulse"));
  assert.ok(!html.includes("animate-ping"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("tracking-wide"));
});

test("LaunchProgressBar completed state renders Korean completion text with zero spinners", () => {
  const html = renderToStaticMarkup(
    React.createElement(LaunchProgressBar, {
      isActive: false,
      isCompleted: true,
      progress: null,
    })
  );

  assert.ok(html.includes("완료됨"));
  assert.ok(html.includes("동기화가 완료되었습니다."));
  assert.ok(!html.includes("animate-spin"));
});
