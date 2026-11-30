import { applyFlip } from "./flip.js";
import { applyShift } from "./shift.js";
import { coordsForPlacement, type MiddlewareResult, type MiddlewareState } from "./state.js";

/**
 * Run the fixed middleware order: base + offset, flip, shift.
 *
 * There is no user-supplied middleware array (smaller API; no consumer needs
 * custom middleware).
 *
 * @param state Measured, coordinate-space state.
 * @returns Coordinates, final placement, and the applied shift delta.
 */
export function runMiddleware(state: MiddlewareState): MiddlewareResult {
  const initial = coordsForPlacement(state, state.placement);
  const flipped = applyFlip({ ...state, ...initial });
  const shifted = applyShift(flipped);

  return {
    ...state,
    placement: shifted.placement,
    x: shifted.x,
    y: shifted.y,
    shift: { x: shifted.x - flipped.x, y: shifted.y - flipped.y },
  };
}

export { applyFlip } from "./flip.js";
export { applyShift } from "./shift.js";
export { coordsForPlacement, detectOverflow } from "./state.js";
export type { MiddlewareResult, MiddlewareState, PositionedState } from "./state.js";
