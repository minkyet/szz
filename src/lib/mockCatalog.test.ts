import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORY_TAGS, buildHomeDiscoveryView } from "./tags";
import { resolveAllowedR2Host, sanitizeR2ImageUrl } from "./urlPolicy";
import {
  getMockCatalogServer,
  getMockCatalogServers,
  getMockManifestStub,
} from "./mockCatalog";

const EXPECTED_IDS = [
  "test-01",
  "test-02",
  "test-03",
  "test-04",
  "test-05",
  "test-06",
  "test-07",
  "test-08",
  "test-09",
  "test-10",
] as const;

const EXPECTED_DETAIL_IMAGE_COUNTS: Record<string, number> = {
  "test-01": 2,
  "test-02": 2,
  "test-03": 1,
  "test-04": 2,
  "test-05": 1,
  "test-06": 2,
  "test-07": 2,
  "test-08": 1,
  "test-09": 1,
  "test-10": 2,
};

test("getMockCatalogServers returns test-01..test-10 exclusively without legacy fixture IDs", () => {
  const servers = getMockCatalogServers();
  assert.equal(servers.length, 10);
  assert.deepEqual(
    servers.map((s) => s.id),
    [...EXPECTED_IDS]
  );
  assert.ok(!servers.some((s) => s.id.includes("cobblemon") || s.id.includes("hypixel") || s.id.includes("skyfactory")));
});

test("buildHomeDiscoveryView places test-01 in spotlight and sorts 9 grid servers descending with offline test-09 last", () => {
  const servers = getMockCatalogServers();
  const { spotlight, gridServers } = buildHomeDiscoveryView(servers, null);

  assert.equal(spotlight?.id, "test-01");
  assert.equal(spotlight?.name, "두루미 서버");
  assert.equal(spotlight?.livePlayers, 148);
  assert.equal(spotlight?.maxPlayers, 200);

  assert.deepEqual(
    gridServers.map((s) => s.id),
    [
      "test-04",
      "test-06",
      "test-10",
      "test-07",
      "test-02",
      "test-08",
      "test-05",
      "test-03",
      "test-09",
    ]
  );

  const test09 = getMockCatalogServer("test-09");
  assert.equal(test09?.serverStatus, "offline");
  assert.equal(test09?.livePlayers, null);
  assert.equal(test09?.maxPlayers, 8);
  assert.equal(test09?.discordUrl, null);
  assert.equal(test09?.websiteUrl, null);
});

test("mock catalog uses valid category tags, allowed R2 URLs, and 1-2 infographic images per server", () => {
  const validSlugs = new Set(CATEGORY_TAGS.map((tag) => tag.slug));
  const allowedHost = resolveAllowedR2Host();
  const servers = getMockCatalogServers();

  let totalInfographics = 0;
  for (const server of servers) {
    assert.ok(server.tags && server.tags.length > 0, `${server.id} must have tags`);
    for (const slug of server.tags) {
      assert.ok(validSlugs.has(slug), `${server.id} uses invalid tag '${slug}'`);
    }

    if (server.discordUrl !== null) {
      assert.equal(server.discordUrl, "https://example.com", `${server.id} mock discordUrl must use example.com`);
    }

    assert.equal(
      sanitizeR2ImageUrl(server.bannerUrl, allowedHost),
      `https://${allowedHost}/servers/${server.id}/banner.webp`
    );
    assert.equal(
      sanitizeR2ImageUrl(server.iconUrl, allowedHost),
      `https://${allowedHost}/servers/${server.id}/icon.webp`
    );

    const md = server.descriptionMd ?? "";
    const imageMatches = [...md.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
    const expectedCount = EXPECTED_DETAIL_IMAGE_COUNTS[server.id];
    assert.equal(
      imageMatches.length,
      expectedCount,
      `${server.id} descriptionMd should contain ${expectedCount} infographic image(s)`
    );
    imageMatches.forEach((imgUrl, index) => {
      assert.equal(
        sanitizeR2ImageUrl(imgUrl, allowedHost),
        `https://${allowedHost}/servers/${server.id}/detail-${index + 1}.webp`
      );
    });
    totalInfographics += imageMatches.length;
  }

  assert.equal(totalInfographics, 16);
});

test("getMockManifestStub resolves test-XX IDs/paths and returns null for unknown servers", () => {
  const stubById = getMockManifestStub("test-01");
  assert.equal(stubById?.serverId, "test-01");
  assert.equal(stubById?.name, "두루미 서버");
  assert.deepEqual(stubById?.mods, []);

  const stubByPath = getMockManifestStub("/servers/test-05.json");
  assert.equal(stubByPath?.serverId, "test-05");
  assert.equal(stubByPath?.loader.type, "vanilla");
  assert.equal(stubByPath?.loader.version, "");

  const stubBySuffix = getMockManifestStub("https://szz.nz/servers/test-03");
  assert.equal(stubBySuffix?.serverId, "test-03");
  assert.equal(stubBySuffix?.loader.type, "vanilla");
  assert.equal(stubBySuffix?.loader.version, "");

  assert.equal(getMockCatalogServer("unknown-server"), null);
  assert.equal(getMockManifestStub("cobblemon-1-21-1"), null);
});
