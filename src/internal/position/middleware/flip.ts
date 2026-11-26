import {
  coordsForPlacement,
  crossSides,
  detectOverflow,
  expandedPlacements,
  oppositePlacement,
  sideOf,
  type PositionedState,
} from "./state.js";

/**
 * Try the preferred placement, then the fallbacks in order.
 *
 * Mirrors `@floating-ui/dom`'s `flip()`: a placement fits when every checked
 * side has no positive overflow. When nothing fits, `"bestFit"` keeps the
 * candidate with the least total positive overflow and `"initialPlacement"`
 * keeps the preferred one.
 *
 * @param state Positioned state (coordinates already include offset).
 * @returns The state with a possibly changed placement and its coordinates.
 */
export function applyFlip(state: PositionedState): PositionedState {
  if (state.flip === false) {
    return state;
  }

  const options = state.flip === true ? {} : state.flip;
  const checkMainAxis = options.mainAxis ?? true;
  const checkCrossAxis = options.crossAxis ?? true;
  const fallbackStrategy = options.fallbackStrategy ?? "bestFit";
  const padding = options.padding ?? state.padding;
  const initial = state.initialPlacement;
  const fallbackPlacements =
    options.fallbackPlacements ??
    (sideOf(initial) === initial ? [oppositePlacement(initial)] : expandedPlacements(initial));

  const attempts = [initial, ...fallbackPlacements].map((placement) => {
    const coords = coordsForPlacement(state, placement);
    const overflow = detectOverflow({ ...state, ...coords }, padding);
    const checked: number[] = [];

    if (checkMainAxis) {
      checked.push(overflow[sideOf(placement)]);
    }
    if (checkCrossAxis) {
      for (const side of crossSides(placement)) {
        checked.push(overflow[side]);
      }
    }

    return { placement, coords, checked };
  });

  const fitting = attempts.find((attempt) => attempt.checked.every((value) => value <= 0));
  if (fitting !== undefined) {
    return { ...state, placement: fitting.placement, ...fitting.coords };
  }

  const chosen =
    fallbackStrategy === "initialPlacement"
      ? attempts[0]
      : attempts.reduce((best, attempt) =>
          totalOverflow(attempt.checked) < totalOverflow(best.checked) ? attempt : best,
        );

  if (chosen === undefined) {
    return state;
  }

  return { ...state, placement: chosen.placement, ...chosen.coords };
}

function totalOverflow(values: readonly number[]): number {
  return values.reduce((total, value) => total + Math.max(0, value), 0);
}
