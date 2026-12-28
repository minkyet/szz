export const RECENT_SERVERS_STORAGE_KEY = "szz_recent_servers_v1";
export const MAX_RECENT_STORED = 7;
export const MIN_VISIBLE_RECENT = 5;
export const MAX_VISIBLE_RECENT = 7;

const ITEM_STRIDE_PX = 62;
const ITEM_GAP_PX = 8;
const NAV_VERTICAL_PADDING_PX = 24;

export interface RecentServerSnapshot {
  id: string;
  name: string;
  iconUrl: string | null;
}

export interface StudioRecentEntry extends RecentServerSnapshot {
  /** Position relative to persisted localStorage items (0 = most recent). */
  insertIndex: number;
}

const STUDIO_CHANNEL_ID_PATTERN = /^studio-[0-9a-f]{8}$/;

function isSessionOnlyServerId(id: string): boolean {
  return STUDIO_CHANNEL_ID_PATTERN.test(id);
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage access denied
  }
  return null;
}

function isValidSnapshot(value: unknown): value is RecentServerSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    (candidate.iconUrl === null ||
      candidate.iconUrl === undefined ||
      typeof candidate.iconUrl === "string")
  );
}

export function readRecentServers(
  storage: StorageLike | null = getDefaultStorage()
): RecentServerSnapshot[] {
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(RECENT_SERVERS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(isValidSnapshot)
      .slice(0, MAX_RECENT_STORED)
      .map((item) => ({
        id: item.id,
        name: item.name,
        iconUrl: item.iconUrl ?? null,
      }));
  } catch {
    return [];
  }
}

export function recordRecentServer(
  snapshot: RecentServerSnapshot,
  storage: StorageLike | null = getDefaultStorage()
): RecentServerSnapshot[] {
  const existing = readRecentServers(storage);
  if (!snapshot.id.trim() || !snapshot.name.trim() || isSessionOnlyServerId(snapshot.id)) {
    return existing;
  }
  const next: RecentServerSnapshot[] = [
    {
      id: snapshot.id,
      name: snapshot.name,
      iconUrl: snapshot.iconUrl ?? null,
    },
    ...existing.filter((item) => item.id !== snapshot.id && !isSessionOnlyServerId(item.id)),
  ].slice(0, MAX_RECENT_STORED);

  if (storage) {
    try {
      storage.setItem(RECENT_SERVERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Quota or privacy-mode storage failure
    }
  }
  return next;
}

/**
 * Updates the relative LRU slot of the in-memory studio recent entry when a
 * persisted catalog server is visited.
 */
export function advanceStudioRecentPosition(
  studioEntry: StudioRecentEntry | null,
  previousPersisted: readonly RecentServerSnapshot[],
  visitedPersistedId: string
): StudioRecentEntry | null {
  if (!studioEntry || isSessionOnlyServerId(visitedPersistedId)) {
    return studioEntry;
  }
  const prevIndex = previousPersisted.findIndex((item) => item.id === visitedPersistedId);
  if (prevIndex === -1 || prevIndex >= studioEntry.insertIndex) {
    return {
      ...studioEntry,
      insertIndex: Math.min(MAX_RECENT_STORED, studioEntry.insertIndex + 1),
    };
  }
  return studioEntry;
}

/**
 * Combines persisted localStorage recents with the optional in-memory studio channel
 * entry without persisting session IDs or blob URLs.
 */
export function mergeRecentServersWithSession(
  persisted: readonly RecentServerSnapshot[],
  studioEntry: StudioRecentEntry | null
): RecentServerSnapshot[] {
  const filtered = persisted.filter((item) => !isSessionOnlyServerId(item.id));
  if (!studioEntry) {
    return filtered.slice(0, MAX_RECENT_STORED);
  }
  const withoutDuplicate = filtered.filter((item) => item.id !== studioEntry.id);
  const clampedIndex = Math.max(0, Math.min(withoutDuplicate.length, studioEntry.insertIndex));
  const merged = [
    ...withoutDuplicate.slice(0, clampedIndex),
    {
      id: studioEntry.id,
      name: studioEntry.name,
      iconUrl: studioEntry.iconUrl,
    },
    ...withoutDuplicate.slice(clampedIndex),
  ];
  return merged.slice(0, MAX_RECENT_STORED);
}

/**
 * Computes how many recent server circular icons can fit in the unscrollable web rail slot,
 * clamped between 5 and 7 items without overwriting stored LRU history.
 */
export function computeVisibleRecentCount(availableHeightPx: number): number {
  if (!Number.isFinite(availableHeightPx) || availableHeightPx <= 0) {
    return MIN_VISIBLE_RECENT;
  }
  const usable = availableHeightPx - NAV_VERTICAL_PADDING_PX;
  const count = Math.floor((usable + ITEM_GAP_PX) / ITEM_STRIDE_PX);
  return Math.max(MIN_VISIBLE_RECENT, Math.min(MAX_VISIBLE_RECENT, count));
}
