/**
 * A function that releases a resource.
 *
 * Cleanups must be safe to call more than once; the second call is a no-op.
 */
export type Cleanup = () => void;

/**
 * Why a layer was dismissed.
 *
 * - `escape-key`: the user pressed Escape.
 * - `outside-press`: the user pressed outside the layer.
 * - `focus-outside`: focus moved outside the layer's focus scope.
 * - `parent-dismissed`: an ancestor layer was dismissed first.
 */
export type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

/**
 * An HTML element, or a getter that resolves the current element.
 *
 * A getter keeps the reference live across framework re-renders and mounts;
 * `null` means the reference is not currently attached. The generic stays
 * available for narrower element types, but the default is `HTMLElement`
 * because that is what layer and focus code operate on.
 */
export type ElementSource<T extends Element = HTMLElement> = T | null | (() => T | null);

export * from "./announcer.js";
export * from "./layer.js";
export * from "./focus.js";
