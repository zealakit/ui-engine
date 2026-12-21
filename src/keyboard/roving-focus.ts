import type { ElementSource } from "../types/index.js";
import { devWarn } from "../internal/dev.js";
import { resolveElement } from "../internal/element-source.js";
import { isImeComposing } from "../internal/ime.js";
import { focusElement } from "../internal/focusable.js";
import { isElement, isPromiseLike } from "../internal/realm.js";

/** Which arrow keys move focus. */
export type RovingOrientation = "horizontal" | "vertical" | "both";

/** How horizontal arrows map to visual direction. */
export type RovingDirection = "ltr" | "rtl" | "auto";

/** Options shared by both modes. */
export type RovingFocusBase = {
  /** The element that owns the items and receives the keydown/focusin events. */
  container: ElementSource;
  /** Which arrow keys move. Defaults to `"vertical"`. */
  orientation?: RovingOrientation;
  /** Whether movement wraps at the ends. Defaults to `true`. */
  wrap?: boolean;
  /**
   * Direction for horizontal arrows. `"auto"` (the default) reads the
   * container's computed `direction` once per key press.
   * Kept for compatibility; alias of {@link RovingFocusBase}`.direction`.
   */
  dir?: RovingDirection;
  /**
   * Direction for horizontal arrows (matches `ActiveDescendantOptions` and
   * `SeparatorKeysOptions`). Takes precedence over `dir` when both are set.
   */
  direction?: RovingDirection;
  /** Whether Home/End jump to the first/last item. Defaults to `true`. */
  homeEnd?: boolean;
  /** Called when the active item changes. */
  onActiveChange?: (item: HTMLElement | null, index: number) => void;
};

/** Element mode: every item is rendered (the original API). */
export type RovingFocusItemOptions = RovingFocusBase & {
  /** Returns the current items, in visual order. The caller decides membership. */
  items: () => readonly HTMLElement[];
  /**
   * Whether an item is skipped by keyboard movement. Defaults to
   * `aria-disabled="true"` or a `disabled` attribute.
   */
  isDisabled?: (item: HTMLElement) => boolean;
  count?: never;
  getItemAt?: never;
  ensureRendered?: never;
  isDisabledAt?: never;
};

/**
 * Index mode: a virtualized collection. Only a window of the items is rendered,
 * so movement is expressed as a logical index (E27–E29).
 */
export type RovingFocusIndexOptions = RovingFocusBase & {
  /** Number of logical items. */
  count: () => number;
  /** The rendered element for an index, or `null` when it is scrolled out. */
  getItemAt: (index: number) => HTMLElement | null;
  /**
   * Render the item for an index before it is focused. Called by `setActive`
   * and by keyboard movement; the focus happens on the next frame, after the
   * promise settles.
   */
  ensureRendered?: (index: number) => void | Promise<void>;
  /**
   * Whether a logical item is skipped. Defaults to `false` (nothing known about
   * unrendered items).
   */
  isDisabledAt?: (index: number) => boolean;
  items?: never;
  isDisabled?: never;
};

/**
 * Options for {@link createRovingFocus}.
 *
 * Exactly one mode is accepted: `items` **or** `count` + `getItemAt`
 * (`exactOptionalPropertyTypes` rejects mixing them).
 */
export type RovingFocusOptions = RovingFocusItemOptions | RovingFocusIndexOptions;

/**
 * A roving-tabindex controller for one-dimensional lists.
 */
export type RovingFocusHandle = {
  /** Make an item (or index) active; focuses it unless `focus: false`. */
  setActive(item: HTMLElement | number, options?: { focus?: boolean }): void;
  /** The current active item, or `null` when there is none or it is unrendered. */
  getActive(): HTMLElement | null;
  /** The current active logical index, or `-1` when there is none. */
  getActiveIndex(): number;
  /** Re-read the items and re-apply `tabindex` after the item list changes. */
  refresh(): void;
  /** Remove both listeners and cancel a pending focus. Does not reset `tabindex`. */
  destroy(): void;
};

function defaultIsDisabled(item: HTMLElement): boolean {
  return item.getAttribute("aria-disabled") === "true" || item.hasAttribute("disabled");
}

/** Schedule a one-shot callback on the next frame (or next macrotask). */
function nextFrame(callback: () => void): () => void {
  if (typeof requestAnimationFrame === "function") {
    const handle = requestAnimationFrame(callback);
    return () => cancelAnimationFrame(handle);
  }
  const handle = setTimeout(callback, 0);
  return () => clearTimeout(handle);
}

/**
 * Manage a roving tabindex over a one-dimensional list.
 *
 * Exactly one enabled item has `tabindex="0"`; arrow keys move focus to the
 * next enabled item (optionally wrapping), Home/End jump to the ends, and a
 * pointer focus updates the active item. Stateless: one `keydown` and one
 * `focusin` listener on the container, removed by `destroy()`.
 *
 * **Index mode** drives a virtualized collection by logical index. `setActive`
 * and every keyboard move call `ensureRendered(index)` first and focus the item
 * on the next frame, and a newer move cancels the pending focus (E27). When the
 * active item is scrolled out, the container keeps `tabindex="0"` so Tab can
 * re-enter the list (E29). A `count` that shrinks clamps the active index to the
 * last enabled item (E28).
 *
 * Grid navigation (two dimensions) is out of scope (spec §7).
 *
 * @param options Container, items (or count + getItemAt), and keyboard behaviour.
 * @returns The controller handle.
 *
 * @example
 * const roving = createRovingFocus({
 *   container: menu,
 *   items: () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')],
 * });
 *
 * @example
 * const virtual = createRovingFocus({
 *   container: list,
 *   count: () => nodeCount,
 *   getItemAt: (index) => list.querySelector<HTMLElement>(`[data-index="${index}"]`),
 *   ensureRendered: (index) => virtualizer.scrollToIndex(index),
 * });
 */
export function createRovingFocus(options: RovingFocusOptions): RovingFocusHandle {
  const orientation = options.orientation ?? "vertical";
  const wrap = options.wrap ?? true;
  const dir = options.direction ?? options.dir ?? "auto";
  const homeEnd = options.homeEnd ?? true;

  const indexMode = isIndexMode(options);
  let cachedItems: readonly HTMLElement[] | null = null;
  const readItems = (): readonly HTMLElement[] => cachedItems ?? options.items?.() ?? [];
  const withCachedItems = <T>(fn: () => T): T => {
    if (indexMode || cachedItems !== null) {
      return fn();
    }
    cachedItems = options.items?.() ?? [];
    try {
      return fn();
    } finally {
      cachedItems = null;
    }
  };
  const readCount = (): number => (indexMode ? options.count() : readItems().length);
  const getItemAt = (index: number): HTMLElement | null => {
    if (!indexMode) {
      const items = readItems();
      if (index < 0 || index >= items.length) {
        return null;
      }
      const item = items[index];
      return item !== undefined && item.isConnected ? item : null;
    }
    if (index < 0 || index >= options.count()) {
      return null;
    }
    const item = options.getItemAt(index);
    return item !== null && item.isConnected ? item : null;
  };
  const isDisabledAt = (index: number): boolean => {
    if (!indexMode) {
      const item = getItemAt(index);
      return item === null ? true : (options.isDisabled ?? defaultIsDisabled)(item);
    }
    const check = options.isDisabledAt;
    if (check !== undefined) {
      return check(index);
    }
    const item = getItemAt(index);
    return item === null ? false : defaultIsDisabled(item);
  };
  const ensureRendered = (index: number): void | Promise<void> => {
    if (!indexMode) {
      return;
    }
    return options.ensureRendered?.(index);
  };

  let container = resolveElement(options.container);
  let attachedContainer: Element | null = null;
  let activeIndex = -1;
  let destroyed = false;
  let focusToken = 0;
  let cancelPendingFocus: (() => void) | null = null;
  let lastIndexModeTabbable: HTMLElement | null = null;
  let managedContainerTabIndex = false;

  const firstEnabledIndex = (): number => {
    const count = readCount();
    for (let index = 0; index < count; index += 1) {
      if (!isDisabledAt(index)) {
        return index;
      }
    }
    return -1;
  };

  const clampIndex = (): number => {
    const count = readCount();
    if (count === 0) {
      return -1;
    }
    if (activeIndex < 0) {
      return firstEnabledIndex();
    }
    if (activeIndex >= count) {
      // E28: a shrunken collection clamps to the last enabled item.
      for (let index = count - 1; index >= 0; index -= 1) {
        if (!isDisabledAt(index)) {
          return index;
        }
      }
      return -1;
    }
    return activeIndex;
  };

  const lastEnabledIndex = (): number => {
    for (let index = readCount() - 1; index >= 0; index -= 1) {
      if (!isDisabledAt(index)) {
        return index;
      }
    }
    return -1;
  };

  /** The first enabled index at or after `from`, scanning in `step` direction. */
  const scan = (from: number, step: 1 | -1): number => {
    const count = readCount();
    if (count === 0) {
      return -1;
    }
    let candidate = from;
    for (let guard = 0; guard < count; guard += 1) {
      if (candidate < 0 || candidate >= count) {
        return -1;
      }
      if (!isDisabledAt(candidate)) {
        return candidate;
      }
      candidate += step;
    }
    return -1;
  };

  const applyTabindex = (): void => {
    if (!indexMode) {
      const items = readItems();
      const activeItem = activeIndex >= 0 && activeIndex < items.length ? items[activeIndex] : null;
      for (const item of items) {
        if (item.isConnected) {
          item.tabIndex = item === activeItem ? 0 : -1;
        }
      }
      return;
    }
    // Index mode: keep exactly one rendered item tabbable, and keep the
    // container itself tabbable when the active item is unrendered (E29).
    const activeItem = getItemAt(activeIndex);
    if (lastIndexModeTabbable !== null && lastIndexModeTabbable !== activeItem) {
      if (lastIndexModeTabbable.isConnected) {
        lastIndexModeTabbable.tabIndex = -1;
      }
      lastIndexModeTabbable = null;
    }
    if (activeItem !== null) {
      activeItem.tabIndex = 0;
      lastIndexModeTabbable = activeItem;
    }
    if (container === null || !isElement(container)) {
      return;
    }
    if (activeItem === null) {
      if (container.getAttribute("tabindex") === null) {
        container.tabIndex = 0;
        managedContainerTabIndex = true;
      }
    } else if (managedContainerTabIndex) {
      container.removeAttribute("tabindex");
      managedContainerTabIndex = false;
    }
  };

  const focusItemAt = (index: number, token: number): void => {
    cancelPendingFocus = null;
    if (token !== focusToken || destroyed) {
      return;
    }
    const item = getItemAt(index);
    if (item !== null) {
      focusElement(item);
      applyTabindex();
    }
  };

  const focusAt = (index: number): void => {
    focusToken += 1;
    cancelPendingFocus?.();
    cancelPendingFocus = null;
    const token = focusToken;
    if (indexMode) {
      // Render first, then focus. A newer move bumps the token and wins (E27).
      const pending = ensureRendered(index);
      if (isPromiseLike(pending)) {
        void pending
          .then(() => {
            if (token === focusToken && !destroyed) {
              focusItemAt(index, token);
            }
          })
          .catch(() => undefined);
        return;
      }
    }
    const item = getItemAt(index);
    if (item !== null) {
      focusElement(item);
      return;
    }
    cancelPendingFocus = nextFrame(() => focusItemAt(index, token));
  };

  const setActiveIndex = (index: number, moveFocus: boolean): void => {
    const changed = index !== activeIndex;
    activeIndex = index;
    applyTabindex();
    if (changed) {
      options.onActiveChange?.(getItemAt(index), index);
    }
    if (moveFocus) {
      focusAt(index);
    }
  };

  const move = (delta: 1 | -1): void => {
    const count = readCount();
    if (count === 0) {
      return;
    }
    const current = clampIndex();
    let next: number;
    if (current === -1) {
      next = delta > 0 ? firstEnabledIndex() : lastEnabledIndex();
    } else {
      next = scan(current + delta, delta);
      if (next === -1 && wrap) {
        next = delta > 0 ? firstEnabledIndex() : lastEnabledIndex();
      }
      if (next === -1) {
        next = current;
      }
    }
    if (next !== -1) {
      setActiveIndex(next, true);
    }
  };

  const jump = (edge: "first" | "last"): void => {
    const next = edge === "first" ? firstEnabledIndex() : lastEnabledIndex();
    if (next !== -1) {
      setActiveIndex(next, true);
    }
  };

  const isRtl = (): boolean => {
    if (dir !== "auto") {
      return dir === "rtl";
    }
    if (container === null) {
      return false;
    }
    const view = container.ownerDocument.defaultView;
    return view?.getComputedStyle(container).direction === "rtl";
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (destroyed || event.defaultPrevented || isImeComposing(event)) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const vertical = orientation !== "horizontal";
    const horizontal = orientation !== "vertical";
    let delta: 1 | -1 | null = null;
    let edge: "first" | "last" | null = null;

    switch (event.key) {
      case "ArrowDown":
        if (vertical) {
          delta = 1;
        }
        break;
      case "ArrowUp":
        if (vertical) {
          delta = -1;
        }
        break;
      case "ArrowRight":
        if (horizontal) {
          delta = isRtl() ? -1 : 1;
        }
        break;
      case "ArrowLeft":
        if (horizontal) {
          delta = isRtl() ? 1 : -1;
        }
        break;
      case "Home":
        if (homeEnd) {
          edge = "first";
        }
        break;
      case "End":
        if (homeEnd) {
          edge = "last";
        }
        break;
      default:
        return;
    }

    if (delta === null && edge === null) {
      return;
    }

    event.preventDefault();
    withCachedItems(() => {
      if (delta !== null) {
        move(delta);
      } else if (edge !== null) {
        jump(edge);
      }
    });
  };

  const onFocusIn = (event: FocusEvent): void => {
    if (destroyed) {
      return;
    }
    const target = event.target as Node | null;
    if (target === null || typeof target.nodeType !== "number" || target.nodeType !== 1) {
      return;
    }
    const element = target as Element;

    if (!indexMode) {
      withCachedItems(() => {
        const items = readItems();
        const item = items.find(
          (candidate) => candidate === element || candidate.contains(element),
        );
        if (item === undefined) {
          return;
        }
        const index = items.indexOf(item);
        if (item === getItemAt(activeIndex)) {
          return;
        }
        if (isDisabledAt(index)) {
          return;
        }
        setActiveIndex(index, false);
      });
      return;
    }

    // Index mode: confirm a focus that landed on the active rendered item; the
    // caller owns the index otherwise (there is no way to map 100k items).
    const activeItem = getItemAt(clampIndex());
    if (activeItem !== null && (activeItem === element || activeItem.contains(element))) {
      return;
    }
  };

  const warnMissingContainer = (): void => {
    if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
      devWarn(
        "keyboard-container-missing",
        () => "createRovingFocus: container resolved to null; call refresh() after it mounts.",
      );
    }
  };

  const attachContainer = (next: Element | null): void => {
    if (next === attachedContainer) {
      return;
    }
    attachedContainer?.removeEventListener("keydown", onKeyDown as EventListener);
    attachedContainer?.removeEventListener("focusin", onFocusIn as EventListener);
    attachedContainer = next;
    next?.addEventListener("keydown", onKeyDown as EventListener);
    next?.addEventListener("focusin", onFocusIn as EventListener);
  };

  const selectInitial = (): number => {
    if (indexMode) {
      // Keep an existing active index when it is still valid.
      if (activeIndex >= 0 && activeIndex < readCount() && !isDisabledAt(activeIndex)) {
        return activeIndex;
      }
      return firstEnabledIndex();
    }
    return withCachedItems(() => {
      const items = readItems();
      const isItemDisabled = options.isDisabled ?? defaultIsDisabled;
      let firstEnabled = -1;
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (!item || !item.isConnected || isItemDisabled(item)) {
          continue;
        }
        if (item.tabIndex === 0) {
          return index;
        }
        if (firstEnabled === -1) {
          firstEnabled = index;
        }
      }
      return firstEnabled;
    });
  };

  withCachedItems(() => {
    activeIndex = selectInitial();
    applyTabindex();
  });
  if (container === null) {
    warnMissingContainer();
  }
  attachContainer(container);

  return {
    setActive(target, setOptions = {}) {
      if (destroyed) {
        return;
      }
      withCachedItems(() => {
        let index: number;
        if (typeof target === "number") {
          index = target;
        } else {
          if (indexMode) {
            return;
          }
          const items = readItems();
          index = items.indexOf(target);
          if (index === -1) {
            return;
          }
        }
        if (index < 0 || index >= readCount() || isDisabledAt(index)) {
          return;
        }
        setActiveIndex(index, setOptions.focus ?? true);
      });
    },

    getActive() {
      return getItemAt(activeIndex);
    },

    getActiveIndex() {
      return clampIndex();
    },

    refresh() {
      if (destroyed) {
        return;
      }
      container = resolveElement(options.container);
      if (container === null) {
        warnMissingContainer();
      }
      attachContainer(container);
      withCachedItems(() => {
        if (indexMode) {
          // E28: a shrunken collection clamps to the last enabled item before
          // any "pick a starting item" logic runs.
          activeIndex = clampIndex();
          if (activeIndex === -1) {
            activeIndex = firstEnabledIndex();
          }
        } else {
          activeIndex = selectInitial();
        }
        applyTabindex();
      });
    },

    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      focusToken += 1;
      cancelPendingFocus?.();
      cancelPendingFocus = null;
      attachedContainer?.removeEventListener("keydown", onKeyDown as EventListener);
      attachedContainer?.removeEventListener("focusin", onFocusIn as EventListener);
      attachedContainer = null;
    },
  };
}

/** @param options The discriminated options. */
function isIndexMode(options: RovingFocusOptions): options is RovingFocusIndexOptions {
  return typeof (options as RovingFocusIndexOptions).count === "function";
}
