/**
 * A function that releases a resource.
 *
 * Cleanups must be safe to call more than once; the second call is a no-op.
 */
export type Cleanup = () => void;

/**
 * Why a layer or overlay was dismissed.
 *
 * - `escape-key`: the user pressed Escape.
 * - `outside-press`: the user pressed outside the layer.
 * - `reference-press`: the user pressed the layer's reference element.
 * - `parent-dismissed`: an ancestor layer was dismissed first.
 * - `imperative`: the owner closed the layer programmatically.
 */
export type DismissReason =
  | "escape-key"
  | "outside-press"
  | "reference-press"
  | "parent-dismissed"
  | "imperative";

/**
 * An element, or a getter that resolves the current element.
 *
 * A getter keeps the reference live across framework re-renders and mounts;
 * `null` means the reference is not currently attached.
 */
export type ElementSource<T extends Element = Element> = T | null | (() => T | null);
