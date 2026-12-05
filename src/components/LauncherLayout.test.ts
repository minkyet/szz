import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherLayout } from "./LauncherLayout";

test("LauncherLayout renders unified rail shell without top WebHeader for both desktop and web", () => {
  for (const isWeb of [false, true]) {
    const html = renderToStaticMarkup(
      React.createElement(LauncherLayout, {
        isWeb,
        sidebar: React.createElement("aside", { id: "test-sidebar" }, "Sidebar"),
        children: React.createElement("div", { id: "test-content" }, "Content"),
      })
    );

    assert.ok(html.includes('id="test-sidebar"'));
    assert.ok(html.includes('id="test-content"'));
    assert.ok(!html.includes("<header"));
    assert.ok(html.includes("pl-[56px] sm:pl-[72px]"));
    assert.ok(html.includes("transform-gpu"));
    assert.ok(html.includes("isolate"));
  }
});
