import { UnsupportedPlatformError } from "../platform/errors";

export type ErrorContext =
  | "catalog"
  | "install"
  | "update"
  | "launch"
  | "play"
  | "uninstall"
  | "authSwitch"
  | "authRemove"
  | "authCreateDev"
  | "loginLoopback"
  | "loginDeviceCode"
  | "settingsSave"
  | "settingsReset"
  | "storageUsage"
  | "storageClean"
  | "externalUrl";

export const ERROR_CONTEXT_MESSAGES: Record<ErrorContext, string> = {
  catalog: "서버 목록을 불러오지 못했습니다.",
  install: "서버 설치에 실패했습니다.",
  update: "서버 업데이트에 실패했습니다.",
  launch: "게임 실행에 실패했습니다.",
  play: "런처 실행 요청을 처리하지 못했습니다.",
  uninstall: "서버 삭제에 실패했습니다.",
  authSwitch: "계정을 전환하지 못했습니다.",
  authRemove: "계정을 삭제하지 못했습니다.",
  authCreateDev: "오프라인 테스트 계정을 만들지 못했습니다.",
  loginLoopback: "브라우저 로그인을 완료하지 못했습니다.",
  loginDeviceCode: "기기 코드 로그인을 완료하지 못했습니다.",
  settingsSave: "환경설정을 저장하지 못했습니다.",
  settingsReset: "환경설정을 초기화하지 못했습니다.",
  storageUsage: "저장 공간 사용량을 조회하지 못했습니다.",
  storageClean: "저장소 캐시를 정리하지 못했습니다.",
  externalUrl: "외부 링크를 열지 못했습니다.",
};

const MAX_ERROR_DETAIL_LENGTH = 120;
const PATH_PLACEHOLDER = "[경로]";
const URL_PLACEHOLDER = "[URL]";
const CREDENTIAL_PLACEHOLDER = "[인증정보]";
const UNSUPPORTED_PLATFORM_DETAIL = "데스크톱 런처 전용 기능입니다.";

const LEADING_ENGLISH_PREFIX_WITH_COLON =
  /^(?:error|failed\s+to[^:]*|cannot\s+(?:update|install|launch|open|load|save|reset|clean|remove|switch|create|refresh|connect|start)[^:]*|installation\s+failed|launch\s+failed|incremental\s+update\s+failed|update\s+failed|play\s+failed|uninstall\s+failed)\s*:\s*/i;

const LEADING_BARE_ENGLISH_FAILURE =
  /^(?:failed\s+to|cannot\s+(?:update|install|launch|open|load|save|reset|clean|remove|switch|create|refresh|connect|start)|installation\s+failed|launch\s+failed|incremental\s+update\s+failed|update\s+failed|play\s+failed|uninstall\s+failed)\b/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Extracts a raw string message from arbitrary thrown values (`Error`, string,
 * `{ message, error }` payloads) without emitting `[object Object]`.
 */
export function extractErrorMessage(err: unknown, depth = 0): string {
  if (err === null || err === undefined || depth > 3) {
    return "";
  }
  if (typeof err === "string") {
    return err;
  }
  if (
    err instanceof UnsupportedPlatformError ||
    (err instanceof Error && err.name === "UnsupportedPlatformError")
  ) {
    return UNSUPPORTED_PLATFORM_DETAIL;
  }
  if (err instanceof Error) {
    return err.message || "";
  }
  if (!isRecord(err)) {
    return typeof err === "number" || typeof err === "boolean" ? String(err) : "";
  }
  if (err.name === "UnsupportedPlatformError") {
    return UNSUPPORTED_PLATFORM_DETAIL;
  }
  return extractErrorMessage(err.message, depth + 1) || extractErrorMessage(err.error, depth + 1);
}

function stripAnsiAndControlChars(input: string): string {
  return input
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, " ")
    .replace(/[\x00-\x1f\x7f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripRawHttpPayloads(input: string): string {
  let text = input.replace(
    /(\b(?:https?\s*)?\d{3}(?:\s+[A-Za-z][A-Za-z -]*)?\)?)\s*[:\-–]?\s*(?:\{[\s\S]*|\[[\s\S]*|<[!a-zA-Z][\s\S]*)$/i,
    "$1"
  );
  text = text.replace(/[:\-–\s]*(?:\{"[\s\S]*|\{'[\s\S]*|\[[\s\S]*\{[\s\S]*)$/, "");
  return text.replace(
    /[:\-–\s]*<(?:!DOCTYPE|html|head|body|title|h1|p|div|pre)\b[\s\S]*$/i,
    ""
  );
}

function redactUrls(input: string): string {
  return input.replace(/\b[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>`[\]()]+/g, URL_PLACEHOLDER);
}

function redactCredentialsAndQueryStrings(input: string): string {
  return input
    .replace(
      /\b(?:(?:access_token|refresh_token|id_token|client_secret|authorization)\s*[:=]\s*(?:bearer\s+)?|bearer(?:\s*[:=]\s*|\s+))[^\s,;]+/gi,
      CREDENTIAL_PLACEHOLDER
    )
    .replace(/\?(?:[a-zA-Z0-9_%-]+=[^\s&"'<>]*(?:&[a-zA-Z0-9_%-]+=[^\s&"'<>]*)*)/g, "");
}

function redactFilePaths(input: string): string {
  return input
    .replace(/\\\\[^\s"'<>|]+(?:\\[^\s"'<>|]+)+/g, PATH_PLACEHOLDER)
    .replace(/[a-zA-Z]:[\\/][^\s"'<>|*?]*/g, PATH_PLACEHOLDER)
    .replace(
      /(?:^|(?<=[\s"'(\[:=]))\/(?:Users|home|var|tmp|private|etc|opt|usr|root|mnt|srv|Volumes|run|proc|sys|Applications|Library|System)(?:\/[^\s"'<>|,;)\]]*)?/gi,
      PATH_PLACEHOLDER
    )
    .replace(/(?:^|(?<=[\s"'(\[:=]))\/[a-zA-Z0-9._-]+(?:\/[^\s"'<>|,;)\]]+)+/g, PATH_PLACEHOLDER);
}

function stripLeadingEnglishPrefixes(input: string): string {
  let text = input.trim();
  for (let i = 0; i < 3; i++) {
    const next = text.replace(LEADING_ENGLISH_PREFIX_WITH_COLON, "").trim();
    if (next === text) break;
    text = next;
  }
  if (LEADING_BARE_ENGLISH_FAILURE.test(text)) {
    return "";
  }
  return text;
}

function truncateErrorDetail(input: string): string {
  if (input.length <= MAX_ERROR_DETAIL_LENGTH) {
    return input;
  }
  return `${input.slice(0, MAX_ERROR_DETAIL_LENGTH - 3).trimEnd()}...`;
}

/**
 * Sanitizes raw error strings by normalizing control characters, removing raw
 * HTTP response dumps, redacting local paths and URLs/tokens, stripping raw
 * English error prefixes, and capping total length.
 */
export function sanitizeErrorDetail(raw: string): string {
  if (!raw) return "";

  let text = stripAnsiAndControlChars(raw);
  if (!text) return "";

  // Strip raw HTTP JSON/HTML bodies before URL/path redaction so body fragments do not leak past the status line.
  text = stripRawHttpPayloads(text);
  text = redactUrls(text);
  text = redactCredentialsAndQueryStrings(text);
  text = redactFilePaths(text);
  text = stripLeadingEnglishPrefixes(text.replace(/\s+/g, " ").trim());

  if (!text) return "";
  return truncateErrorDetail(text);
}

/**
 * Formats an error for user-facing banners and inline alerts in consistent natural Korean
 * without exposing local filesystem paths, URLs/tokens, raw HTTP bodies, or English prefixes.
 */
export function formatLauncherError(context: ErrorContext, err: unknown): string {
  const baseMessage = ERROR_CONTEXT_MESSAGES[context];
  const rawMessage = extractErrorMessage(err);
  const sanitizedDetail = sanitizeErrorDetail(rawMessage);

  if (!sanitizedDetail || sanitizedDetail === baseMessage) {
    return baseMessage;
  }

  return `${baseMessage} (${sanitizedDetail})`;
}
