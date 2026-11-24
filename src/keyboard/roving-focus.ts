import type { ElementSource } from "../types/index.js";
import { devWarn, resolveElement } from "../internal/index.js";
import { focusElement } from "../internal/focusable.js";

declare const process: { env: { NODE_ENV?: string } };

/** Which arrow keys move focus. */
export type RovingOrientation = "horizontal" | "vertical" | "both";

/** How horizontal arrows map to visual direction. */
export type RovingDirection = "ltr" | "rtl" | "auto";

/**
 * Options for {@link createRovingFocus}.
 */
export type RovingFocusOptions = {
  /** The element that owns the items and receives the keydown/focusin events. */
  container: ElementSource;
  /** Returns the current items, in visual order. The caller decides membership. */
  items: () => readonly HTMLElement[];
  /** Which arrow keys move. Defaults to `"vertical"`. */
  orientation?: RovingOrientation;
  /** Whether movement wraps at the ends. Defaults to `true`. */
  wrap?: boolean;
  /**
   * Direction for horizontal arrows. `"auto"` (the default) reads the
   * container's computed `direction` once per key press.
   */
  dir?: RovingDirection;
  /** Whether Home/End jump to the first/last item. Defaults to `true`. */
  homeEnd?: boolean;
  /**
   * Whether an item is skipped by keyboard movement. Defaults to
   * `aria-disabled="true"` or a `disabled` attribute.
   */
  isDisabled?: (item: HTMLElement) => boolean;
  /** Called when the active item changes. */
  onActiveChange?: (item: HTMLElement, index: number) => void;
};

/**
 * A roving-tabindex controller for one-dimensional lists.
 */
export type RovingFocusHandle = {
  /** Make an item (or index) active; focuses it unless `focus: false`. */
  setActive(item: HTMLElement | number, options?: { focus?: boolean }): void;
  /** The current active item, or `null` when there is none. */
  getActive(): HTMLElement | null;
  /** Re-read the items and re-apply `tabindex` after the item list changes. */
  refresh(): void;
  /** Remove both listeners. Does not reset `tabindex` values. */
  destroy(): void;
};

function defaultIsDisabled(item: HTMLElement): boolean {
  return item.getAttribute("aria-disabled") === "true" || item.hasAttribute("disabled");
}

/**
 * Manage a roving tabindex over a one-dimensional list.
 *
 * Exactly one enabled item has `tabindex="0"`; arrow keys move focus to the
 * next enabled item (optionally wrapping), Home/End jump to the ends, and a
 * pointer focus updates the active item. Stateless: one `keydown` and one
 * `focusin` listener on the container, removed by `destroy()`.
 *
 * Grid navigation (two dimensions) is out of scope (spec §7).
 *
 * @param options Container, item getter, and keyboard behaviour.
 * @returns The controller handle.
 *
 * @example
 * const roving = createRovingFocus({
 *   container: menu,
 *   items: () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')],
 * });
 */
export function createRovingFocus(options: RovingFocusOptions): RovingFocusHandle {
  const orientation = options.orientation ?? "vertical";
  const wrap = options.wrap ?? true;
  const dir = options.dir ?? "auto";
  const homeEnd = options.homeEnd ?? true;
  const isDisabled = options.isDisabled ?? defaultIsDisabled;

  let container = resolveElement(options.container);
  let attachedContainer: Element | null = null;
  let active: HTMLElement | null = null;
  let destroyed = false;

  const readItems = (): HTMLElement[] => options.items().filter((item) => item.isConnected);

  const applyTabindex = (items: readonly HTMLElement[]): void => {
    for (const item of items) {
      item.tabIndex = item === active ? 0 : -1;
    }
  };

  const enabledItems = (items: readonly HTMLElement[]): HTMLElement[] =>
    items.filter((item) => !isDisabled(item));

  const selectInitial = (items: readonly HTMLElement[]): HTMLElement | null => {
    const enabled = enabledItems(items);
    return enabled.find((item) => item.tabIndex === 0) ?? enabled[0] ?? null;
  };

  const setActiveInternal = (item: HTMLElement, index: number, moveFocus: boolean): void => {
    const changed = item !== active;
    active = item;
    applyTabindex(readItems());
    if (changed) {
      options.onActiveChange?.(item, index);
    }
    if (moveFocus) {
      focusElement(item);
    }
  };

  const move = (delta: 1 | -1): void => {
    const items = readItems();
    const enabled = enabledItems(items);
    if (enabled.length === 0) {
      return;
    }

    const current = active !== null ? enabled.indexOf(active) : -1;
    let nextIndex: number;
    if (current === -1) {
      nextIndex = delta > 0 ? 0 : enabled.length - 1;
    } else {
      nextIndex = current + delta;
      if (nextIndex < 0) {
        nextIndex = wrap ? enabled.length - 1 : 0;
      } else if (nextIndex >= enabled.length) {
        nextIndex = wrap ? 0 : enabled.length - 1;
      }
    }

    const next = enabled[nextIndex];
    if (next !== undefined) {
      setActiveInternal(next, items.indexOf(next), true);
    }
  };

  const jump = (edge: "first" | "last"): void => {
    const items = readItems();
    const enabled = enabledItems(items);
    const next = edge === "first" ? enabled[0] : enabled[enabled.length - 1];
    if (next !== undefined) {
      setActiveInternal(next, items.indexOf(next), true);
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
    if (destroyed || event.defaultPrevented || event.isComposing) {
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
    if (delta !== null) {
      move(delta);
    } else if (edge !== null) {
      jump(edge);
    }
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

    const items = readItems();
    const item = items.find((candidate) => candidate === element || candidate.contains(element));
    if (item === undefined || isDisabled(item)) {
      return;
    }

    setActiveInternal(item, items.indexOf(item), false);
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

  const initialItems = readItems();
  active = selectInitial(initialItems);
  applyTabindex(initialItems);
  if (container === null) {
    warnMissingContainer();
  }
  attachContainer(container);

  return {
    setActive(target, setOptions = {}) {
      if (destroyed) {
        return;
      }
      const items = readItems();
      const item = typeof target === "number" ? items[target] : target;
      if (item === undefined || !items.includes(item) || isDisabled(item)) {
        return;
      }
      setActiveInternal(item, items.indexOf(item), setOptions.focus ?? true);
    },

    getActive() {
      return active !== null && readItems().includes(active) ? active : null;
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
      const items = readItems();
      if (active === null || !items.includes(active) || isDisabled(active)) {
        active = selectInitial(items);
      }
      applyTabindex(items);
    },

    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      attachedContainer?.removeEventListener("keydown", onKeyDown as EventListener);
      attachedContainer?.removeEventListener("focusin", onFocusIn as EventListener);
      attachedContainer = null;
    },
  };
}
