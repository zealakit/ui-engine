import type { Alignment, Coords, Dimensions, Placement, Rect, Side } from "./types.js";

/** Input for the pure base-coordinate function. */
export type BaseCoordsOptions = {
  /** Reference rect in the same coordinate space as the result. */
  reference: Rect;
  /** Floating dimensions. */
  floating: Dimensions;
  /** Preferred placement. Defaults to `"bottom"`. */
  placement?: Placement;
  /** Whether the floating element is in an RTL writing direction. */
  rtl?: boolean;
};

/**
 * Compute the base coordinates for a placement, before collision handling.
 *
 * Matches `@floating-ui/dom`: the floating element is centered on the cross
 * axis unless `-start`/`-end` is given, and for vertical sides RTL swaps
 * `start`/`end` (the floating element's direction decides). Horizontal sides
 * align on the vertical axis and are unaffected by RTL.
 *
 * @param options Reference rect, floating size, placement, and direction.
 * @returns Coordinates in the same space as `reference`.
 */
export function computeBaseCoords(options: BaseCoordsOptions): Coords {
  const placement = options.placement ?? "bottom";
  const [side, align = "center"] = placement.split("-") as [Side, Alignment?];
  const reference = options.reference;
  const floating = options.floating;
  const rtl = options.rtl ?? false;

  const centerX = reference.x + (reference.width - floating.width) / 2;
  const centerY = reference.y + (reference.height - floating.height) / 2;
  const startX = rtl ? reference.x + reference.width - floating.width : reference.x;
  const endX = rtl ? reference.x : reference.x + reference.width - floating.width;
  const alignX = align === "start" ? startX : align === "end" ? endX : centerX;

  let coords: Coords;

  switch (side) {
    case "top":
      coords = { x: alignX, y: reference.y - floating.height };
      break;
    case "bottom":
      coords = { x: alignX, y: reference.y + reference.height };
      break;
    case "left": {
      const y =
        align === "start"
          ? reference.y
          : align === "end"
            ? reference.y + reference.height - floating.height
            : centerY;
      coords = { x: reference.x - floating.width, y };
      break;
    }
    case "right": {
      const y =
        align === "start"
          ? reference.y
          : align === "end"
            ? reference.y + reference.height - floating.height
            : centerY;
      coords = { x: reference.x + reference.width, y };
      break;
    }
    default:
      // Exhaustive over `Side`; keep a safe fallback for bad runtime input.
      coords = { x: centerX, y: reference.y + reference.height };
  }

  // Normalize `-0` (from multiplying by 0) so deep equality and CSS are clean.
  return { x: coords.x === 0 ? 0 : coords.x, y: coords.y === 0 ? 0 : coords.y };
}
