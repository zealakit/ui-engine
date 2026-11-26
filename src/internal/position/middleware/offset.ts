import type { Coords, OffsetOptions, Placement } from "../types.js";
import { alignmentOf, sideOf } from "./state.js";

/**
 * Offset coordinates, matching `@floating-ui/core`'s `offset()` conversion.
 *
 * The main axis moves away from the reference; the cross axis moves sideways.
 * `alignmentAxis` replaces the cross-axis value for aligned placements and is
 * negated for `-end`. RTL negates the cross axis for vertical placements.
 *
 * @param input Placement, offset options, and writing direction.
 * @returns The delta to add to the base coordinates.
 */
export function offsetCoords(input: {
  placement: Placement;
  offset: OffsetOptions;
  rtl: boolean;
}): Coords {
  const options = input.offset;
  const mainAxis = typeof options === "number" ? options : (options.mainAxis ?? 0);
  let crossAxis = typeof options === "number" ? 0 : (options.crossAxis ?? 0);
  const alignmentAxis = typeof options === "number" ? null : (options.alignmentAxis ?? null);

  const side = sideOf(input.placement);
  const alignment = alignmentOf(input.placement);
  const isVertical = side === "top" || side === "bottom";
  const mainAxisMultiplier = side === "top" || side === "left" ? -1 : 1;
  const crossAxisMultiplier = input.rtl && isVertical ? -1 : 1;

  if (alignment !== null && typeof alignmentAxis === "number") {
    crossAxis = alignment === "end" ? alignmentAxis * -1 : alignmentAxis;
  }

  const coords = isVertical
    ? { x: crossAxis * crossAxisMultiplier, y: mainAxis * mainAxisMultiplier }
    : { x: mainAxis * mainAxisMultiplier, y: crossAxis * crossAxisMultiplier };

  return { x: coords.x === 0 ? 0 : coords.x, y: coords.y === 0 ? 0 : coords.y };
}
