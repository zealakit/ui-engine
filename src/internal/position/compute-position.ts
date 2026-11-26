import type {
  Dimensions,
  PositionOptions,
  PositionReference,
  PositionResult,
  Rect,
} from "./types.js";
import {
  getClippingRect,
  getContainingBlock,
  getFloatingRect,
  getOffsetParent,
  getReferenceRect,
  isRtl,
  toContainingBlockCoords,
  toOffsetParentCoords,
} from "./dom.js";
import { runMiddleware, type MiddlewareState } from "./middleware/index.js";

/**
 * Measure a reference/floating pair and compute its position.
 *
 * The pipeline is fixed: base placement + offset, then flip, then shift
 * (floating-ui's recommended order). The result is synchronous (D19).
 *
 * For `"absolute"` the coordinates are relative to the floating element's
 * offset parent; for `"fixed"` they are relative to the fixed containing block
 * (or the viewport when there is none). `rects` are always viewport rects so
 * consumers can compute arrow offsets from them (D11).
 *
 * @param reference The anchor element or virtual reference.
 * @param floating The floating element (must be connected for real layout).
 * @param options Placement, strategy, offset, flip, shift, padding, boundary.
 * @returns Plain-data coordinates and rects.
 */
export function computePosition(
  reference: PositionReference,
  floating: HTMLElement,
  options: PositionOptions = {},
): PositionResult {
  const placement = options.placement ?? "bottom";
  const strategy = options.strategy ?? "absolute";

  const floatingRect = getFloatingRect(floating);
  const referenceViewport = getReferenceRect(reference);
  const boundaryViewport = getClippingRect(floating, options.boundary ?? "clippingAncestors");

  const space = strategy === "absolute" ? getOffsetParent(floating) : getContainingBlock(floating);
  const convert = (rect: Rect): Rect => {
    if (space === null) {
      return rect;
    }
    return strategy === "absolute"
      ? toOffsetParentCoords(rect, space)
      : toContainingBlockCoords(rect, space);
  };

  const floatingDimensions: Dimensions = {
    width: floatingRect.width,
    height: floatingRect.height,
  };

  const state: MiddlewareState = {
    reference: convert(referenceViewport),
    floating: floatingDimensions,
    boundary: convert(boundaryViewport),
    rtl: isRtl(floating),
    placement,
    initialPlacement: placement,
    offset: options.offset ?? 0,
    flip: options.flip ?? true,
    shift: options.shift ?? true,
    padding: options.padding ?? 0,
  };

  const positioned = runMiddleware(state);

  return {
    x: positioned.x,
    y: positioned.y,
    placement: positioned.placement,
    strategy,
    rects: { reference: referenceViewport, floating: floatingRect },
    shift: positioned.shift,
  };
}
