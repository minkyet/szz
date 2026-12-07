import type { ServerCatalogItem } from "../types/launcher";

export interface CategoryTagDefinition {
  slug: string;
  label: string;
}

/**
 * Fixed player-facing category tag dictionary mapping English API slugs to Korean display labels.
 */
export const CATEGORY_TAGS: readonly CategoryTagDefinition[] = [
  { slug: "pokemon", label: "포켓몬" },
  { slug: "rpg", label: "RPG" },
  { slug: "tech", label: "기술/모드팩" },
  { slug: "skyblock", label: "스카이블록" },
  { slug: "survival", label: "야생" },
  { slug: "minigames", label: "미니게임" },
  { slug: "pvp", label: "PvP" },
  { slug: "vanilla", label: "바닐라" },
];

const TAG_LABEL_BY_SLUG = new Map<string, string>(
  CATEGORY_TAGS.map((tag) => [tag.slug, tag.label])
);

export function getTagLabel(slug: string): string {
  return TAG_LABEL_BY_SLUG.get(slug) ?? slug;
}

function getSortablePlayerCount(server: ServerCatalogItem): number {
  if (server.serverStatus === "offline") {
    return -1;
  }
  if (typeof server.livePlayers === "number" && Number.isFinite(server.livePlayers)) {
    return server.livePlayers;
  }
  return -1;
}

/**
 * Orders servers by active player count descending, placing offline or unknown counts at the end.
 */
export function sortServersByPlayers(servers: readonly ServerCatalogItem[]): ServerCatalogItem[] {
  return [...servers].sort((a, b) => getSortablePlayerCount(b) - getSortablePlayerCount(a));
}

export function filterServersByTag(
  servers: readonly ServerCatalogItem[],
  activeTag: string | null
): ServerCatalogItem[] {
  if (!activeTag || activeTag === "all") {
    return [...servers];
  }
  return servers.filter((server) => Array.isArray(server.tags) && server.tags.includes(activeTag));
}

export interface HomeDiscoveryView {
  spotlight: ServerCatalogItem | null;
  gridServers: ServerCatalogItem[];
}

/**
 * Derives the Home discovery feed: when unfiltered, surfaces the top featured server in the
 * spotlight slot and deduplicates it from the 4:3 card grid; when filtered by tag, hides spotlight.
 */
export function buildHomeDiscoveryView(
  servers: readonly ServerCatalogItem[],
  activeTag: string | null
): HomeDiscoveryView {
  const sorted = sortServersByPlayers(servers);
  if (activeTag && activeTag !== "all") {
    return {
      spotlight: null,
      gridServers: filterServersByTag(sorted, activeTag),
    };
  }

  const spotlight = sorted.find((server) => server.featured === true) ?? null;
  const gridServers = spotlight
    ? sorted.filter((server) => server.id !== spotlight.id)
    : sorted;

  return { spotlight, gridServers };
}
