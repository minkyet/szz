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
});

test("WebAdapter getCatalog returns bundled fixture servers", async () => {
  const adapter = new WebAdapter();
  const catalog = await adapter.getCatalog();
  assert.ok(catalog.length > 0, "Catalog should contain bundled servers");
  assert.ok(catalog.some((item) => item.id.includes("cobblemon") || item.name.includes("Cobblemon")));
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

test("WebAdapter getServerStatus returns Mock-First online preview payload", async () => {
  const adapter = new WebAdapter();
  const status = await adapter.getServerStatus("cobblemon-1-21-1");
  assert.deepEqual(status, {
    status: "online",
    playersOnline: 24,
    playersMax: 100,
  });
});

test("WebAdapter returns empty installed instances, presentation metadata, and unified play prompt", async () => {
  const adapter = new WebAdapter();
  const installed = await adapter.listInstalledInstances();
  assert.deepEqual(installed, []);

  const catalog = await adapter.getCatalog();
  const cobblemon = catalog.find((item) => item.id === "cobblemon-1-21-1");
  assert.ok(cobblemon, "cobblemon fixture should exist");
  assert.ok((cobblemon.tags?.length ?? 0) > 0, "presentation fallback should supply tags");
  assert.equal(typeof cobblemon.featured, "boolean");
  assert.ok(cobblemon.descriptionMd && cobblemon.descriptionMd.length > 0);

  await assert.rejects(
    async () => {
      await adapter.installInstance({ instanceId: "cobblemon-1-21-1" });
    },
    (err: any) => {
      assert.ok(err instanceof UnsupportedPlatformError);
      assert.ok(err.message.includes("[플레이]"));
      assert.ok(!err.message.includes("szz로 플레이"));
      return true;
    }
  );
});
