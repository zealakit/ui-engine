import type { DismissReason, ElementSource } from "./index.js";

/**
 * Decides whether a press counts as "outside" for one layer.
 *
 * Returning `false` means the layer claims the press: the outside-press walk
 * stops there and layers below stay open (D16). Returning `true` dismisses the
 * layer like the default `outsidePress: true`.
 */
export type OutsidePressPredicate = (event: PointerEvent) => boolean;

/**
 * Dismissal policy for one layer.
 *
 * Every field is optional; the defaults are listed per field and are what a
 * plain `createLayer({ element, onDismiss })` gets.
 */
export type LayerDismissOptions = {
  /**
   * How Escape affects this layer. Defaults to `true`.
   *
   * - `true`: this layer receives `"escape-key"` and lower layers do not.
   * - `false`: Escape is swallowed; no layer closes and nothing below is tried
   *   (E1). Use this while the layer has unsaved work.
   * - `"ignore"`: this layer is skipped and Escape continues to the next lower
   *   layer (E15). Use this for a parallel overlay that Escape should not touch.
   *
   * Escape always goes to the stack top, even when focus sits inside a lower
   * layer (§4.3). The engine never calls `preventDefault` (D2).
   */
  escapeKey?: boolean | "ignore";
  /**
   * How a primary-pointer press outside this layer affects it. Defaults to
   * `true`.
   *
   * - `true`: this layer receives `"outside-press"`.
   * - `false`: this layer is skipped but is not a stopping point, so a layer
   *   below can still be dismissed (E16). A `modal` layer with `false` stops
   *   the walk instead (D3).
   * - A predicate: own the decision. `false` stops the walk at this layer
   *   (D16).
   *
   * Only `pointerdown` is considered, so a drag that starts inside and ends
   * outside does not dismiss (E6). The engine never calls `preventDefault`
   * (D2).
   */
  outsidePress?: boolean | OutsidePressPredicate;
  /**
   * Whether focus leaving this layer's region dismisses it with
   * `"focus-outside"`. Defaults to `false`; the rule itself lives in plan 02
   * (E8).
   */
  focusOutside?: boolean;
};

/**
 * Options for `createLayer`.
 */
export type LayerOptions = {
  /**
   * The element that belongs to this layer. A getter is resolved lazily at
   * event time, so the element may mount after the layer is created. `null`
   * with a function source means "not mounted yet" and is never pruned (E10).
   */
  element: ElementSource;
  /**
   * Logical parent, used when this layer is portaled outside the parent's DOM
   * subtree. It never changes stack order (§4.1); it only defines the inside
   * region (§4 rule 2, E12) and the `parent-dismissed` cascade (§4.6).
   */
  parent?: LayerHandle | null;
  /**
   * Extra elements that count as inside this layer, for example the trigger
   * button that toggles it (E4). Defaults to `[]`.
   */
  inside?: ElementSource[];
  /**
   * Whether this layer stops the outside-press walk at itself. Defaults to
   * `false` for popovers and menus; dialogs pass `true`. The engine only uses
   * it for dismissal: trapping focus and inerting the background stay with the
   * owning package (§12, E17).
   */
  modal?: boolean;
  /**
   * Escape and outside-press policy; see {@link LayerDismissOptions}.
   */
  dismiss?: LayerDismissOptions;
  /**
   * Called when the stack decides this layer should close. The engine never
   * releases the layer for you (§4 rule 5): change component state and call
   * `handle.release()`.
   *
   * @param reason Why the layer is being dismissed.
   * @param event The originating DOM event, when there is one.
   */
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

/**
 * Handle for one registered layer.
 *
 * The handle is the only object a component keeps; releasing it more than once
 * is safe.
 */
export type LayerHandle = {
  /** The layer's page-unique id, `"zealakit-layer-<n>"`. */
  readonly id: string;
  /**
   * Current position in the stack, `0` being the bottom layer.
   *
   * This is a live getter: it follows later registrations and is `-1` after
   * the layer is released.
   */
  readonly depth: number;
  /**
   * Whether this layer is currently the top of the stack.
   *
   * @returns `true` only for the most recently registered, still-open layer.
   */
  isTopmost(): boolean;
  /**
   * Merge new options into this layer.
   *
   * Only the fields you pass change; `dismiss` merges field by field. Changing
   * `parent` never reorders the stack and does not notify `subscribeLayers`
   * listeners because the list did not change (§4.1). After `release()` the
   * call does nothing and warns once in development.
   *
   * @param options The partial options to merge.
   */
  update(options: Partial<LayerOptions>): void;
  /**
   * Remove this layer from the stack.
   *
   * Open descendants first receive `onDismiss("parent-dismissed")`, deepest
   * first (§4.6). A descendant that does not release itself is re-parented to
   * this layer's parent and reported once in development (D4). Idempotent.
   */
  release(): void;
};
