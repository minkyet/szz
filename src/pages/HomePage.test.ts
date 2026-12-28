import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "./HomePage";
import type { ServerCatalogItem } from "../types/launcher";

const SAMPLE_SERVERS: ServerCatalogItem[] = [
  {
    id: "cobblemon-1-21-1",
    name: "Cobblemon Korea",
    manifestPath: "/fixtures/cobblemon.json",
    tagline: "코블몬 어드벤처 서버",
    tags: ["pokemon", "rpg"],
    featured: true,
    livePlayers: 142,
    serverStatus: "online",
  },
  {
    id: "hypixel-26-2",
    name: "Hypixel Modern",
    manifestPath: "/fixtures/hypixel.json",
    tagline: "대규모 미니게임 허브",
    tags: ["minigames", "pvp"],
    featured: false,
    livePlayers: 89,
    serverStatus: "online",
  },
  {
    id: "skyfactory-4",
    name: "SkyFactory 4",
    manifestPath: "/fixtures/sf4.json",
    tagline: "스카이블록 모드팩",
    tags: ["skyblock", "tech"],
    featured: false,
    livePlayers: 64,
    serverStatus: "online",
  },
];

test("HomePage separates initial loading skeleton and empty catalog state without category filter UI", () => {
  const loadingHtml = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: [],
      isLoading: true,
      onSelectServer: () => {},
    })
  );
  assert.ok(loadingHtml.includes("max-w-[900px]"));
  assert.ok(loadingHtml.includes("animate-pulse"));
  assert.ok(!loadingHtml.includes("등록된 서버가 없습니다"));
  assert.ok(!loadingHtml.includes("h-8 w-20"));
  assert.ok(!loadingHtml.includes('role="tablist"'));

  const emptyCatalogHtml = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: [],
      isLoading: false,
      onSelectServer: () => {},
    })
  );
  assert.ok(emptyCatalogHtml.includes("등록된 서버가 없습니다"));
  assert.ok(!emptyCatalogHtml.includes('role="tablist"'));
  assert.ok(emptyCatalogHtml.includes("bg-szz-surface-1"));
  assert.ok(!emptyCatalogHtml.includes("border-szz-border"));
  assert.ok(!loadingHtml.includes("border-szz-border"));
});

test("HomePage renders centered ~900px feed without category filter, search bar, sort toggle, or chapter labels and deduplicates spotlight", () => {
  const html = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: SAMPLE_SERVERS,
      isLoading: false,
      onSelectServer: () => {},
    })
  );

  assert.ok(html.includes("max-w-[900px]"));
  // Forbidden UI elements
  assert.ok(!html.includes("<input"));
  assert.ok(!html.includes("<select"));
  assert.ok(!html.includes('role="tablist"'));
  assert.ok(!html.includes("서버 카테고리 필터"));
  assert.ok(!html.includes("추천 서버"));
  assert.ok(!html.includes("실시간 인기"));
  // Card does not show taglines or technical badges
  assert.ok(!html.includes("코블몬 어드벤처 서버"));
  assert.ok(!html.includes("대규모 미니게임 허브"));

  // Top-1 featured server appears in spotlight only with bottom overlay inside media, not duplicated in grid
  const cobblemonOccurrences = html.split("Cobblemon Korea").length - 1;
  assert.equal(cobblemonOccurrences, 1);
  assert.ok(html.includes("aspect-[2.5/1]"));
  assert.ok(html.includes("aspect-[4/3]"));
  assert.ok(html.includes("bg-gradient-to-t"));
  assert.ok(html.includes("Hypixel Modern"));
  assert.ok(html.includes("SkyFactory 4"));
  // Verify spotlight (24px bold) and card names (16px bold) reside inside media overlay gradient without drop-shadow-sm
  assert.match(html, /bg-gradient-to-t[^>]*><span[^>]*text-2xl font-bold[^>]*>Cobblemon Korea/);
  assert.match(html, /bg-gradient-to-t[^>]*><span[^>]*text-base font-bold[^>]*>Hypixel Modern/);
  assert.ok(html.includes("focus-visible:ring-2"));
  assert.ok(!html.includes("focus:outline-none"));
  assert.ok(!html.includes("drop-shadow-sm"));
  assert.ok(!html.includes("radial-gradient"));
  assert.ok(!html.includes("border-szz-border"));
});

test("HomePage renders spotlight without an empty grid container when only one featured server exists", () => {
  const html = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: [SAMPLE_SERVERS[0]],
      isLoading: false,
      onSelectServer: () => {},
    })
  );

  assert.ok(html.includes("aspect-[2.5/1]"));
  assert.ok(!html.includes("aspect-[4/3]"));
  assert.ok(!html.includes("grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"));
  assert.ok(html.includes("Cobblemon Korea"));
});

test("HomePage scopes allowedBlobUrls strictly to studioChannelId and preserves R2-only blocking on remote cards", () => {
  const studioBlob = "blob:https://szz.nz/studio-banner-1";
  const remoteBlob = "blob:https://szz.nz/remote-injected-1";
  const servers: ServerCatalogItem[] = [
    {
      id: "studio-a1b2c3d4",
      name: "My Studio Server",
      manifestPath: "",
      tagline: "",
      bannerUrl: studioBlob,
      serverStatus: "unknown",
      livePlayers: null,
      featured: false,
    },
    {
      id: "test-02",
      name: "Remote Server Two",
      manifestPath: "/servers/test-02.json",
      tagline: "",
      bannerUrl: remoteBlob,
      serverStatus: "online",
      livePlayers: 42,
      featured: false,
    },
    {
      id: "test-03",
      name: "Remote Third Party",
      manifestPath: "/servers/test-03.json",
      tagline: "",
      bannerUrl: "https://evil.example/banner.webp",
      serverStatus: "online",
      livePlayers: 20,
      featured: false,
    },
  ];

  const html = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers,
      isLoading: false,
      onSelectServer: () => {},
      studioChannelId: "studio-a1b2c3d4",
      studioBlobUrls: new Set([studioBlob, remoteBlob]),
    })
  );

  assert.ok(html.includes(`src="${studioBlob}"`));
  assert.ok(!html.includes(`src="${remoteBlob}"`));
  assert.ok(!html.includes("evil.example"));
});
