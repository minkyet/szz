import test from "node:test";
import assert from "node:assert/strict";
import {
  CATEGORY_TAGS,
  getTagLabel,
  sortServersByPlayers,
  filterServersByTag,
  buildHomeDiscoveryView,
} from "./tags";
import {
  enrichServerPresentation,
  mergeCatalogWithInstalledInstances,
} from "./catalogPresentation";
import type { InstalledInstanceInfo, ServerCatalogItem } from "../types/launcher";

const makeServer = (
  id: string,
  overrides: Partial<ServerCatalogItem> = {}
): ServerCatalogItem => ({
  id,
  name: id,
  manifestPath: `/fixtures/${id}.json`,
  tagline: `${id} tagline`,
  status: "NotInstalled",
  ...overrides,
});

test("category tag dictionary maps fixed English slugs to Korean labels", () => {
  assert.equal(CATEGORY_TAGS.length, 8);
  assert.equal(getTagLabel("pokemon"), "포켓몬");
  assert.equal(getTagLabel("tech"), "기술/모드팩");
  assert.equal(getTagLabel("custom-tag"), "custom-tag");
});

test("sortServersByPlayers orders online servers descending and places null/offline last", () => {
  const input: ServerCatalogItem[] = [
    makeServer("offline-srv", { livePlayers: 99, serverStatus: "offline" }),
    makeServer("unknown-null", { livePlayers: null, serverStatus: "unknown" }),
    makeServer("low-online", { livePlayers: 12, serverStatus: "online" }),
    makeServer("high-online", { livePlayers: 120, serverStatus: "online" }),
  ];

  const sorted = sortServersByPlayers(input);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ["high-online", "low-online", "offline-srv", "unknown-null"]
  );
});

test("buildHomeDiscoveryView puts top-1 featured server in spotlight and removes duplicate from grid when unfiltered", () => {
  const input: ServerCatalogItem[] = [
    makeServer("s1", { featured: true, livePlayers: 80, serverStatus: "online", tags: ["rpg"] }),
    makeServer("s2", { featured: true, livePlayers: 30, serverStatus: "online", tags: ["pokemon"] }),
    makeServer("s3", { featured: false, livePlayers: 50, serverStatus: "online", tags: ["rpg"] }),
  ];

  const allView = buildHomeDiscoveryView(input, null);
  assert.equal(allView.spotlight?.id, "s1");
  assert.deepEqual(
    allView.gridServers.map((s) => s.id),
    ["s3", "s2"]
  );

  const taggedView = buildHomeDiscoveryView(input, "rpg");
  assert.equal(taggedView.spotlight, null);
  assert.deepEqual(
    taggedView.gridServers.map((s) => s.id),
    ["s1", "s3"]
  );

  const emptyView = buildHomeDiscoveryView(input, "vanilla");
  assert.equal(emptyView.spotlight, null);
  assert.deepEqual(emptyView.gridServers, []);
  assert.deepEqual(filterServersByTag(input, "all").length, 3);
});

test("mergeCatalogWithInstalledInstances synthesizes unlisted installed servers and enriches installed flags", () => {
  const catalog: ServerCatalogItem[] = [
    makeServer("cobblemon-1-21-1", { name: "Cobblemon" }),
    makeServer("hypixel-26-2", { name: "Hypixel" }),
  ];

  const installed: InstalledInstanceInfo[] = [
    {
      instanceId: "cobblemon-1-21-1",
      serverName: "Cobblemon",
      serverAddress: "play.cobble.kr",
      minecraftVersion: "1.21.1",
      loader: "fabric",
      modCount: 40,
      status: "Installed",
      installedAt: 1733400000,
    },
    {
      instanceId: "private-unlisted",
      serverName: "지인 야생 서버",
      serverAddress: "friends.example.com",
      minecraftVersion: "1.21.1",
      loader: "fabric",
      modCount: 8,
      status: "Installed",
      installedAt: 1733400100,
    },
  ];

  const merged = mergeCatalogWithInstalledInstances(catalog, installed);
  assert.equal(merged.catalog.length, 3);
  assert.equal(merged.libraryServers.length, 2);

  const unlisted = merged.libraryServers.find((s) => s.id === "private-unlisted");
  assert.ok(unlisted);
  assert.equal(unlisted.name, "지인 야생 서버");
  assert.equal(unlisted.isInstalledOnly, true);
  assert.equal(unlisted.status, "Installed");

  const enriched = enrichServerPresentation(makeServer("cobblemon-1-21-1"));
  assert.ok((enriched.tags?.length ?? 0) > 0);
  assert.ok(enriched.descriptionMd && enriched.descriptionMd.includes("#"));
});

test("mergeCatalogWithInstalledInstances promotes NotInstalled to Installed and keeps remote UpdateAvailable", () => {
  const installedOf = (id: string): InstalledInstanceInfo => ({
    instanceId: id,
    serverName: id,
    serverAddress: "play.example.com",
    minecraftVersion: "1.21.1",
    loader: "fabric",
    modCount: 1,
    status: "Installed",
    installedAt: 1733400000,
  });

  const merged = mergeCatalogWithInstalledInstances(
    [
      makeServer("srv-promote", { status: "NotInstalled" }),
      makeServer("srv-outdated", { status: "UpdateAvailable" }),
    ],
    [installedOf("srv-promote"), installedOf("srv-outdated")]
  );

  const promote = merged.catalog.find((s) => s.id === "srv-promote");
  const outdated = merged.catalog.find((s) => s.id === "srv-outdated");
  assert.equal(promote?.status, "Installed");
  assert.equal(promote?.isInstalledOnly, false);
  assert.equal(outdated?.status, "UpdateAvailable");
  assert.equal(outdated?.isInstalledOnly, false);
});

test("enrichServerPresentation keeps explicit API values over mock presets", () => {
  const remote = enrichServerPresentation(
    makeServer("cobblemon-1-21-1", {
      serverStatus: "offline",
      livePlayers: null,
      tags: [],
      featured: false,
      discordUrl: null,
      descriptionMd: "# 운영자 소개",
    })
  );
  assert.equal(remote.serverStatus, "offline");
  assert.equal(remote.livePlayers, null);
  assert.deepEqual(remote.tags, []);
  assert.equal(remote.featured, false);
  assert.equal(remote.discordUrl, null);
  assert.equal(remote.descriptionMd, "# 운영자 소개");

  const zero = enrichServerPresentation(
    makeServer("cobblemon-1-21-1", { serverStatus: "online", livePlayers: 0 })
  );
  assert.equal(zero.livePlayers, 0);
});
