import test from "node:test";
import assert from "node:assert/strict";
import { DesktopAdapter } from "./desktopAdapter";

test("DesktopAdapter initializes with full native desktop capabilities", () => {
  const adapter = new DesktopAdapter();
  assert.equal(adapter.capabilities.canManageLocalInstances, true);
  assert.equal(adapter.capabilities.canManageAuth, true);
  assert.equal(adapter.capabilities.canConfigureJvm, true);
  assert.equal(adapter.capabilities.canPruneStorage, true);
  assert.equal(adapter.capabilities.canAccessCreatorStudio, false);
});

test("DesktopAdapter declares onDeepLink method", () => {
  const adapter = new DesktopAdapter();
  assert.equal(typeof adapter.onDeepLink, "function");
});

test("DesktopAdapter getServerStatus invokes get_server_status IPC and falls back to unknown on errors", async () => {
  const adapter = new DesktopAdapter();
  const originalWindow = (globalThis as any).window;
  const calls: Array<{ cmd: string; args: unknown }> = [];

  try {
    let mockResult: unknown = { status: "online", livePlayers: 12, maxPlayers: 100 };
    let shouldThrow = false;

    (globalThis as any).window = {
      __TAURI_INTERNALS__: {
        invoke: async (cmd: string, args: unknown) => {
          calls.push({ cmd, args });
          if (shouldThrow) {
            throw new Error("IPC failed");
          }
          return mockResult;
        },
      },
    };

    const online = await adapter.getServerStatus("cobblemon-1-21-1");
    assert.deepEqual(calls[0], {
      cmd: "get_server_status",
      args: { serverId: "cobblemon-1-21-1" },
    });
    assert.deepEqual(online, {
      status: "online",
      playersOnline: 12,
      playersMax: 100,
    });

    mockResult = { status: "offline", livePlayers: null, maxPlayers: null };
    const offline = await adapter.getServerStatus("offline-srv");
    assert.deepEqual(offline, {
      status: "offline",
      playersOnline: null,
      playersMax: null,
    });

    mockResult = { status: "unexpected", livePlayers: null, maxPlayers: null };
    const invalidKind = await adapter.getServerStatus("weird-srv");
    assert.deepEqual(invalidKind, {
      status: "unknown",
      playersOnline: null,
      playersMax: null,
    });

    shouldThrow = true;
    const failed = await adapter.getServerStatus("broken-srv");
    assert.deepEqual(failed, { status: "unknown" });
  } finally {
    (globalThis as any).window = originalWindow;
  }
});

test("DesktopAdapter invokes get_upgrade_required and open_external_url IPC commands", async () => {
  const adapter = new DesktopAdapter();
  const originalWindow = (globalThis as any).window;
  const calls: Array<{ cmd: string; args: unknown }> = [];
  const mockUpgrade = {
    currentVersion: "0.1.0",
    minVersion: "0.3.0",
    downloadUrl: "https://szz.nz/download",
    message: "Upgrade required",
  };

  try {
    (globalThis as any).window = {
      __TAURI_INTERNALS__: {
        invoke: async (cmd: string, args: unknown) => {
          calls.push({ cmd, args });
          if (cmd === "get_upgrade_required") {
            return mockUpgrade;
          }
          return undefined;
        },
      },
    };

    const info = await adapter.getUpgradeRequired();
    assert.deepEqual(info, mockUpgrade);
    await adapter.openExternalUrl("https://szz.nz/download");

    assert.deepEqual(calls, [
      { cmd: "get_upgrade_required", args: {} },
      { cmd: "open_external_url", args: { url: "https://szz.nz/download" } },
    ]);
  } finally {
    (globalThis as any).window = originalWindow;
  }
});

test("DesktopAdapter listInstalledInstances invokes list_installed_instances IPC and returns camelCase items", async () => {
  const adapter = new DesktopAdapter();
  const originalWindow = (globalThis as any).window;
  const calls: Array<{ cmd: string; args: unknown }> = [];
  const mockInstalled = [
    {
      instanceId: "unlisted-modpack",
      serverName: "비공개 서버",
      serverAddress: "play.example.com",
      minecraftVersion: "1.21.1",
      loader: "fabric",
      modCount: 12,
      status: "Installed",
      installedAt: 1733400000,
    },
  ];

  try {
    (globalThis as any).window = {
      __TAURI_INTERNALS__: {
        invoke: async (cmd: string, args: unknown) => {
          calls.push({ cmd, args });
          if (cmd === "list_installed_instances") {
            return mockInstalled;
          }
          return [];
        },
      },
    };

    const list = await adapter.listInstalledInstances();
    assert.deepEqual(calls, [{ cmd: "list_installed_instances", args: {} }]);
    assert.deepEqual(list, mockInstalled);
    assert.equal(list[0].instanceId, "unlisted-modpack");
    assert.equal(list[0].serverName, "비공개 서버");
  } finally {
    (globalThis as any).window = originalWindow;
  }
});
