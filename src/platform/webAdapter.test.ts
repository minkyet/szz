import test from "node:test";
import assert from "node:assert/strict";
import { WebAdapter } from "./webAdapter";
import { UnsupportedPlatformError } from "./errors";

test("WebAdapter declares correct web sandbox capabilities", () => {
  const adapter = new WebAdapter();
  assert.equal(adapter.capabilities.canManageLocalInstances, false);
  assert.equal(adapter.capabilities.canManageAuth, false);
  assert.equal(adapter.capabilities.canConfigureJvm, false);
  assert.equal(adapter.capabilities.canPruneStorage, false);
  assert.equal(adapter.capabilities.canAccessCreatorStudio, true);
});

test("WebAdapter getCatalog returns test-01..test-10 mock preview servers without legacy fixtures", async () => {
  const adapter = new WebAdapter();
  const catalog = await adapter.getCatalog();
  assert.equal(catalog.length, 10);
  assert.deepEqual(
    catalog.map((item) => item.id),
    [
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
    ]
  );
  assert.ok(!catalog.some((item) => item.id.includes("cobblemon") || item.id.includes("hypixel")));
});

test("WebAdapter getAuthState returns Guest active profile", async () => {
  const adapter = new WebAdapter();
  const auth = await adapter.getAuthState();
  assert.equal(auth.accounts.length, 1);
  assert.equal(auth.active_account?.username, "Guest");
});

test("WebAdapter throws UnsupportedPlatformError for local instance management", async () => {
  const adapter = new WebAdapter();
  await assert.rejects(
    async () => {
      await adapter.installInstance({ instanceId: "inst-1" });
    },
    (err: any) => {
      assert.ok(err instanceof UnsupportedPlatformError);
      assert.equal(err.capability, "canManageLocalInstances");
      assert.equal(err.method, "installInstance");
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await adapter.uninstallInstance("inst-1");
    },
    (err: any) => {
      assert.ok(err instanceof UnsupportedPlatformError);
      assert.equal(err.capability, "canManageLocalInstances");
      assert.equal(err.method, "uninstallInstance");
      return true;
    }
  );
});

test("WebAdapter throws UnsupportedPlatformError for account mutation", async () => {
  const adapter = new WebAdapter();
  await assert.rejects(
    async () => {
      await adapter.createDevAccount("Alice");
    },
    (err: any) => {
      assert.ok(err instanceof UnsupportedPlatformError);
      assert.equal(err.capability, "canManageAuth");
      assert.equal(err.method, "createDevAccount");
      return true;
    }
  );
});

test("WebAdapter play updates window.location.href when window exists", async () => {
  const adapter = new WebAdapter();
  let assignedHref: string | null = null;

  // Mock global window
  const originalWindow = (globalThis as any).window;
  (globalThis as any).window = {
    location: {
      set href(val: string) {
        assignedHref = val;
      },
      get href() {
        return assignedHref || "";
      },
    },
  };

  try {
    await adapter.play("cobblemon-server/v1");
    assert.equal(assignedHref, `szz://launch/${encodeURIComponent("cobblemon-server/v1")}`);
  } finally {
    (globalThis as any).window = originalWindow;
  }
});

test("WebAdapter onDeepLink returns cleanup no-op function", async () => {
  const adapter = new WebAdapter();
  const unsub = await adapter.onDeepLink(() => {});
  assert.equal(typeof unsub, "function");
  unsub();
});

test("WebAdapter getServerStatus mirrors mock catalog status and falls back to unknown", async () => {
  const adapter = new WebAdapter();
  assert.deepEqual(await adapter.getServerStatus("test-01"), {
    status: "online",
    playersOnline: 148,
    playersMax: 200,
  });
  assert.deepEqual(await adapter.getServerStatus("test-09"), {
    status: "offline",
    playersOnline: null,
    playersMax: 8,
  });
  assert.deepEqual(await adapter.getServerStatus("non-existent-server"), {
    status: "unknown",
  });
});

test("WebAdapter loadManifest resolves mock preview stubs and frozen fixture manifests", async () => {
  const adapter = new WebAdapter();
  const mockManifest = await adapter.loadManifest("/servers/test-01.json");
  assert.equal(mockManifest.serverId, "test-01");
  assert.deepEqual(mockManifest.mods, []);

  const frozenManifest = await adapter.loadManifest("cobblemon-1-21-1");
  assert.equal(frozenManifest.serverId, "cobblemon-1-21-1");
});

test("WebAdapter returns empty installed instances, presentation metadata, and unified play prompt", async () => {
  const adapter = new WebAdapter();
  const installed = await adapter.listInstalledInstances();
  assert.deepEqual(installed, []);

  const catalog = await adapter.getCatalog();
  const durumi = catalog.find((item) => item.id === "test-01");
  assert.ok(durumi, "test-01 mock server should exist");
  assert.ok((durumi.tags?.length ?? 0) > 0, "mock catalog should supply tags");
  assert.equal(durumi.featured, true);
  assert.equal(durumi.bannerUrl, "https://cdn.szz.nz/servers/test-01/banner.webp");
  assert.equal(durumi.iconUrl, "https://cdn.szz.nz/servers/test-01/icon.webp");
  assert.ok(durumi.descriptionMd && durumi.descriptionMd.includes("detail-1.webp"));

  await assert.rejects(
    async () => {
      await adapter.installInstance({ instanceId: "test-01" });
    },
    (err: any) => {
      assert.ok(err instanceof UnsupportedPlatformError);
      assert.ok(err.message.includes("[플레이]"));
      assert.ok(!err.message.includes("szz로 플레이"));
      return true;
    }
  );
});
