/**
 * Placement types and plain-data contracts for `/position`.
 *
 * Everything in this file is DOM-free: the math core and tests use these
 * objects directly, and the DOM layer fills them from measurements.
 */

/** Which side of the reference the floating element prefers. */
export type Side = "top" | "right" | "bottom" | "left";

/** Alignment along the cross axis. */
export type Alignment = "start" | "center" | "end";

/**
 * The 12 placements: a side, optionally aligned to its `start` or `end`.
 *
 * `"bottom"` means `"bottom-center"`, matching `@floating-ui/dom`.
 */
export type Placement = Side | `${Side}-start` | `${Side}-end`;

/** CSS positioning strategy. */
export type Strategy = "absolute" | "fixed";

/** A rectangle in viewport coordinates (same field names as `DOMRect`). */
export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Width and height only. */
export type Dimensions = {
  width: number;
  height: number;
};

/** A point. */
export type Coords = {
  x: number;
  y: number;
};

/**
 * Collision boundary for flip/shift (part 2).
 *
 * - `"clippingAncestors"` (default): the viewport intersected with every
 *   ancestor whose `overflow` is not `visible`.
 * - `"viewport"`: the viewport (or visual viewport) only.
 * - An `Element`: that element's rectangle.
 */
export type PositionBoundary = "clippingAncestors" | "viewport" | Element;

/**
 * A reference that is not an element, such as a pointer position.
 *
 * Accepts the same minimal shape overlay's virtual references provide.
 */
export type VirtualReference = {
  getBoundingClientRect(): {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  contextElement?: Element;
};

/** Anything `/position` can anchor to. */
export type PositionReference = Element | VirtualReference;

/**
 * Options for `computePosition`.
 *
 * `offset`, `alignOffset`, `flip`, `shift`, `padding`, and `boundary` are
 * accepted from part 1 but only applied once the middleware lands in part 2.
 */
export type PositionOptions = {
  /** Preferred placement. Defaults to `"bottom"`. */
  placement?: Placement;
  /** CSS positioning strategy. Defaults to `"absolute"`. */
  strategy?: Strategy;
  /** Gap on the main axis, in px. Defaults to `0`. */
  offset?: number;
  /** Offset on the alignment axis, in px. Defaults to `0`. */
  alignOffset?: number;
  /** Flip when the preferred side overflows. Defaults to `true` (part 2). */
  flip?: boolean;
  /** Shift along the cross axis to stay in view. Defaults to `true` (part 2). */
  shift?: boolean;
  /** Padding from the boundary edges, in px. Defaults to `0` (part 2). */
  padding?: number;
  /** Collision boundary. Defaults to `"clippingAncestors"` (part 2). */
  boundary?: PositionBoundary;
};

/**
 * Plain-data result of `computePosition`.
 *
 * `x`/`y` are relative to the coordinate space the strategy needs: the
 * floating element's offset parent for `"absolute"`, or the fixed containing
 * block (or viewport) for `"fixed"`.
 */
export type PositionResult = {
  /** X coordinate in the strategy's coordinate space. */
  x: number;
  /** Y coordinate in the strategy's coordinate space. */
  y: number;
  /** The placement in effect. Part 2 may change it after a flip. */
  placement: Placement;
  /** The strategy used. */
  strategy: Strategy;
  /** Measured viewport rects, so consumers can compute arrows themselves (D11). */
  rects: {
    reference: Rect;
    floating: Rect;
  };
  /** Applied shift offsets. Part 1 always returns `{ x: 0, y: 0 }`. */
  shift: Coords;
};
