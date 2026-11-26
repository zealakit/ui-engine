import type { Side } from "../types.js";
import { detectOverflow, sideOf, type PositionedState } from "./state.js";

function oppositeAxis(axis: "x" | "y"): "x" | "y" {
  return axis === "x" ? "y" : "x";
}

/**
 * Clamp the floating element inside the boundary.
 *
 * Matches `@floating-ui/dom`'s `shift()`: the "main" axis is the axis
 * perpendicular to the placement side (so a bottom placement clamps
 * horizontally), and the placement's own axis is only clamped when
 * `crossAxis: true`. `limiter` is not implemented (D11).
 *
 * @param state Positioned state after flip.
 * @returns The state with shifted coordinates.
 */
export function applyShift(state: PositionedState): PositionedState {
  if (state.shift === false) {
    return state;
  }

  const options = state.shift === true ? {} : state.shift;
  const checkMainAxis = options.mainAxis ?? true;
  const checkCrossAxis = options.crossAxis ?? false;
  const padding = options.padding ?? state.padding;
  const overflow = detectOverflow(state, padding);

  const crossAxis: "x" | "y" = isVerticalSide(sideOf(state.placement)) ? "y" : "x";
  const mainAxis = oppositeAxis(crossAxis);

  let x = state.x;
  let y = state.y;

  const clampCoord = (axis: "x" | "y", coord: number): number => {
    const min = coord + overflow[axis === "y" ? "top" : "left"];
    const max = coord - overflow[axis === "y" ? "bottom" : "right"];
    return Math.max(min, Math.min(max, coord));
  };

  if (checkMainAxis) {
    if (mainAxis === "x") {
      x = clampCoord("x", x);
    } else {
      y = clampCoord("y", y);
    }
  }
  if (checkCrossAxis) {
    if (crossAxis === "x") {
      x = clampCoord("x", x);
    } else {
      y = clampCoord("y", y);
    }
  }

  return { ...state, x, y };
}

function isVerticalSide(side: Side): boolean {
  return side === "top" || side === "bottom";
}
