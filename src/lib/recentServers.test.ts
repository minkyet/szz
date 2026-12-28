import test from "node:test";
import assert from "node:assert/strict";
import {
  RECENT_SERVERS_STORAGE_KEY,
  MAX_RECENT_STORED,
  readRecentServers,
  recordRecentServer,
  advanceStudioRecentPosition,
  mergeRecentServersWithSession,
  computeVisibleRecentCount,
  type StudioRecentEntry,
} from "./recentServers";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

test("recordRecentServer maintains LRU order capped at 7 and promotes revisits without duplicates", () => {
  const storage = createMemoryStorage();

  for (let i = 1; i <= 8; i++) {
    recordRecentServer(
      { id: `srv-${i}`, name: `Server ${i}`, iconUrl: null },
      storage
    );
  }

  let list = readRecentServers(storage);
  assert.equal(list.length, MAX_RECENT_STORED);
  assert.deepEqual(
    list.map((s) => s.id),
    ["srv-8", "srv-7", "srv-6", "srv-5", "srv-4", "srv-3", "srv-2"]
  );

  // Revisit srv-3 moves it to index 0
  recordRecentServer(
    { id: "srv-3", name: "Server 3 Updated", iconUrl: "https://cdn.szz.nz/icon.png" },
    storage
  );
  list = readRecentServers(storage);
  assert.equal(list.length, 7);
  assert.equal(list[0].id, "srv-3");
  assert.equal(list[0].name, "Server 3 Updated");
  assert.equal(list.filter((s) => s.id === "srv-3").length, 1);
});

test("readRecentServers recovers safely from malformed JSON and filters invalid items", () => {
  const storage = createMemoryStorage();
  storage.setItem(RECENT_SERVERS_STORAGE_KEY, "{not valid json");
  assert.deepEqual(readRecentServers(storage), []);

  storage.setItem(
    RECENT_SERVERS_STORAGE_KEY,
    JSON.stringify([
      { id: "valid", name: "Valid Server", iconUrl: null },
      { id: "", name: "Missing Id" },
      null,
      123,
    ])
  );
  const parsed = readRecentServers(storage);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, "valid");
});

test("computeVisibleRecentCount clamps rendered icon count between 5 and 7 based on available height", () => {
  assert.equal(computeVisibleRecentCount(160), 5);
  assert.equal(computeVisibleRecentCount(320), 5);
  assert.equal(computeVisibleRecentCount(412), 6);
  assert.equal(computeVisibleRecentCount(474), 7);
  assert.equal(computeVisibleRecentCount(900), 7);
});

test("session studio recent entries stay out of localStorage, preserve order across mock visits, and disappear when cleared", () => {
  const storage = createMemoryStorage();
  recordRecentServer({ id: "test-01", name: "Test 1", iconUrl: null }, storage);
  recordRecentServer({ id: "test-02", name: "Test 2", iconUrl: null }, storage);

  const afterStudioAttempt = recordRecentServer(
    { id: "studio-a1b2c3d4", name: "My Studio", iconUrl: "blob:https://szz.nz/icon" },
    storage
  );
  assert.deepEqual(
    afterStudioAttempt.map((item) => item.id),
    ["test-02", "test-01"]
  );
  assert.ok(!storage.getItem(RECENT_SERVERS_STORAGE_KEY)?.includes("studio-a1b2c3d4"));
  assert.ok(!storage.getItem(RECENT_SERVERS_STORAGE_KEY)?.includes("blob:"));

  let studioEntry: StudioRecentEntry = {
    id: "studio-a1b2c3d4",
    name: "My Studio",
    iconUrl: "blob:https://szz.nz/icon",
    insertIndex: 0,
  };
  let persisted = readRecentServers(storage);
  assert.deepEqual(
    mergeRecentServersWithSession(persisted, studioEntry).map((item) => item.id),
    ["studio-a1b2c3d4", "test-02", "test-01"]
  );

  // Visiting test-01 jumps ahead of studioEntry
  studioEntry = advanceStudioRecentPosition(studioEntry, persisted, "test-01")!;
  persisted = recordRecentServer({ id: "test-01", name: "Test 1", iconUrl: null }, storage);
  assert.deepEqual(
    mergeRecentServersWithSession(persisted, studioEntry).map((item) => item.id),
    ["test-01", "studio-a1b2c3d4", "test-02"]
  );

  // Revisiting test-01 (already ahead of studio) keeps studio at index 1
  studioEntry = advanceStudioRecentPosition(studioEntry, persisted, "test-01")!;
  persisted = recordRecentServer({ id: "test-01", name: "Test 1", iconUrl: null }, storage);
  assert.deepEqual(
    mergeRecentServersWithSession(persisted, studioEntry).map((item) => item.id),
    ["test-01", "studio-a1b2c3d4", "test-02"]
  );

  // Clearing on unpublish or delete removes studio item immediately
  assert.deepEqual(
    mergeRecentServersWithSession(persisted, null).map((item) => item.id),
    ["test-01", "test-02"]
  );
});
