import type { ElementSource } from "./index.js";
import type { LayerHandle } from "./layer.js";

/**
 * The input modality most recently used by the user.
 *
 * - `keyboard`: the last input was a key press; focus rings should show.
 * - `pointer`: the last input was a pointer press.
 * - `virtual`: focus moved with no keyboard or pointer input first, for example
 *   a screen reader's virtual cursor (D17).
 */
export type Modality = "keyboard" | "pointer" | "virtual";

/**
 * Where focus should go when a scope activates.
 *
 * - `"first"` (default): the first tabbable element in the container, else the
 *   container itself.
 * - `"container"`: the container, which needs `tabindex="-1"`.
 * - `"none"`: leave focus where it is.
 * - An `ElementSource`: that element; falls back to `"first"` when it is
 *   missing or not focusable.
 */
export type FocusInitialTarget = ElementSource | "first" | "container" | "none";

/**
 * Options for `createFocusScope` (spec §5).
 */
export type FocusScopeOptions = {
  /**
   * The element that owns the scope. A getter is resolved lazily, so the
   * container may mount after the scope is created.
   */
  container: ElementSource;
  /**
   * Whether Tab and Shift+Tab cycle inside the container. Defaults to `false`.
   * Only the topmost active scope traps (§5 rule 1).
   */
  trap?: boolean;
  /** Where focus goes on `activate()`. Defaults to `"first"`. */
  initialFocus?: FocusInitialTarget;
  /**
   * Where focus returns on `deactivate()`. Defaults to `true`: the element that
   * had focus when the scope activated. `false` leaves focus alone; an
   * `ElementSource` focuses that element instead.
   */
  returnFocus?: boolean | ElementSource;
  /**
   * Layer to link for focus-outside reporting. When the linked layer has
   * `dismiss.focusOutside: true` and focus leaves both the container and the
   * layer's region, the layer receives `"focus-outside"` (E8). Defaults to no
   * link.
   */
  layer?: LayerHandle;
};

/**
 * Handle for one focus scope.
 *
 * `createFocusScope` only builds the scope; call `activate()` to push it onto
 * the page-wide stack.
 */
export type FocusScopeHandle = {
  /**
   * Push this scope onto the stack, pause the current top, and move focus in.
   *
   * No-op when already active, or without a `document` (SSR); the handle stays
   * inactive in that case.
   */
  activate(): void;
  /**
   * Remove this scope from the stack, resume the scope below when this one was
   * on top, and return focus per §5 rules 2 and 3.
   *
   * Safe to call out of order and more than once.
   *
   * @param options `returnFocus: false` skips returning focus for this call.
   */
  deactivate(options?: { returnFocus?: boolean }): void;
  /** Whether this scope is currently on the stack. */
  readonly active: boolean;
};
