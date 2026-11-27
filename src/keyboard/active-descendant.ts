import type { ElementSource } from "../types/index.js";
import { isImeComposing, resolveElement } from "../internal/index.js";
import type { RovingDirection, RovingOrientation } from "./roving-focus.js";

/**
 * Options for {@link createActiveDescendant}.
 */
export type ActiveDescendantOptions = {
  /** The focus-holding container element (or a getter for it). */
  container: ElementSource;
  /** Total number of logical items in the collection. */
  count: () => number;
  /** Returns the DOM `id` for the item at `index`, or `null` if unavailable. */
  getIdAt: (index: number) => string | null;
  /** Returns the rendered DOM element for `index`, if mounted. */
  getItemAt?: (index: number) => HTMLElement | null;
  /** Returns whether the logical item at `index` is disabled. */
  isDisabledAt?: (index: number) => boolean;
  /**
   * Ensures the virtualized item at `index` is rendered before scrolling it
   * into view. Superseded calls are cancelled automatically (`E27`).
   */
  ensureRendered?: (index: number) => void | Promise<void>;
  /** Which arrow keys move the active index. Defaults to `"vertical"`. */
  orientation?: RovingOrientation;
  /** Horizontal arrow direction. Defaults to `"auto"`. */
  direction?: RovingDirection;
  /** Whether movement wraps at the ends. Defaults to `false`. */
  wrap?: boolean;
  /** Whether `Home` / `End` jump to the first / last enabled item. Defaults to `true`. */
  homeEnd?: boolean;
  /** Initial active index. Defaults to `-1` (none). */
  initialIndex?: number;
  /** Whether to scroll `getItemAt(index)` into view (`"nearest"`). Defaults to `true`. */
  scrollIntoView?: boolean;
  /** Called whenever the active index or id changes. */
  onActiveChange?: (index: number, id: string | null) => void;
};

/**
 * Controller for `aria-activedescendant` keyboard navigation (`X25`).
 */
export type ActiveDescendantHandle = {
  /** Set the active logical index (or `-1` to clear). */
  setActive(index: number): void;
  /** Current active logical index, or `-1` when none is active. */
  getActiveIndex(): number;
  /** Current `aria-activedescendant` id, or `null` when none is active. */
  getActiveId(): string | null;
  /** Handle a `keydown` event on the container; returns `true` when consumed. */
  handleKeyDown(event: KeyboardEvent): boolean;
  /** Clear the active index and remove `aria-activedescendant`. */
  clear(): void;
  /** Re-validate the active index after `count()` or disabled states change (`E28`). */
  refresh(): void;
  /** Cancel pending async renders and stop updating the container. */
  destroy(): void;
};

function isRtlDirection(container: HTMLElement | null, direction: RovingDirection): boolean {
  if (direction === "rtl") return true;
  if (direction === "ltr" || !container) return false;
  if (typeof getComputedStyle === "function") {
    return getComputedStyle(container).direction === "rtl";
  }
  return false;
}

function isPromiseLike(value: unknown): value is Promise<void> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Promise<void>).then === "function"
  );
}

/**
 * Create an `aria-activedescendant` navigation controller (`X25`).
 *
 * DOM focus remains on `container` while `aria-activedescendant` tracks the
 * active logical index (`E43`), scrolling mounted items into view without
 * stealing focus (`E44`) and ignoring IME composition keys (`E45`, `E31`).
 *
 * @param options Container, item accessors, and navigation behavior.
 * @returns Handle with `setActive`, `handleKeyDown`, `clear`, `refresh`, and `destroy`.
 */
export function createActiveDescendant(options: ActiveDescendantOptions): ActiveDescendantHandle {
  const orientation = options.orientation ?? "vertical";
  const direction = options.direction ?? "auto";
  const wrap = options.wrap ?? false;
  const homeEnd = options.homeEnd ?? true;
  const shouldScroll = options.scrollIntoView ?? true;

  let activeIndex = -1;
  let activeId: string | null = null;
  let moveToken = 0;
  let destroyed = false;

  const isDisabled = (index: number): boolean => options.isDisabledAt?.(index) ?? false;

  const applyAttribute = (id: string | null): void => {
    const el = resolveElement(options.container);
    if (!el) return;
    if (id === null) {
      el.removeAttribute("aria-activedescendant");
    } else {
      el.setAttribute("aria-activedescendant", id);
    }
  };

  const scrollItem = (index: number): void => {
    if (!shouldScroll) return;
    const item = options.getItemAt?.(index);
    item?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const findFirstEnabled = (total: number): number => {
    for (let i = 0; i < total; i += 1) {
      if (!isDisabled(i)) return i;
    }
    return -1;
  };

  const findLastEnabled = (total: number): number => {
    for (let i = total - 1; i >= 0; i -= 1) {
      if (!isDisabled(i)) return i;
    }
    return -1;
  };

  const findAdjacentEnabled = (from: number, step: 1 | -1, total: number): number => {
    if (total <= 0) return -1;
    if (from < 0 || from >= total) {
      return step === 1 ? findFirstEnabled(total) : findLastEnabled(total);
    }
    let idx = from;
    for (let checked = 0; checked < total; checked += 1) {
      idx += step;
      if (wrap) {
        idx = (idx + total) % total;
      } else if (idx < 0 || idx >= total) {
        return -1;
      }
      if (!isDisabled(idx)) return idx;
    }
    return -1;
  };

  const clear = (): void => {
    if (destroyed) return;
    moveToken += 1;
    const changed = activeIndex !== -1 || activeId !== null;
    activeIndex = -1;
    activeId = null;
    applyAttribute(null);
    if (changed) {
      options.onActiveChange?.(-1, null);
    }
  };

  const setActive = (index: number): void => {
    if (destroyed) return;
    if (index === -1) {
      clear();
      return;
    }
    const total = options.count();
    if (index < 0 || index >= total || isDisabled(index)) {
      return;
    }

    const token = ++moveToken;
    const id = options.getIdAt(index);
    const changed = activeIndex !== index || activeId !== id;
    activeIndex = index;
    activeId = id;
    applyAttribute(id);
    if (changed) {
      options.onActiveChange?.(index, id);
    }

    if (options.ensureRendered) {
      const result = options.ensureRendered(index);
      if (isPromiseLike(result)) {
        void result.then(() => {
          if (destroyed || token !== moveToken) return;
          scrollItem(index);
        });
        return;
      }
    }
    scrollItem(index);
  };

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (destroyed || isImeComposing(event)) return false;
    if (event.altKey || event.ctrlKey || event.metaKey) return false;

    const total = options.count();
    const allowVertical = orientation === "vertical" || orientation === "both";
    const allowHorizontal = orientation === "horizontal" || orientation === "both";
    const rtl = allowHorizontal
      ? isRtlDirection(resolveElement(options.container), direction)
      : false;

    let target = -1;
    let handled = false;

    if (allowVertical && event.key === "ArrowDown") {
      handled = true;
      target = findAdjacentEnabled(activeIndex, 1, total);
    } else if (allowVertical && event.key === "ArrowUp") {
      handled = true;
      target = findAdjacentEnabled(activeIndex, -1, total);
    } else if (allowHorizontal && event.key === "ArrowRight") {
      handled = true;
      target = findAdjacentEnabled(activeIndex, rtl ? -1 : 1, total);
    } else if (allowHorizontal && event.key === "ArrowLeft") {
      handled = true;
      target = findAdjacentEnabled(activeIndex, rtl ? 1 : -1, total);
    } else if (homeEnd && event.key === "Home") {
      handled = true;
      target = findFirstEnabled(total);
    } else if (homeEnd && event.key === "End") {
      handled = true;
      target = findLastEnabled(total);
    }

    if (!handled) return false;
    if (target !== -1) {
      setActive(target);
    }
    event.preventDefault();
    return true;
  };

  const refresh = (): void => {
    if (destroyed) return;
    const total = options.count();
    if (total <= 0) {
      clear();
      return;
    }
    if (activeIndex < 0) return;
    if (activeIndex >= total) {
      const clamped = findLastEnabled(total);
      if (clamped === -1) clear();
      else setActive(clamped);
      return;
    }
    if (isDisabled(activeIndex)) {
      const fallback =
        findAdjacentEnabled(activeIndex, -1, total) !== -1
          ? findAdjacentEnabled(activeIndex, -1, total)
          : findAdjacentEnabled(activeIndex, 1, total);
      if (fallback === -1) clear();
      else setActive(fallback);
    }
  };

  if (options.initialIndex !== undefined && options.initialIndex >= 0) {
    setActive(options.initialIndex);
  }

  return {
    setActive,
    getActiveIndex: () => activeIndex,
    getActiveId: () => activeId,
    handleKeyDown,
    clear,
    refresh,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      moveToken += 1;
    },
  };
}
