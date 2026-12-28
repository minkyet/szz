import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ServerMedia } from "./ServerMedia";

test("ServerMedia renders registered blob URLs across icon, card, and banner variants only when allowedBlobUrls is provided", () => {
  const blobUrl = "blob:https://szz.nz/media-preview-1";
  const allowed = new Set([blobUrl]);

  const iconHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "icon",
      src: blobUrl,
      name: "Studio Icon",
      allowedBlobUrls: allowed,
    })
  );
  assert.ok(iconHtml.includes(`src="${blobUrl}"`));
  assert.ok(iconHtml.includes("aspect-square"));
  assert.ok(iconHtml.includes("rounded-full"));

  const bannerHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "banner",
      src: blobUrl,
      name: "Studio Banner",
      allowedBlobUrls: allowed,
    })
  );
  assert.ok(bannerHtml.includes(`src="${blobUrl}"`));
  assert.ok(bannerHtml.includes("aspect-[2.5/1]"));

  const cardHtml = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "card",
      src: blobUrl,
      name: "Studio Card",
      allowedBlobUrls: allowed,
    })
  );
  assert.ok(cardHtml.includes(`src="${blobUrl}"`));
  assert.ok(cardHtml.includes("aspect-[4/3]"));

  const blockedWithoutSet = renderToStaticMarkup(
    React.createElement(ServerMedia, {
      variant: "banner",
      src: blobUrl,
      name: "Blocked Remote",
    })
  );
  assert.ok(!blockedWithoutSet.includes("<img"));
  assert.ok(blockedWithoutSet.includes(">B<"));
});
