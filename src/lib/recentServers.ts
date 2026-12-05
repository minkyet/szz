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
  if (!snapshot.id.trim() || !snapshot.name.trim()) {
    return readRecentServers(storage);
  }
  const existing = readRecentServers(storage);
  const next: RecentServerSnapshot[] = [
    {
      id: snapshot.id,
      name: snapshot.name,
      iconUrl: snapshot.iconUrl ?? null,
    },
    ...existing.filter((item) => item.id !== snapshot.id),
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
