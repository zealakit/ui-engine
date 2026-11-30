import { getGlobalState } from "./global-state.js";

/**
 * One CSS property saved exactly as it was: value plus priority.
 *
 * `priority` is `"important"` or `""`; both come from the CSSOM so a locked
 * page restores `!important` declarations and empty values without guessing.
 */
export type SavedProperty = {
  value: string;
  priority: string;
};

/** The two properties the scroll lock touches on `documentElement`. */
export type SavedScrollLockStyles = {
  overflow: SavedProperty;
  paddingRight: SavedProperty;
};

/**
 * Scroll lock state, protocol v1 (spec §3 rule 2, §6).
 *
 * `count` is the number of active locks on the page, shared by every engine
 * copy. `saved` holds the pre-lock inline values only while `count > 0`.
 */
export type ScrollLockState = {
  count: number;
  saved: SavedScrollLockStyles | null;
};

/** Create an empty state; used as the `getGlobalState` factory. */
export function createScrollLockState(): ScrollLockState {
  return { count: 0, saved: null };
}

function isSavedProperty(value: unknown): value is SavedProperty {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<SavedProperty>;
  return typeof candidate.value === "string" && typeof candidate.priority === "string";
}

/**
 * Cross-realm shape guard for the `scroll-lock` state (S3).
 *
 * A bad global is replaced rather than trusted, so a foreign copy can never
 * make the lock write `NaN` or throw.
 */
function isScrollLockState(state: ScrollLockState): boolean {
  const candidate = state as Partial<ScrollLockState>;

  if (!Number.isInteger(candidate.count) || (candidate.count as number) < 0) {
    return false;
  }

  if (candidate.saved === null) {
    return true;
  }

  if (typeof candidate.saved !== "object" || candidate.saved === null) {
    return false;
  }

  return isSavedProperty(candidate.saved.overflow) && isSavedProperty(candidate.saved.paddingRight);
}

/**
 * Read the page-wide scroll lock state, creating it on first use.
 *
 * SSR-safe: it only touches `globalThis` and holds no DOM references.
 */
export function getScrollLockState(): ScrollLockState {
  return getGlobalState<ScrollLockState>("scroll-lock", createScrollLockState, isScrollLockState);
}
