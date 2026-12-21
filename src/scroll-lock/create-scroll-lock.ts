import type { Cleanup } from "../types/index.js";
import type { SavedProperty, ScrollLockState } from "../internal/scroll-lock.js";
import { getScrollLockState } from "../internal/scroll-lock.js";

const noop: Cleanup = () => {};

/**
 * Reference-counted page scroll lock (§6).
 *
 * Comparison with overlay's `lockBodyScroll`, which is a reference, not code
 * reused here:
 * - overlay locks `documentElement.overflow` **and** `body.overflow`; here only
 *   `documentElement` is locked, which is what spec §6 asks for.
 * - overlay saves raw inline strings from `body`/`html`; here the saved values
 *   are `{ value, priority }` pairs from the CSSOM, so `!important` and empty
 *   declarations restore exactly.
 * - overlay reads the computed padding of `body`; here `documentElement`'s
 *   computed `padding-right` is the base for the scrollbar compensation.
 * - overlay never checks `scrollbar-gutter`; here padding is skipped when the
 *   gutter is `stable`, because the browser already reserved the space.
 * - overlay writes plain style strings; here only `setProperty`/`removeProperty`
 *   (CSSOM, S2).
 *
 * Known limits, deliberately not solved here:
 * - iOS Safari before 16 ignores `overflow: hidden` on the root for touch
 *   scrolling.
 * - Fixed-position elements are not compensated; consumers handle that in CSS.
 *
 * @returns An idempotent cleanup that releases this lock.
 *
 * @example
 * const unlock = createScrollLock();
 * // dialog closed
 * unlock();
 * unlock(); // safe: the count never goes negative
 */
export function createScrollLock(): Cleanup {
  if (typeof document === "undefined") {
    return noop;
  }

  const root = document.documentElement as HTMLElement | null;
  if (root === null) {
    return noop;
  }

  const state = getScrollLockState();
  // Lock first: a throw must not leave a count that no cleanup can release.
  if (state.count === 0) {
    lockPage(root, state);
  }
  state.count += 1;

  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;

    state.count = Math.max(0, state.count - 1);
    if (state.count === 0) {
      unlockPage(root, state);
    }
  };
}

/**
 * Apply the lock. Every read happens before the first write (P3): scrollbar
 * width, computed padding, gutter, and the two saved inline properties.
 */
function lockPage(root: HTMLElement, state: ScrollLockState): void {
  const view = root.ownerDocument.defaultView;

  const clientWidth = root.clientWidth;
  const scrollbarWidth = view === null ? 0 : Math.max(0, view.innerWidth - clientWidth);

  const computed = view === null ? null : view.getComputedStyle(root);
  const paddingRight = computed === null ? 0 : parseCssPixels(computed.paddingRight);
  const gutter = computed === null ? "" : computed.getPropertyValue("scrollbar-gutter");

  state.saved = {
    overflow: readProperty(root.style, "overflow"),
    paddingRight: readProperty(root.style, "padding-right"),
  };

  root.style.setProperty("overflow", "hidden");

  // With `stable` the gutter already reserves the scrollbar space; adding
  // padding would shift the page instead of preventing the jump.
  if (scrollbarWidth > 0 && !gutter.includes("stable")) {
    root.style.setProperty("padding-right", `${paddingRight + scrollbarWidth}px`);
  }
}

/** Restore the saved declarations exactly, or remove what was not there. */
function unlockPage(root: HTMLElement, state: ScrollLockState): void {
  const saved = state.saved;
  state.saved = null;

  if (saved === null) {
    root.style.removeProperty("overflow");
    root.style.removeProperty("padding-right");
    return;
  }

  restoreProperty(root.style, "overflow", saved.overflow);
  restoreProperty(root.style, "padding-right", saved.paddingRight);
}

function readProperty(style: CSSStyleDeclaration, name: string): SavedProperty {
  return {
    value: style.getPropertyValue(name),
    priority: style.getPropertyPriority(name),
  };
}

function restoreProperty(style: CSSStyleDeclaration, name: string, saved: SavedProperty): void {
  if (saved.value === "") {
    style.removeProperty(name);
    return;
  }

  style.setProperty(name, saved.value, saved.priority);
}

function parseCssPixels(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
