export const DEFAULT_R2_PUBLIC_HOST = "cdn.szz.nz";

function readViteR2DomainOverride(): string | undefined {
  try {
    if (typeof import.meta !== "undefined") {
      const env = (import.meta as { env?: Record<string, string | undefined> }).env;
      return env?.VITE_R2_PUBLIC_DOMAIN;
    }
  } catch {
    // Non-Vite test runtime
  }
  return undefined;
}

/**
 * Resolves the trusted R2 CDN hostname for server media and markdown images.
 * Accepts either a bare hostname or a full https:// URL in VITE_R2_PUBLIC_DOMAIN,
 * defaulting to cdn.szz.nz when unset or invalid.
 */
export function resolveAllowedR2Host(rawOverride?: string | null): string {
  const candidate = (rawOverride !== undefined ? rawOverride : readViteR2DomainOverride())?.trim();
  if (!candidate) {
    return DEFAULT_R2_PUBLIC_HOST;
  }

  try {
    const normalized = candidate.includes("://") ? candidate : `https://${candidate}`;
    const parsed = new URL(normalized);
    if (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      parsed.hostname
    ) {
      return parsed.hostname.toLowerCase();
    }
  } catch {
    // Fall back to canonical CDN hostname
  }
  return DEFAULT_R2_PUBLIC_HOST;
}

/**
 * Parses an absolute https:// URL without embedded credentials (user:pass@).
 */
function parseHttpsUrlWithoutUserinfo(rawUrl?: string | null): URL | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username !== "" || parsed.password !== "") {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Allows only https:// URLs hosted strictly on the allowed R2 public hostname.
 * Blocks third-party image hosts (IP tracking), plain http, and credentialed URLs.
 */
export function sanitizeR2ImageUrl(
  rawUrl?: string | null,
  allowedHostOverride?: string | null
): string | null {
  const parsed = parseHttpsUrlWithoutUserinfo(rawUrl);
  if (!parsed) {
    return null;
  }
  const expectedHost = resolveAllowedR2Host(allowedHostOverride);
  if (parsed.hostname.toLowerCase() !== expectedHost) {
    return null;
  }
  return parsed.toString();
}

/**
 * Returns true only when rawUrl is a blob: URL matching an exact member of allowedBlobUrls.
 */
export function isAllowedSessionBlobUrl(
  rawUrl: string | null | undefined,
  allowedBlobUrls?: ReadonlySet<string>
): boolean {
  if (!rawUrl || typeof rawUrl !== "string" || !allowedBlobUrls || allowedBlobUrls.size === 0) {
    return false;
  }
  const trimmed = rawUrl.trim();
  return trimmed.startsWith("blob:") && allowedBlobUrls.has(trimmed);
}

/**
 * Returns the session blob allowlist only when serverId matches the active studio channel ID.
 */
export function resolveServerAllowedBlobUrls(
  serverId: string,
  studioChannelId?: string | null,
  studioBlobUrls?: ReadonlySet<string>
): ReadonlySet<string> | undefined {
  return studioChannelId && serverId === studioChannelId ? studioBlobUrls : undefined;
}

/**
 * Allows exact-match local blob: URLs registered for the active studio session
 * and delegates every other URL strictly to sanitizeR2ImageUrl.
 */
export function sanitizePreviewImageUrl(
  rawUrl?: string | null,
  allowedBlobUrls?: ReadonlySet<string>,
  allowedHostOverride?: string | null
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (isAllowedSessionBlobUrl(trimmed, allowedBlobUrls)) {
    return trimmed;
  }
  return sanitizeR2ImageUrl(trimmed, allowedHostOverride);
}

/**
 * Allows only clean https:// URLs without userinfo for external browser confirmation popups.
 */
export function sanitizeExternalHttpsUrl(rawUrl?: string | null): string | null {
  const parsed = parseHttpsUrlWithoutUserinfo(rawUrl);
  return parsed ? parsed.toString() : null;
}

export function extractUrlDisplayHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname || rawUrl;
  } catch {
    return rawUrl;
  }
}
