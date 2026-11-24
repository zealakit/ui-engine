import type { Dimensions, PositionOptions, PositionReference, PositionResult } from "./types.js";
import { computeBaseCoords } from "./compute-coords.js";
import {
  getContainingBlock,
  getFloatingRect,
  getOffsetParent,
  getReferenceRect,
  isRtl,
  toContainingBlockCoords,
  toOffsetParentCoords,
} from "./dom.js";

/**
 * Measure a reference/floating pair and compute its base coordinates.
 *
 * Part 1 implements the placement core only: `offset`, `alignOffset`, `flip`,
 * `shift`, `padding`, and `boundary` are accepted but not applied yet (part 2
 * adds the middleware pipeline). The result is synchronous (D19).
 *
 * For `"absolute"` the coordinates are relative to the floating element's
 * offset parent; for `"fixed"` they are relative to the fixed containing block
 * (or the viewport when there is none). `rects` are always viewport rects so
 * consumers can compute arrow offsets from them (D11).
 *
 * @param reference The anchor element or virtual reference.
 * @param floating The floating element (must be connected for real layout).
 * @param options Placement and strategy.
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
  const floatingDimensions: Dimensions = {
    width: floatingRect.width,
    height: floatingRect.height,
  };

  let referenceRect = referenceViewport;
  if (strategy === "absolute") {
    const offsetParent = getOffsetParent(floating);
    if (offsetParent !== null) {
      referenceRect = toOffsetParentCoords(referenceViewport, offsetParent);
    }
  } else {
    const containingBlock = getContainingBlock(floating);
    if (containingBlock !== null) {
      referenceRect = toContainingBlockCoords(referenceViewport, containingBlock);
    }
  }

  const coords = computeBaseCoords({
    reference: referenceRect,
    floating: floatingDimensions,
    placement,
    rtl: isRtl(floating),
  });

  return {
    x: coords.x,
    y: coords.y,
    placement,
    strategy,
    rects: { reference: referenceViewport, floating: floatingRect },
    shift: { x: 0, y: 0 },
  };
}
