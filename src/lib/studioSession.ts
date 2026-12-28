import type { ServerCatalogItem } from "../types/launcher";
import { sanitizeExternalHttpsUrl } from "./urlPolicy";

export type StudioVisibility = "private" | "public";

export const ALLOWED_STUDIO_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export const MAX_STUDIO_IMAGE_BYTES = 5 * 1024 * 1024;

export const STUDIO_CHANNEL_ID_PREFIX = "studio-";

const STUDIO_CHANNEL_ID_REGEX = /^studio-[0-9a-f]{8}$/;

export interface StudioChannelData {
  id: string;
  name: string;
  serverAddress: string;
  tagline: string;
  tags: string[];
  discordUrl: string;
  websiteUrl: string;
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
  | "discordUrl"
  | "websiteUrl"
  | "whitelistApplyUrl";

export type StudioValidationErrors = Partial<Record<StudioValidationField, string>>;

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

const VALIDATION_MESSAGES: Record<StudioValidationField, string> = {
  name: "서버 이름을 입력해 주세요.",
  serverAddress: "접속 주소(도메인 또는 IP)를 입력해 주세요.",
  discordUrl: "https://로 시작하는 올바른 디스코드 URL을 입력해 주세요.",
  websiteUrl: "https://로 시작하는 올바른 웹사이트 URL을 입력해 주세요.",
  whitelistApplyUrl: "화이트리스트가 켜져 있으면 https://로 시작하는 신청 링크를 반드시 입력해야 합니다.",
};

function cloneChannelData(data: StudioChannelData): StudioChannelData {
  return {
    ...data,
    tags: [...data.tags],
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

/**
 * Generates an immutable ASCII channel ID namespaced under `studio-<8hex>` so it
 * never collides with mock catalog IDs or presentation presets.
 */
export function generateStudioChannelId(existingIds?: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const candidate = `${STUDIO_CHANNEL_ID_PREFIX}${randomHex8()}`;
    if (!existingIds?.has(candidate)) {
      return candidate;
    }
  }
  return `${STUDIO_CHANNEL_ID_PREFIX}${Date.now().toString(16).slice(-8).padStart(8, "0")}`;
}

export function createEmptyStudioChannelData(id: string): StudioChannelData {
  return {
    id,
    name: "",
    serverAddress: "",
    tagline: "",
    tags: [],
    discordUrl: "",
    websiteUrl: "",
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
    draft.discordUrl !== saved.discordUrl ||
    draft.websiteUrl !== saved.websiteUrl ||
    draft.whitelistEnabled !== saved.whitelistEnabled ||
    draft.whitelistApplyUrl !== saved.whitelistApplyUrl ||
    draft.iconUrl !== saved.iconUrl ||
    draft.bannerUrl !== saved.bannerUrl ||
    draft.descriptionMd !== saved.descriptionMd ||
    draft.tags.length !== saved.tags.length
  ) {
    return true;
  }
  for (let i = 0; i < draft.tags.length; i += 1) {
    if (draft.tags[i] !== saved.tags[i]) {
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
      errors.name = VALIDATION_MESSAGES.name;
    }
    if (!data.serverAddress.trim()) {
      errors.serverAddress = VALIDATION_MESSAGES.serverAddress;
    }
  }

  if (data.discordUrl.trim() && !sanitizeExternalHttpsUrl(data.discordUrl)) {
    errors.discordUrl = VALIDATION_MESSAGES.discordUrl;
  }
  if (data.websiteUrl.trim() && !sanitizeExternalHttpsUrl(data.websiteUrl)) {
    errors.websiteUrl = VALIDATION_MESSAGES.websiteUrl;
  }

  if (data.whitelistEnabled) {
    if (!data.whitelistApplyUrl.trim() || !sanitizeExternalHttpsUrl(data.whitelistApplyUrl)) {
      errors.whitelistApplyUrl = VALIDATION_MESSAGES.whitelistApplyUrl;
    }
  }

  return errors;
}

export function saveStudioDraft(session: StudioSessionState): StudioTransitionResult {
  const targetVisibility = session.saved.visibility;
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

export function publishStudioChannel(session: StudioSessionState): StudioTransitionResult {
  const errors = validateStudioChannel(session.draft, "public");
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  const nextSaved = cloneChannelData({
    ...session.draft,
    visibility: "public",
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

/**
 * Transitions the saved channel back to private without blocking on draft errors,
 * preserving all in-progress draft edits.
 */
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

/**
 * Converts a studio channel snapshot into a ServerCatalogItem with explicit neutral
 * probe fields so enrichServerPresentation does not substitute mock presets.
 */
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
    discordUrl: sanitizeExternalHttpsUrl(data.discordUrl),
    websiteUrl: sanitizeExternalHttpsUrl(data.websiteUrl),
    whitelistEnabled: data.whitelistEnabled,
    whitelistApplyUrl: data.whitelistEnabled
      ? sanitizeExternalHttpsUrl(data.whitelistApplyUrl)
      : null,
  };
}

export function mergeCatalogWithStudioChannel(
  remoteCatalog: readonly ServerCatalogItem[],
  session: StudioSessionState | null | undefined
): ServerCatalogItem[] {
  if (!session || session.saved.visibility !== "public") {
    return [...remoteCatalog];
  }
  const filtered = remoteCatalog.filter((item) => item.id !== session.saved.id);
  return [...filtered, studioChannelToCatalogItem(session.saved)];
}
