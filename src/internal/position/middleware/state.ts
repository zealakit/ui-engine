import type {
  Coords,
  Dimensions,
  FlipOptions,
  OffsetOptions,
  Placement,
  Rect,
  ShiftOptions,
  Side,
} from "../types.js";
import { computeBaseCoords } from "../compute-coords.js";
import { offsetCoords } from "./offset.js";

/**
 * Immutable input for the middleware pipeline.
 *
 * All rects are in the same coordinate space (the floating element's offset
 * parent or fixed containing block) and `boundary` is converted the same way.
 */
export type MiddlewareState = {
  reference: Rect;
  floating: Dimensions;
  boundary: Rect;
  rtl: boolean;
  /** Current placement; `initialPlacement` is what the caller asked for. */
  placement: Placement;
  initialPlacement: Placement;
  offset: OffsetOptions;
  flip: FlipOptions;
  shift: ShiftOptions;
  padding: number;
};

/** A state that also carries coordinates. */
export type PositionedState = MiddlewareState & Coords;

/** The result of running the pipeline. */
export type MiddlewareResult = PositionedState & {
  /** Delta applied by the final shift step. */
  shift: Coords;
};

/** Side of a placement (`"top"`, `"bottom"`, ...). */
export function sideOf(placement: Placement): Side {
  return placement.split("-")[0] as Side;
}

/** Alignment of a placement, or `null` when it is centered. */
export function alignmentOf(placement: Placement): "start" | "end" | null {
  const [, align] = placement.split("-");
  return align === "start" || align === "end" ? align : null;
}

const OPPOSITE: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

/** The placement on the opposite side, keeping the alignment. */
export function oppositePlacement(placement: Placement): Placement {
  const side = sideOf(placement);
  return `${OPPOSITE[side]}${placement.slice(side.length)}` as Placement;
}

function oppositeAlignment(placement: Placement): Placement {
  if (placement.includes("start")) {
    return placement.replace("start", "end") as Placement;
  }
  if (placement.includes("end")) {
    return placement.replace("end", "start") as Placement;
  }
  return placement;
}

/**
 * floating-ui's expansion for aligned placements: alignment flip, opposite
 * side, opposite side with flipped alignment.
 */
export function expandedPlacements(placement: Placement): Placement[] {
  const opposite = oppositePlacement(placement);
  return [oppositeAlignment(placement), opposite, oppositeAlignment(opposite)];
}

/** The two sides perpendicular to the placement side. */
export function crossSides(placement: Placement): [Side, Side] {
  const side = sideOf(placement);
  return side === "top" || side === "bottom" ? ["left", "right"] : ["top", "bottom"];
}

/** Base + offset coordinates for a placement. */
export function coordsForPlacement(state: MiddlewareState, placement: Placement): Coords {
  const base = computeBaseCoords({
    reference: state.reference,
    floating: state.floating,
    placement,
    rtl: state.rtl,
  });
  const offset = offsetCoords({ placement, offset: state.offset, rtl: state.rtl });
  return { x: base.x + offset.x, y: base.y + offset.y };
}

/**
 * Overflow of the positioned floating element against the boundary.
 *
 * Positive values mean the element crosses that side; padding shrinks the
 * usable boundary (matching `detectOverflow`).
 */
export function detectOverflow(
  state: Pick<MiddlewareState, "boundary" | "floating"> & Coords,
  padding: number,
): Record<Side, number> {
  const { x, y, floating, boundary } = state;

  return {
    top: boundary.y + padding - y,
    left: boundary.x + padding - x,
    bottom: y + floating.height - (boundary.y + boundary.height - padding),
    right: x + floating.width - (boundary.x + boundary.width - padding),
  };
}
