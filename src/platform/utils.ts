import { isTauri as tauriIsTauri } from "@tauri-apps/api/core";

/**
 * Returns true if the application is executing inside a Tauri webview desktop environment.
 */
export function isTauri(): boolean {
  try {
    if (typeof tauriIsTauri === "function") {
      return tauriIsTauri();
    }
  } catch {
    // Fall back to global object detection if @tauri-apps/api/core is not initialized
  }

  const globalScope = (typeof globalThis !== "undefined"
    ? globalThis
    : typeof window !== "undefined"
    ? window
    : {}) as { isTauri?: boolean; __TAURI_INTERNALS__?: unknown };

  return Boolean(globalScope.isTauri || globalScope.__TAURI_INTERNALS__);
}

export interface ServerStatusFetchGate {
  start(serverId: string): number;
  isLatest(serverId: string, token: number): boolean;
  cancelAll(): void;
}

export function createServerStatusFetchGate(): ServerStatusFetchGate {
  const latestByServer = new Map<string, number>();
  let nextToken = 0;

  return {
    start(serverId: string): number {
      nextToken += 1;
      latestByServer.set(serverId, nextToken);
      return nextToken;
    },
    isLatest(serverId: string, token: number): boolean {
      return token > 0 && latestByServer.get(serverId) === token;
    },
    cancelAll(): void {
      latestByServer.clear();
    },
  };
}
