import type { Dimensions, PositionOptions, PositionReference, PositionResult } from "./types.js";
import {
  createSpaceConverter,
  getFloatingRect,
  getReferenceRect,
  isRtl,
  resolvePositionGeometry,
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
  const { boundaryViewport, space } = resolvePositionGeometry(
    floating,
    strategy,
    options.boundary ?? "clippingAncestors",
  );
  const convert = createSpaceConverter(strategy, space);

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
