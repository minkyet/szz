import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherInstallModal } from "./LauncherInstallModal";

test("LauncherInstallModal returns null when isOpen is false", () => {
  const element = React.createElement(LauncherInstallModal, {
    isOpen: false,
    onClose: () => {},
    onDownload: () => {},
    onRetry: () => {},
  });

  const rendered = (LauncherInstallModal as any)(element.props);
  assert.equal(rendered, null);
});

test("LauncherInstallModal renders download modal without exposing Minecraft version or loader technical badges", () => {
  const html = renderToStaticMarkup(
    React.createElement(LauncherInstallModal, {
      isOpen: true,
      serverName: "Cobblemon Adventure",
      onClose: () => {},
      onDownload: () => {},
      onRetry: () => {},
    })
  );

  assert.ok(html.includes("Cobblemon Adventure"));
  assert.ok(html.includes("szz 런처 다운로드"));
  assert.ok(!html.includes("fabric"));
  assert.ok(!html.includes("1.20.1"));
});
