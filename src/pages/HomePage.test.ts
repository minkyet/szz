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

test("HomePage separates initial loading skeleton and empty catalog state from tag filter empty state", () => {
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

  const emptyCatalogHtml = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: [],
      isLoading: false,
      onSelectServer: () => {},
    })
  );
  assert.ok(emptyCatalogHtml.includes("등록된 서버가 없습니다"));
  assert.ok(!emptyCatalogHtml.includes("해당 태그에 맞는 서버가 없습니다"));

  const emptyTagHtml = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: SAMPLE_SERVERS,
      isLoading: false,
      initialTag: "vanilla",
      onSelectServer: () => {},
    })
  );
  assert.ok(emptyTagHtml.includes("전체 보기"));
  assert.ok(!emptyTagHtml.includes("aspect-[2.5/1]"));
});

test("HomePage renders centered ~900px feed without search bar, sort toggle, or chapter labels and deduplicates spotlight", () => {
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
  assert.ok(!html.includes("추천 서버"));
  assert.ok(!html.includes("실시간 인기"));
  // Card does not show taglines or technical badges
  assert.ok(!html.includes("코블몬 어드벤처 서버"));
  assert.ok(!html.includes("대규모 미니게임 허브"));

  // Top-1 featured server appears in spotlight only, not duplicated in grid
  const cobblemonOccurrences = html.split("Cobblemon Korea").length - 1;
  assert.equal(cobblemonOccurrences, 1);
  assert.ok(html.includes("aspect-[2.5/1]"));
  assert.ok(html.includes("aspect-[4/3]"));
  assert.ok(html.includes("Hypixel Modern"));
  assert.ok(html.includes("SkyFactory 4"));
});

test("HomePage hides spotlight when a specific tag filter is active", () => {
  const html = renderToStaticMarkup(
    React.createElement(HomePage, {
      servers: SAMPLE_SERVERS,
      isLoading: false,
      initialTag: "pokemon",
      onSelectServer: () => {},
    })
  );

  assert.ok(!html.includes("aspect-[2.5/1]"));
  assert.ok(html.includes("aspect-[4/3]"));
  assert.ok(html.includes("Cobblemon Korea"));
  assert.ok(!html.includes("Hypixel Modern"));
});
