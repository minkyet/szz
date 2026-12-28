import { STUDIO_COPY } from "../copy/studio";
import type { ExternalLinkItem, ServerCatalogItem } from "../types/launcher";
import { sanitizeExternalHttpsUrl } from "./urlPolicy";

export type StudioVisibility = "private" | "public";

export const ALLOWED_STUDIO_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export const STUDIO_IMAGE_ACCEPT = ALLOWED_STUDIO_IMAGE_MIME_TYPES.join(",");

export const MAX_STUDIO_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_STUDIO_EXTERNAL_LINKS = 3;

const STUDIO_CHANNEL_ID_PREFIX = "studio-";

const STUDIO_CHANNEL_ID_REGEX = /^studio-[0-9a-f]{8}$/;

export interface StudioChannelData {
  id: string;
  name: string;
  serverAddress: string;
  tagline: string;
  tags: string[];
  externalLinks: ExternalLinkItem[];
  whitelistEnabled: boolean;
  whitelistApplyUrl: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  descriptionMd: string;
  visibility: StudioVisibility;
}

export interface StudioSessionState {
  saved: StudioChannelData;
  draft: StudioChannelData;
  blobUrls: ReadonlySet<string>;
}

export type StudioValidationField =
  | "name"
  | "serverAddress"
  | "externalLinks"
  | "whitelistApplyUrl";

export type StudioValidationErrors = Partial<Record<StudioValidationField, string>> & {
  externalLinkErrors?: Record<number, string>;
};

export type StudioTransitionResult =
  | { ok: true; session: StudioSessionState }
  | { ok: false; errors: StudioValidationErrors };

export interface StudioImageFileLike {
  name?: string;
  type: string;
  size: number;
}

export type StudioImageValidationResult =
  | { ok: true }
  | { ok: false; reason: "mime" | "size" };

const ALLOWED_IMAGE_MIME_SET: ReadonlySet<string> = new Set(ALLOWED_STUDIO_IMAGE_MIME_TYPES);

function cloneChannelData(data: StudioChannelData): StudioChannelData {
  return {
    ...data,
    tags: [...data.tags],
    externalLinks: data.externalLinks.map((item) => ({ ...item })),
  };
}

function randomHex8(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  const value = Math.floor(Math.random() * 0xffffffff) >>> 0;
  return value.toString(16).padStart(8, "0");
}

export function isStudioChannelId(serverId?: string | null): boolean {
  return typeof serverId === "string" && STUDIO_CHANNEL_ID_REGEX.test(serverId);
}

export function generateStudioChannelId(existingIds?: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const candidate = `${STUDIO_CHANNEL_ID_PREFIX}${randomHex8()}`;
    if (!existingIds?.has(candidate)) {
      return candidate;
    }
  }
  return `${STUDIO_CHANNEL_ID_PREFIX}${Date.now().toString(16).slice(-8).padStart(8, "0")}`;
}

function createEmptyStudioChannelData(id: string): StudioChannelData {
  return {
    id,
    name: "",
    serverAddress: "",
    tagline: "",
    tags: [],
    externalLinks: [],
    whitelistEnabled: false,
    whitelistApplyUrl: "",
    iconUrl: null,
    bannerUrl: null,
    descriptionMd: "",
    visibility: "private",
  };
}

export function createInitialStudioSession(
  id: string = generateStudioChannelId()
): StudioSessionState {
  const initial = createEmptyStudioChannelData(id);
  return {
    saved: cloneChannelData(initial),
    draft: cloneChannelData(initial),
    blobUrls: new Set<string>(),
  };
}

export function isStudioDraftDirty(session: StudioSessionState): boolean {
  const { draft, saved } = session;
  if (
    draft.name !== saved.name ||
    draft.serverAddress !== saved.serverAddress ||
    draft.tagline !== saved.tagline ||
    draft.whitelistEnabled !== saved.whitelistEnabled ||
    draft.whitelistApplyUrl !== saved.whitelistApplyUrl ||
    draft.iconUrl !== saved.iconUrl ||
    draft.bannerUrl !== saved.bannerUrl ||
    draft.descriptionMd !== saved.descriptionMd ||
    draft.tags.length !== saved.tags.length ||
    draft.externalLinks.length !== saved.externalLinks.length
  ) {
    return true;
  }
  for (let i = 0; i < draft.tags.length; i += 1) {
    if (draft.tags[i] !== saved.tags[i]) {
      return true;
    }
  }
  for (let i = 0; i < draft.externalLinks.length; i += 1) {
    if (
      draft.externalLinks[i].label !== saved.externalLinks[i].label ||
      draft.externalLinks[i].url !== saved.externalLinks[i].url
    ) {
      return true;
    }
  }
  return false;
}

export function revertStudioDraft(session: StudioSessionState): StudioSessionState {
  return {
    ...session,
    draft: cloneChannelData(session.saved),
  };
}

/**
 * Validates studio channel fields according to target visibility:
 * - Optional external links must be valid https:// URLs when provided.
 * - Whitelist mode always requires a valid https:// application URL.
 * - Public saving or publishing additionally requires non-empty name and serverAddress.
 */
export function validateStudioChannel(
  data: StudioChannelData,
  targetVisibility: StudioVisibility
): StudioValidationErrors {
  const errors: StudioValidationErrors = {};

  if (targetVisibility === "public") {
    if (!data.name.trim()) {
      errors.name = STUDIO_COPY.validation.name;
    }
    if (!data.serverAddress.trim()) {
      errors.serverAddress = STUDIO_COPY.validation.serverAddress;
    }
  }

  if (data.externalLinks.length > MAX_STUDIO_EXTERNAL_LINKS) {
    errors.externalLinks = STUDIO_COPY.validation.externalLinksLimit;
  }

  const externalLinkErrors: Record<number, string> = {};
  data.externalLinks.forEach((item, index) => {
    const trimmedLabel = item.label.trim();
    const trimmedUrl = item.url.trim();
    if (!trimmedLabel && !trimmedUrl) {
      return;
    }
    if (!trimmedUrl || !sanitizeExternalHttpsUrl(trimmedUrl)) {
      externalLinkErrors[index] = STUDIO_COPY.validation.externalLinkUrl;
    }
  });
  if (Object.keys(externalLinkErrors).length > 0) {
    errors.externalLinks = errors.externalLinks ?? STUDIO_COPY.validation.externalLinkUrl;
    errors.externalLinkErrors = externalLinkErrors;
  }

  if (data.whitelistEnabled) {
    if (!data.whitelistApplyUrl.trim() || !sanitizeExternalHttpsUrl(data.whitelistApplyUrl)) {
      errors.whitelistApplyUrl = STUDIO_COPY.validation.whitelistApplyUrl;
    }
  }

  return errors;
}

function commitStudioDraft(
  session: StudioSessionState,
  targetVisibility: StudioVisibility
): StudioTransitionResult {
  const errors = validateStudioChannel(session.draft, targetVisibility);
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  const nextSaved = cloneChannelData({
    ...session.draft,
    visibility: targetVisibility,
  });
  return {
    ok: true,
    session: {
      ...session,
      saved: nextSaved,
      draft: cloneChannelData(nextSaved),
    },
  };
}

export function saveStudioDraft(session: StudioSessionState): StudioTransitionResult {
  return commitStudioDraft(session, session.saved.visibility);
}

export function publishStudioChannel(session: StudioSessionState): StudioTransitionResult {
  return commitStudioDraft(session, "public");
}

export function unpublishStudioChannel(session: StudioSessionState): StudioSessionState {
  return {
    ...session,
    saved: cloneChannelData({
      ...session.saved,
      visibility: "private",
    }),
    draft: cloneChannelData({
      ...session.draft,
      visibility: "private",
    }),
  };
}

export function registerStudioBlobUrl(
  session: StudioSessionState,
  blobUrl: string
): StudioSessionState {
  if (!blobUrl || !blobUrl.startsWith("blob:")) {
    return session;
  }
  if (session.blobUrls.has(blobUrl)) {
    return session;
  }
  const nextSet = new Set(session.blobUrls);
  nextSet.add(blobUrl);
  return {
    ...session,
    blobUrls: nextSet,
  };
}

export function collectStudioBlobUrlsForCleanup(
  session: StudioSessionState | null | undefined
): string[] {
  return session ? Array.from(session.blobUrls) : [];
}

export function validateStudioImageFile(
  file: StudioImageFileLike
): StudioImageValidationResult {
  const normalizedMime = (file.type || "").trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_SET.has(normalizedMime)) {
    return { ok: false, reason: "mime" };
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_STUDIO_IMAGE_BYTES) {
    return { ok: false, reason: "size" };
  }
  return { ok: true };
}

export function studioChannelToCatalogItem(data: StudioChannelData): ServerCatalogItem {
  const trimmedName = data.name.trim();
  const trimmedAddress = data.serverAddress.trim();
  return {
    id: data.id,
    name: trimmedName,
    manifestPath: "",
    manifest: {
      serverId: data.id,
      name: trimmedName,
      serverAddress: trimmedAddress,
      minecraftVersion: "",
      loader: {
        type: "vanilla",
        version: "",
      },
      manifestVersion: 1,
      mods: [],
    },
    tagline: data.tagline.trim(),
    status: "NotInstalled",
    tags: [...data.tags],
    livePlayers: null,
    maxPlayers: null,
    serverStatus: "unknown",
    featured: false,
    iconUrl: data.iconUrl,
    bannerUrl: data.bannerUrl,
    descriptionMd: data.descriptionMd,
    discordUrl: null,
    websiteUrl: null,
    externalLinks: data.externalLinks
      .slice(0, MAX_STUDIO_EXTERNAL_LINKS)
      .flatMap((item) => {
        const safeUrl = sanitizeExternalHttpsUrl(item.url);
        if (!safeUrl) return [];
        return [{ label: item.label.trim(), url: safeUrl }];
      }),
    whitelistEnabled: data.whitelistEnabled,
    whitelistApplyUrl: data.whitelistEnabled
      ? sanitizeExternalHttpsUrl(data.whitelistApplyUrl)
      : null,
  };
}

export function mergeCatalogWithStudioChannel(
  remoteCatalog: readonly ServerCatalogItem[],
  savedChannel: StudioChannelData | null | undefined
): ServerCatalogItem[] {
  if (!savedChannel || savedChannel.visibility !== "public") {
    return [...remoteCatalog];
  }
  const filtered = remoteCatalog.filter((item) => item.id !== savedChannel.id);
  return [...filtered, studioChannelToCatalogItem(savedChannel)];
}
