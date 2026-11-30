import { isImeComposing } from "../internal/index.js";

/** Element mode: every item is rendered (the original API). */
export type TypeaheadItemOptions = {
  /** Returns the items to search, in visual order. */
  items: () => readonly HTMLElement[];
  /** Text used for matching. Defaults to the trimmed `textContent`. */
  getText?: (item: HTMLElement) => string;
  /** Index of the currently active item (or `-1` when there is none). */
  getActiveIndex: () => number;
  /** Called with the matched item and its index in `items()`. */
  onMatch: (item: HTMLElement, index: number) => void;
  /** How long the query survives without a key, in milliseconds. Defaults to `500`. */
  timeout?: number;
  /**
   * Whether an item can match. Defaults to `aria-disabled="true"` or a
   * `disabled` attribute.
   */
  isDisabled?: (item: HTMLElement) => boolean;
  count?: never;
  getTextAt?: never;
  isDisabledAt?: never;
};

/**
 * Index mode: a virtualized collection. Text comes from the data, so unrendered
 * items still match (E29).
 */
export type TypeaheadIndexOptions = {
  /** Number of logical items. */
  count: () => number;
  /** Text for a logical index; called for the items the search reaches. */
  getTextAt: (index: number) => string;
  /** Index of the currently active item (or `-1` when there is none). */
  getActiveIndex: () => number;
  /**
   * Called with the matched logical index. `item` is `null` in index mode
   * because the element may not be rendered yet; render and focus it yourself.
   */
  onMatch: (item: HTMLElement | null, index: number) => void;
  /** How long the query survives without a key, in milliseconds. Defaults to `500`. */
  timeout?: number;
  /** Whether a logical item can match. Defaults to `false` (nothing known). */
  isDisabledAt?: (index: number) => boolean;
  items?: never;
  getText?: never;
  isDisabled?: never;
};

/**
 * Options for {@link createTypeahead}.
 *
 * Exactly one mode is accepted: `items` **or** `count` + `getTextAt`
 * (`exactOptionalPropertyTypes` rejects mixing them).
 */
export type TypeaheadOptions = TypeaheadItemOptions | TypeaheadIndexOptions;

/**
 * A stateless typeahead controller.
 */
export type TypeaheadHandle = {
  /**
   * Feed a `keydown` event. Returns `true` when the key was consumed (the
   * caller should call `preventDefault()`), `false` to let the key through.
   */
  handleKeyDown(event: KeyboardEvent): boolean;
  /** Clear the query and its pending timer. */
  reset(): void;
  /** Clear the query and timer; later key events are ignored. */
  destroy(): void;
};

const COMBINING_MARKS = /\p{M}/gu;

/** Printable ASCII, the fast path for typeahead text. */
const ASCII_ONLY = /^[\u0020-\u007e]*$/;

/**
 * Whether a logical item's first character can still match `first`.
 *
 * Normalizing a long collection for every key press is too expensive, so the
 * first character is compared cheaply and only survivors are normalized fully.
 *
 * @param text The item's raw text.
 * @param first The first character of the normalized query ("" means match all).
 * @param asciiOnly Whether the query is plain ASCII.
 */
function firstCharMayMatch(
  text: string,
  first: string,
  asciiOnly: boolean,
  firstCode: number,
): boolean {
  if (first === "") {
    return true;
  }
  const code = text.charCodeAt(0);
  if (Number.isNaN(code)) {
    return false;
  }
  // ASCII fast path: compare code units, no string allocation per item.
  if (asciiOnly && code >= 0x20 && code <= 0x7e) {
    const lower = code >= 65 && code <= 90 ? code + 32 : code;
    return lower === firstCode;
  }
  return normalize(text.charAt(0)) === first;
}

/**
 * Case- and accent-insensitive normalization, including Vietnamese `đ`.
 *
 * `NFD` + combining-mark removal handles every tone mark; `đ` has no
 * decomposition, so it is mapped separately (D10-style default: no consumer
 * needs accent-sensitive matching yet).
 */
function normalize(text: string): string {
  return text.normalize("NFD").replace(COMBINING_MARKS, "").toLocaleLowerCase().replace(/đ/g, "d");
}

function defaultIsDisabled(item: HTMLElement): boolean {
  return item.getAttribute("aria-disabled") === "true" || item.hasAttribute("disabled");
}

/**
 * Type-to-find over a list of items, reset after a pause.
 *
 * The helper attaches no listeners: the caller owns the `keydown` handler and
 * passes the event to {@link TypeaheadHandle.handleKeyDown}, so it works with
 * {@link createRovingFocus} (moving focus) or an `aria-activedescendant`
 * pattern (calling `onMatch` to move the active descendant).
 *
 * Matching is case- and accent-insensitive (`"dau"` matches `"Đậu"`, `"viet"`
 * matches `"Việt Nam"`). Search starts after the active item and wraps; a
 * repeated single character cycles through items that start with it. Space
 * continues a query but does not start one, so it still activates items.
 * Disabled items never match, and IME composition keys are ignored (E2).
 *
 * Only one timer exists while a query is live (P1).
 *
 * @param options Items, text extraction, the active index, and the match handler.
 * @returns The typeahead handle.
 *
 * @example
 * const typeahead = createTypeahead({
 *   items: () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')],
 *   getActiveIndex: () => items.indexOf(document.activeElement as HTMLElement),
 *   onMatch: (item) => item.focus(),
 * });
 *
 * menu.addEventListener("keydown", (event) => {
 *   if (typeahead.handleKeyDown(event)) event.preventDefault();
 * });
 */
export function createTypeahead(options: TypeaheadOptions): TypeaheadHandle {
  const timeout = options.timeout ?? 500;
  const indexMode = typeof (options as TypeaheadIndexOptions).count === "function";

  let query = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const reset = (): void => {
    clearTimer();
    query = "";
  };

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (destroyed || event.defaultPrevented || isImeComposing(event)) {
      return false;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    if (event.key.length !== 1) {
      return false;
    }
    // Space only continues an existing query; otherwise it activates an item.
    if (event.key === " " && query === "") {
      return false;
    }

    query += normalize(event.key);
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      query = "";
    }, timeout);

    const repeated = query.length > 1 && [...query].every((char) => char === query[0]);
    const needle = repeated ? (query[0] ?? "") : query;
    const activeIndex = options.getActiveIndex();

    if (indexMode) {
      const indexOptions = options as TypeaheadIndexOptions;
      // E29: search the logical collection from `activeIndex + 1`, wrap once,
      // and never look at more than `count` items for one key press.
      const total = indexOptions.count();
      if (total === 0) {
        return true;
      }
      const start = activeIndex >= 0 ? (activeIndex + 1) % total : 0;
      const first = needle.charAt(0);
      const firstCode = first.charCodeAt(0);
      const asciiOnly = ASCII_ONLY.test(needle);
      for (let step = 0; step < total; step += 1) {
        const index = (start + step) % total;
        if (indexOptions.isDisabledAt?.(index) === true) {
          continue;
        }
        const text = indexOptions.getTextAt(index);
        // Cheap rejection first: a full NFD normalize of every item in a
        // 100k-node tree is far too slow for a key press (NP11).
        if (!firstCharMayMatch(text, first, asciiOnly, firstCode)) {
          continue;
        }
        const normalized = normalize(text).trim();
        if (normalized !== "" && normalized.startsWith(needle)) {
          indexOptions.onMatch(null, index);
          return true;
        }
      }
      return true;
    }

    const itemOptions = options as TypeaheadItemOptions;
    const items = itemOptions.items();
    const isDisabled = itemOptions.isDisabled ?? defaultIsDisabled;
    const candidates = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.isConnected && !isDisabled(item));

    if (candidates.length === 0) {
      return true;
    }

    const getText = itemOptions.getText ?? ((item: HTMLElement) => item.textContent?.trim() ?? "");

    // Start after the active item, wrapping around the enabled candidates.
    const after = activeIndex >= 0 ? candidates.findIndex(({ index }) => index > activeIndex) : 0;
    const start = after === -1 ? 0 : after;

    // Normalize each examined item at most once per key press.
    const textCache = new Map<HTMLElement, string>();
    const textOf = (item: HTMLElement): string => {
      const cached = textCache.get(item);
      if (cached !== undefined) {
        return cached;
      }
      const text = normalize(getText(item)).trim();
      textCache.set(item, text);
      return text;
    };

    for (let step = 0; step < candidates.length; step += 1) {
      const candidate = candidates[(start + step) % candidates.length];
      if (candidate === undefined) {
        continue;
      }
      const text = textOf(candidate.item);
      if (text !== "" && text.startsWith(needle)) {
        itemOptions.onMatch(candidate.item, candidate.index);
        return true;
      }
    }

    // A printable key that extends the query is still consumed, even with no
    // match: the caller should not treat it as an activation key.
    return true;
  };

  return {
    handleKeyDown,
    reset,
    destroy() {
      destroyed = true;
      reset();
    },
  };
}
