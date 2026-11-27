import { isImeComposing } from "./composition-guard.js";

/**
 * Normalized representation of a keyboard shortcut binding (`D33`).
 */
export type ParsedShortcut = {
  /** Platform primary modifier (`Cmd` on macOS, `Ctrl` elsewhere). */
  readonly mod: boolean;
  /** Explicit `Control` key requirement. */
  readonly ctrl: boolean;
  /** Explicit `Meta` / `Command` / `Win` key requirement. */
  readonly meta: boolean;
  /** `Alt` / `Option` key requirement. */
  readonly alt: boolean;
  /** `Shift` key requirement. */
  readonly shift: boolean;
  /** Normalized lowercase key token (e.g. `"b"`, `"enter"`, `"f8"`, `"1"`). */
  readonly key: string;
};

/**
 * Options for {@link matchShortcut}.
 */
export type MatchShortcutOptions = {
  /**
   * Override platform detection (`"mac"` vs `"other"`).
   * Defaults to `"other"` when `navigator` is absent (SSR-safe).
   */
  platform?: "mac" | "other";
};

const CODE_FALLBACKS: Record<string, string> = {
  Digit0: "0",
  Digit1: "1",
  Digit2: "2",
  Digit3: "3",
  Digit4: "4",
  Digit5: "5",
  Digit6: "6",
  Digit7: "7",
  Digit8: "8",
  Digit9: "9",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
};

function detectPlatform(override?: "mac" | "other"): "mac" | "other" {
  if (override) return override;
  if (typeof navigator === "undefined") return "other";
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform) ? "mac" : "other";
}

function normalizeKeyToken(token: string): string {
  const lower = token.trim().toLowerCase();
  if (lower === "esc") return "escape";
  if (lower === "space" || lower === "spacebar") return " ";
  return lower;
}

/**
 * Parse a shortcut string such as `"Mod-Shift-z"`, `"Alt+F10"`, or `"F8"` into
 * a normalized {@link ParsedShortcut}.
 *
 * @param binding Key combination separated by `-` or `+`.
 * @returns Normalized modifier flags and lowercase key token.
 */
export function parseShortcut(binding: string): ParsedShortcut {
  const parts = binding
    .split(/[-+]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  let mod = false;
  let ctrl = false;
  let meta = false;
  let alt = false;
  let shift = false;
  let key = "";

  for (let i = 0; i < parts.length; i += 1) {
    const raw = parts[i] ?? "";
    const lower = raw.toLowerCase();
    const isLast = i === parts.length - 1;
    if (!isLast || parts.length === 1) {
      if (lower === "mod") {
        mod = true;
        continue;
      }
      if (lower === "ctrl" || lower === "control") {
        ctrl = true;
        continue;
      }
      if (lower === "meta" || lower === "cmd" || lower === "command") {
        meta = true;
        continue;
      }
      if (lower === "alt" || lower === "option") {
        alt = true;
        continue;
      }
      if (lower === "shift") {
        shift = true;
        continue;
      }
    }
    key = normalizeKeyToken(raw);
  }

  return { mod, ctrl, meta, alt, shift, key };
}

/**
 * Match a `KeyboardEvent` against a shortcut string or {@link ParsedShortcut} (`E46`).
 *
 * Resolves `Mod` to `metaKey` on macOS or `ctrlKey` elsewhere, falls back to
 * `event.code` for digits and punctuation on non-Latin layouts, ignores
 * Windows/Linux `AltGr` (`ctrlKey && altKey`) for plain-character shortcuts,
 * ignores `"Dead"` keys, and returns `false` during IME composition (`E31`).
 *
 * @param event The `KeyboardEvent` to test.
 * @param binding Shortcut string or pre-parsed {@link ParsedShortcut}.
 * @param options Optional platform override.
 * @returns `true` if the event matches the shortcut.
 */
export function matchShortcut(
  event: KeyboardEvent,
  binding: string | ParsedShortcut,
  options?: MatchShortcutOptions,
): boolean {
  if (isImeComposing(event)) return false;
  if (event.key === "Dead") return false;

  const parsed = typeof binding === "string" ? parseShortcut(binding) : binding;
  if (!parsed.key) return false;

  const platform = detectPlatform(options?.platform);
  const needMeta = parsed.meta || (parsed.mod && platform === "mac");
  const needCtrl = parsed.ctrl || (parsed.mod && platform !== "mac");

  // Windows/Linux AltGr synthesizes ctrlKey + altKey; reject for plain-character bindings.
  const isAltGr = platform !== "mac" && event.ctrlKey && event.altKey && !needCtrl && !parsed.alt;
  if (isAltGr) return false;

  if (event.metaKey !== needMeta) return false;
  if (event.ctrlKey !== needCtrl) return false;
  if (event.altKey !== parsed.alt) return false;
  if (event.shiftKey !== parsed.shift) return false;

  const eventKey = normalizeKeyToken(event.key);
  if (eventKey === parsed.key) return true;

  const fallback = event.code ? CODE_FALLBACKS[event.code] : undefined;
  return fallback !== undefined && fallback === parsed.key;
}
