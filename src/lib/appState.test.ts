import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStatusMapPreserveInFlight,
  computeServerDetailOperationProps,
  resolveDetailServer,
  shouldNavigateHomeAfterUninstall,
  buildSidebarLibraryServers,
  resolveCatalogOfflineMode,
} from "./appState";
import type { ServerCatalogItem } from "../types/launcher";

const makeServer = (id: string, overrides: Partial<ServerCatalogItem> = {}): ServerCatalogItem => ({
  id,
  name: id,
  manifestPath: `/fixtures/${id}.json`,
  tagline: "",
  status: "NotInstalled",
  ...overrides,
});

test("computeServerDetailOperationProps isolates operatingServerId and progress to the target server", () => {
  const progress = {
    step: "syncingMods" as const,
    stepNumber: 3,
    totalSteps: 6,
    message: "Syncing",
    percentage: 50,
  };

  const activeProps = computeServerDetailOperationProps({
    serverId: "server-a",
    operatingServerId: "server-a",
    progress,
    isDeepLinkPending: false,
  });
  assert.equal(activeProps.isOperating, true);
  assert.equal(activeProps.isAnyOperationInFlight, true);
  assert.deepEqual(activeProps.progress, progress);

  const otherServerProps = computeServerDetailOperationProps({
    serverId: "server-b",
    operatingServerId: "server-a",
    progress,
    isDeepLinkPending: false,
  });
  assert.equal(otherServerProps.isOperating, false);
  assert.equal(otherServerProps.isAnyOperationInFlight, true);
  assert.equal(otherServerProps.progress, null);
});

test("buildStatusMapPreserveInFlight preserves Installing, Updating, and Running states across catalog refreshes", () => {
  const catalog = [
    makeServer("srv-installing", { status: "NotInstalled" }),
    makeServer("srv-updating", { status: "UpdateAvailable" }),
    makeServer("srv-running", { status: "Installed" }),
    makeServer("srv-normal", { status: "Installed" }),
  ];

  const prev = {
    "srv-installing": "Installing" as const,
    "srv-updating": "Updating" as const,
    "srv-running": "Running" as const,
    "srv-normal": "NotInstalled" as const,
  };

  const next = buildStatusMapPreserveInFlight(catalog, prev);
  assert.equal(next["srv-installing"], "Installing");
  assert.equal(next["srv-updating"], "Updating");
  assert.equal(next["srv-running"], "Running");
  assert.equal(next["srv-normal"], "Installed");
});

test("resolveDetailServer returns null for missing ids and never defaults to catalog[0]", () => {
  const catalog = [makeServer("cobblemon"), makeServer("hypixel")];
  assert.equal(resolveDetailServer(catalog, undefined), null);
  assert.equal(resolveDetailServer(catalog, "missing"), null);
  assert.equal(resolveDetailServer(catalog, "hypixel")?.id, "hypixel");
});

test("shouldNavigateHomeAfterUninstall returns true only for unlisted installed-only servers", () => {
  assert.equal(shouldNavigateHomeAfterUninstall(makeServer("listed", { isInstalledOnly: false })), false);
  assert.equal(shouldNavigateHomeAfterUninstall(makeServer("unlisted", { isInstalledOnly: true })), true);
});

test("buildSidebarLibraryServers selects desktop installed list vs web recent snapshots and resolveCatalogOfflineMode inspects catalog", () => {
  const desktopInstalled = [makeServer("installed-1", { status: "Installed" })];
  const remoteCatalog = [
    makeServer("cobblemon", { name: "Cobblemon Official", isOfflineCache: true }),
    makeServer("hypixel", { name: "Hypixel" }),
  ];

  assert.equal(resolveCatalogOfflineMode(remoteCatalog), true);
  assert.equal(resolveCatalogOfflineMode([makeServer("hypixel")]), false);

  assert.deepEqual(
    buildSidebarLibraryServers({
      isWeb: false,
      desktopLibraryServers: desktopInstalled,
      remoteCatalog,
      recentSnapshots: [],
    }).map((s) => s.id),
    ["installed-1"]
  );

  const webRecent = buildSidebarLibraryServers({
    isWeb: true,
    desktopLibraryServers: [],
    remoteCatalog,
    recentSnapshots: [{ id: "cobblemon", name: "Cobblemon", iconUrl: null }],
  });
  assert.equal(webRecent.length, 1);
  assert.equal(webRecent[0].name, "Cobblemon Official");
});
