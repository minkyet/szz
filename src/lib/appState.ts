import {
  InstanceLifecycleStatus,
  ProgressPayload,
  ServerCatalogItem,
  normalizeStatus,
} from "../types/launcher";
import type { RecentServerSnapshot } from "./recentServers";

const IN_FLIGHT_STATUSES = new Set<InstanceLifecycleStatus>([
  "Installing",
  "Updating",
  "Running",
]);

/**
 * Builds the status map from catalog items while preserving any active
 * Installing / Updating / Running statuses during background refreshes.
 */
export function buildStatusMapPreserveInFlight(
  catalog: readonly ServerCatalogItem[],
  prevStatusMap: Readonly<Record<string, InstanceLifecycleStatus>> = {}
): Record<string, InstanceLifecycleStatus> {
  const next: Record<string, InstanceLifecycleStatus> = {};
  for (const item of catalog) {
    const prev = prevStatusMap[item.id];
    if (prev && IN_FLIGHT_STATUSES.has(prev)) {
      next[item.id] = prev;
    } else {
      next[item.id] = normalizeStatus(item.status);
    }
  }
  return next;
}

export function resolveDetailServer(
  catalog: readonly ServerCatalogItem[],
  routeServerId?: string
): ServerCatalogItem | null {
  if (!routeServerId) {
    return null;
  }
  return catalog.find((item) => item.id === routeServerId) ?? null;
}

/**
 * Resolves the target server for the web launcher install modal without falling
 * back to catalog[0], returning null when removed or switched to whitelist mode.
 */
export function resolveInstallModalTargetServer(
  servers: readonly ServerCatalogItem[],
  deepLinkServerId: string | null
): ServerCatalogItem | null {
  if (!deepLinkServerId) {
    return null;
  }
  const matched = servers.find((item) => item.id === deepLinkServerId);
  if (!matched || matched.whitelistEnabled) {
    return null;
  }
  return matched;
}

export interface DetailOperationProps {
  isOperating: boolean;
  isAnyOperationInFlight: boolean;
  progress: ProgressPayload | null;
}

export function computeServerDetailOperationProps(params: {
  serverId: string;
  operatingServerId: string | null;
  uninstallingServerId?: string | null;
  progress: ProgressPayload | null;
  isDeepLinkPending: boolean;
  deepLinkServerId?: string | null;
}): DetailOperationProps {
  const isTargetOperating = params.operatingServerId === params.serverId;
  const isTargetDeepLinkPending =
    params.isDeepLinkPending && params.deepLinkServerId === params.serverId;
  return {
    isOperating: isTargetOperating || isTargetDeepLinkPending,
    isAnyOperationInFlight:
      params.operatingServerId !== null ||
      Boolean(params.uninstallingServerId) ||
      params.isDeepLinkPending,
    progress: isTargetOperating ? params.progress : null,
  };
}

/**
 * Reconciles accounts.json disk mutations left behind by a stale/cancelled
 * background loopback OAuth attempt: restores the expected active account when
 * non-null and unconditionally resyncs React auth state from disk.
 */
export async function reconcileStaleLoopback(params: {
  resolvedProfileId: string;
  expectedAccountId: string | null;
  switchAccount: (accountId: string) => Promise<void>;
  refreshAuthState: () => Promise<void>;
}): Promise<void> {
  if (params.expectedAccountId && params.expectedAccountId !== params.resolvedProfileId) {
    try {
      await params.switchAccount(params.expectedAccountId);
    } catch {
      // If the prior account no longer exists on disk, fall through to sync auth state.
    }
  }
  await params.refreshAuthState();
}

export function shouldNavigateHomeAfterUninstall(server: ServerCatalogItem): boolean {
  return Boolean(server.isInstalledOnly);
}

export function resolveCatalogOfflineMode(catalog: readonly ServerCatalogItem[]): boolean {
  return catalog.some((item) => Boolean(item.isOfflineCache));
}

export function buildSidebarLibraryServers(params: {
  isWeb: boolean;
  desktopLibraryServers: readonly ServerCatalogItem[];
  remoteCatalog: readonly ServerCatalogItem[];
  recentSnapshots: readonly RecentServerSnapshot[];
}): ServerCatalogItem[] {
  if (!params.isWeb) {
    return [...params.desktopLibraryServers];
  }

  const catalogById = new Map(params.remoteCatalog.map((item) => [item.id, item]));
  return params.recentSnapshots.map((snap) => {
    const matched = catalogById.get(snap.id);
    if (matched) {
      return matched;
    }
    return {
      id: snap.id,
      name: snap.name,
      manifestPath: "",
      tagline: "",
      iconUrl: snap.iconUrl,
      status: "NotInstalled",
    };
  });
}
