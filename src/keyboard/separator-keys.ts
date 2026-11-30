import type { Cleanup } from "../types/index.js";
import { isImeComposing } from "./composition-guard.js";
import type { RovingDirection } from "./roving-focus.js";

/**
 * Orientation of a WAI-ARIA Window Splitter (`role="separator"`).
 */
export type SeparatorOrientation = "horizontal" | "vertical";

/**
 * Options for {@link handleSeparatorKey} and {@link createSeparatorKeys}.
 */
export type SeparatorKeysOptions = {
  /** `"horizontal"` responds to `ArrowUp`/`ArrowDown`; `"vertical"` responds to `ArrowLeft`/`ArrowRight`. */
  orientation: SeparatorOrientation;
  /** Read the current numeric position/percentage of the splitter. */
  getValue: () => number;
  /** Minimum value (inclusive). */
  min: number | (() => number);
  /** Maximum value (inclusive). */
  max: number | (() => number);
  /** Increment for arrow keys. Defaults to `1`. */
  step?: number;
  /** Increment for `Shift+Arrow`. Defaults to `step * 5`. */
  largeStep?: number;
  /** Horizontal arrow direction (`"auto"` reads computed `direction`). Defaults to `"auto"`. */
  direction?: RovingDirection;
  /** Called with the clamped next value when a navigation key is handled. */
  onChange: (value: number) => void;
  /** Optional callback invoked when `Enter` toggles collapse/restore. */
  onToggle?: () => void;
};

function resolveBound(bound: number | (() => number)): number {
  return typeof bound === "function" ? bound() : bound;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isRtl(element: HTMLElement | null | undefined, direction: RovingDirection): boolean {
  if (direction === "rtl") return true;
  if (direction === "ltr" || !element) return false;
  if (typeof getComputedStyle === "function") {
    return getComputedStyle(element).direction === "rtl";
  }
  return false;
}

function syncAria(
  element: HTMLElement | null | undefined,
  value: number,
  min: number,
  max: number,
): void {
  if (!element) return;
  element.setAttribute("aria-valuemin", String(min));
  element.setAttribute("aria-valuemax", String(max));
  element.setAttribute("aria-valuenow", String(value));
}

/**
 * Handle a single `keydown` event for a WAI-ARIA Window Splitter (`E47`).
 *
 * Updates `aria-valuemin`/`aria-valuemax`/`aria-valuenow` when `options.element`
 * is provided, ignores IME composition (`E31`), and calls `preventDefault()`
 * only when the key is handled.
 *
 * @param event The `keydown` event.
 * @param options Splitter orientation, bounds, and callbacks.
 * @returns `true` if the key was handled.
 */
export function handleSeparatorKey(
  event: KeyboardEvent,
  options: SeparatorKeysOptions & { element?: HTMLElement | null },
): boolean {
  if (isImeComposing(event)) return false;
  if (event.altKey || event.ctrlKey || event.metaKey) return false;

  const min = resolveBound(options.min);
  const max = resolveBound(options.max);
  const step = options.step ?? 1;
  const largeStep = options.largeStep ?? step * 5;
  const deltaStep = event.shiftKey ? largeStep : step;
  const current = options.getValue();

  let next: number | null = null;

  if (options.orientation === "horizontal") {
    if (event.key === "ArrowUp") next = clamp(current + deltaStep, min, max);
    else if (event.key === "ArrowDown") next = clamp(current - deltaStep, min, max);
  } else {
    const rtl = isRtl(options.element, options.direction ?? "auto");
    if (event.key === "ArrowRight")
      next = clamp(current + (rtl ? -deltaStep : deltaStep), min, max);
    else if (event.key === "ArrowLeft")
      next = clamp(current + (rtl ? deltaStep : -deltaStep), min, max);
  }

  if (next === null) {
    if (event.key === "Home") {
      next = min;
    } else if (event.key === "End") {
      next = max;
    } else if (event.key === "Enter" && options.onToggle) {
      event.preventDefault();
      options.onToggle();
      syncAria(options.element, options.getValue(), min, max);
      return true;
    } else {
      return false;
    }
  }

  event.preventDefault();
  options.onChange(next);
  syncAria(options.element, next, min, max);
  return true;
}

/**
 * Attach WAI-ARIA Window Splitter keyboard handling to a `role="separator"` element (`A.11`, `E47`).
 *
 * Initializes `aria-valuemin`, `aria-valuemax`, and `aria-valuenow` on `element`
 * and listens only on `element` (`NP1`).
 *
 * @param element The separator element.
 * @param options Splitter orientation, bounds, and callbacks.
 * @returns Cleanup function removing the `keydown` listener.
 */
export function createSeparatorKeys(element: HTMLElement, options: SeparatorKeysOptions): Cleanup {
  syncAria(element, options.getValue(), resolveBound(options.min), resolveBound(options.max));

  const onKeyDown = (event: KeyboardEvent): void => {
    handleSeparatorKey(event, { ...options, element });
  };

  element.addEventListener("keydown", onKeyDown);
  return () => {
    element.removeEventListener("keydown", onKeyDown);
  };
}
