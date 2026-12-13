import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsModal } from "./SettingsModal";
import { DEFAULT_USER_SETTINGS } from "../types/settings";

test("SettingsModal uses Korean copy, ARIA tabs, fullWidth=false compact inputs, and removes banned classes", () => {
  const html = renderToStaticMarkup(
    React.createElement(SettingsModal, {
      isOpen: true,
      onClose: () => {},
      settings: DEFAULT_USER_SETTINGS,
      onSaveSettings: async () => {},
      onResetSettings: async () => {},
    })
  );

  assert.ok(html.includes("런처 환경설정"));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('role="tab"'));
  assert.ok(html.includes("게임 창 해상도"));
  assert.ok(html.includes("w-24"));
  assert.ok(!html.includes("w-full w-24"));
  assert.ok(!html.includes("Global Launcher Settings"));
  assert.ok(!html.includes("(Game)"));
  assert.ok(!html.includes("권장</span>"));
  assert.ok(!html.includes("bamboo"));
  assert.ok(!html.includes("chassis"));
  assert.ok(!html.includes("backdrop-blur-sm"));
  assert.ok(!html.includes("shadow-szz-"));
  assert.ok(!html.includes("shadow-2xl"));
  assert.ok(!html.includes("shadow-md"));
  assert.ok(!html.includes("shadow-sm"));
  assert.ok(!html.includes("active:scale"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("text-[11px]"));
  assert.ok(!html.includes("text-sm"));
  assert.ok(!html.includes("text-lg"));
});

test("SettingsModal storage tab renders borderless loading skeleton and running warning Alert, and wires z-60 ConfirmModal with reload recovery", () => {
  const storageHtml = renderToStaticMarkup(
    React.createElement(SettingsModal, {
      isOpen: true,
      initialTab: "storage",
      isAnyInstanceRunning: true,
      runningInstanceId: "cobblemon",
      onClose: () => {},
      settings: DEFAULT_USER_SETTINGS,
      onSaveSettings: async () => {},
      onResetSettings: async () => {},
    })
  );

  assert.ok(storageHtml.includes('role="alert"'));
  assert.ok(storageHtml.includes("cobblemon"));
  assert.ok(storageHtml.includes("bg-szz-surface-1"));
  assert.ok(!storageHtml.includes("bg-szz-surface-0 border border-szz-border"));

  const src = fs.readFileSync(path.join(import.meta.dirname, "SettingsModal.tsx"), "utf8");
  assert.ok(src.includes("zIndex={60}"));
  assert.ok(src.includes("<ConfirmModal"));
  assert.ok(src.includes("SETTINGS_COPY.storage.loadRetryHint"));
  assert.ok(src.includes("COMMON_COPY.actions.reload"));
  assert.ok(!src.includes("border-szz-berry"));
  assert.ok(!src.includes("animate-pulse text"));
  assert.ok(!src.includes("Global Launcher Settings"));
  assert.ok(!src.includes("Warm Light Mode"));
  assert.ok(!src.includes("Deep Moss Dark Mode"));
  assert.ok(!src.includes("bamboo"));
  assert.ok(!src.includes("chassis"));
});
