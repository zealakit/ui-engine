const DEFAULT_MAX_TEXT_LENGTH = 10_485_760; // 10 MB
const DEFAULT_ALLOWED_SCHEMES = ["http", "https", "mailto", "tel"] as const;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|gif|webp)[;,]/i;
const SCHEME_NAME_RE = /^[a-z][a-z0-9+.-]*$/;

/**
 * Options for {@link readDataTransfer}.
 */
export type ReadDataTransferOptions = {
  /** Extra custom MIME types to read (e.g. `"application/x-zealakit-quill+json"`). */
  customTypes?: readonly string[];
  /** Maximum character length for `html` and `text` strings. Defaults to `10_485_760` (10 MB). */
  maxTextLength?: number;
};

/**
 * Normalized, raw payload extracted from a `DataTransfer` object (`E49`, `NS8`).
 */
export type DataTransferPayload = {
  readonly files: readonly File[];
  readonly text: string;
  readonly html: string;
  readonly uriList: readonly string[];
  readonly custom: Readonly<Record<string, string>>;
  readonly truncated: boolean;
};

/**
 * Options for {@link isSafeUrlScheme}.
 */
export type SafeUrlOptions = {
  /** Allowed URL schemes (case-insensitive). Defaults to `["http", "https", "mailto", "tel"]`. */
  allowedSchemes?: readonly string[];
  /** Whether relative paths (`/path`, `./rel`, `../up`) are allowed. Defaults to `true`. */
  allowRelative?: boolean;
  /** Whether same-document `#anchor` links are allowed. Defaults to `true`. */
  allowHash?: boolean;
  /** Whether `data:image/(png|jpeg|gif|webp)` URLs are allowed. Defaults to `false`. */
  allowDataImage?: boolean;
};

function stripControlAndAsciiSpace(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    out += input[i] ?? "";
  }
  return out;
}

function decodeHtmlEntitiesOnce(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);?/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&colon;/gi, ":");
}

function decodeUriOnce(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    return input;
  }
}

/**
 * Parse a `text/uri-list` payload into non-empty, non-comment URIs (`E49`).
 *
 * @param raw Raw `text/uri-list` string.
 * @returns Array of trimmed URI lines excluding `#` comments and blank lines.
 */
export function parseUriList(raw: string): string[] {
  if (!raw) return [];
  const result: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    result.push(trimmed);
  }
  return result;
}

/**
 * Safely extract raw files, plain text, raw HTML string, URI list, and custom
 * MIME types from a `DataTransfer` object (`E49`, `NS8`).
 *
 * Never parses HTML into the DOM or sanitizes HTML strings.
 *
 * @param dataTransfer The clipboard or drag-and-drop `DataTransfer`, or `null`/`undefined`.
 * @param options Optional `customTypes` and `maxTextLength` cap.
 * @returns Normalized {@link DataTransferPayload}.
 */
export function readDataTransfer(
  dataTransfer: DataTransfer | null | undefined,
  options?: ReadDataTransferOptions,
): DataTransferPayload {
  if (!dataTransfer) {
    return {
      files: [],
      text: "",
      html: "",
      uriList: [],
      custom: Object.create(null) as Record<string, string>,
      truncated: false,
    };
  }

  const maxLen = Math.max(0, options?.maxTextLength ?? DEFAULT_MAX_TEXT_LENGTH);
  const files: File[] = [];
  const seenKeys = new Set<string>();
  const addFile = (file: File): void => {
    const key = `${file.name}\0${file.size}\0${file.lastModified}\0${file.type}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      files.push(file);
    }
  };

  if (dataTransfer.files) {
    for (const file of dataTransfer.files) {
      addFile(file);
    }
  }

  if (dataTransfer.items) {
    for (const item of dataTransfer.items) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) {
        addFile(file);
      }
    }
  }

  let text = dataTransfer.getData("text/plain") || "";
  let html = dataTransfer.getData("text/html") || "";
  let rawUriList = dataTransfer.getData("text/uri-list") || "";
  let truncated = false;

  if (text.length > maxLen) {
    text = text.slice(0, maxLen);
    truncated = true;
  }
  if (html.length > maxLen) {
    html = html.slice(0, maxLen);
    truncated = true;
  }
  if (rawUriList.length > maxLen) {
    rawUriList = rawUriList.slice(0, maxLen);
    truncated = true;
  }

  const uriList = parseUriList(rawUriList);
  const custom = Object.create(null) as Record<string, string>;
  if (options?.customTypes) {
    for (const type of options.customTypes) {
      let value = dataTransfer.getData(type);
      if (value) {
        if (value.length > maxLen) {
          value = value.slice(0, maxLen);
          truncated = true;
        }
        custom[type] = value;
      }
    }
  }

  return { files, text, html, uriList, custom, truncated };
}

/**
 * Validate whether a URL string uses a safe scheme (`E50`, `NS9`).
 *
 * Strips ASCII whitespace and control characters (`\u0000`–`\u0020`, `\u007f`),
 * decodes HTML entities and percent-encoding once, and rejects `javascript:`,
 * `vbscript:`, and non-image `data:` URLs.
 *
 * @param url Candidate URL string.
 * @param options Allowed schemes and relative/hash/data-image flags.
 * @returns `true` if the URL is safe to use in links or media attributes.
 */
export function isSafeUrlScheme(url: string, options?: SafeUrlOptions): boolean {
  const cleaned = stripControlAndAsciiSpace(
    decodeUriOnce(decodeHtmlEntitiesOnce(stripControlAndAsciiSpace(url))),
  );
  if (!cleaned) return false;

  if (cleaned.startsWith("#")) {
    return options?.allowHash ?? true;
  }
  if (
    cleaned.startsWith("//") ||
    cleaned.startsWith("/\\") ||
    cleaned.startsWith("\\/") ||
    cleaned.startsWith("\\\\")
  ) {
    return false;
  }
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) {
    return options?.allowRelative ?? true;
  }

  const colonIdx = cleaned.indexOf(":");
  if (colonIdx === -1) {
    return options?.allowRelative ?? true;
  }

  const scheme = cleaned.slice(0, colonIdx).toLowerCase();
  if (!SCHEME_NAME_RE.test(scheme)) {
    return options?.allowRelative ?? true;
  }

  if (scheme === "data") {
    if (options?.allowDataImage === true) {
      return DATA_IMAGE_RE.test(cleaned);
    }
    return false;
  }

  const allowed = options?.allowedSchemes ?? DEFAULT_ALLOWED_SCHEMES;
  return allowed.some((entry) => entry.toLowerCase() === scheme);
}
