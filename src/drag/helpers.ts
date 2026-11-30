import type { DragPoint, DropZone, DropZoneOptions } from "./types.js";

/**
 * Clamp `point` within optional axis bounds (`E38`).
 *
 * @param point Coordinates to clamp.
 * @param bounds Optional min/max limits per axis.
 * @returns Clamped coordinates.
 */
export function clampPoint(
  point: DragPoint,
  bounds: { minX?: number; maxX?: number; minY?: number; maxY?: number },
): DragPoint {
  let x = point.x;
  let y = point.y;
  if (bounds.minX !== undefined && x < bounds.minX) x = bounds.minX;
  if (bounds.maxX !== undefined && x > bounds.maxX) x = bounds.maxX;
  if (bounds.minY !== undefined && y < bounds.minY) y = bounds.minY;
  if (bounds.maxY !== undefined && y > bounds.maxY) y = bounds.maxY;
  return { x, y };
}

/**
 * Snap a scalar `value` to the nearest multiple of `step` relative to `origin` (`E38`).
 *
 * @param value Input coordinate or size.
 * @param step Grid step (`<= 0` returns `value` unchanged).
 * @param origin Optional origin offset. Defaults to `0`.
 * @returns Snapped value.
 */
export function snapToStep(value: number, step: number, origin = 0): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  return origin + Math.round((value - origin) / step) * step;
}

/**
 * Snap a 2D `point` to a uniform or per-axis grid (`E38`).
 *
 * @param point Coordinates to snap.
 * @param grid Step size (scalar or `{ x, y }`).
 * @param origin Optional origin offset. Defaults to `{ x: 0, y: 0 }`.
 * @returns Snapped coordinates.
 */
export function snapToGrid(
  point: DragPoint,
  grid: number | DragPoint,
  origin: DragPoint = { x: 0, y: 0 },
): DragPoint {
  const stepX = typeof grid === "number" ? grid : grid.x;
  const stepY = typeof grid === "number" ? grid : grid.y;
  return {
    x: snapToStep(point.x, stepX, origin.x),
    y: snapToStep(point.y, stepY, origin.y),
  };
}

/**
 * Compute whether `point` falls `"before"`, `"inside"`, or `"after"` `rect` (`E39`).
 *
 * @param rect Target bounding rectangle.
 * @param point Pointer coordinates in the same coordinate space as `rect`.
 * @param options Axis, inside allowance, ratio, and writing direction.
 * @returns Drop zone classification.
 */
export function getDropZone(
  rect: { x: number; y: number; width: number; height: number },
  point: DragPoint,
  options: DropZoneOptions = {},
): DropZone {
  const axis = options.axis ?? "y";
  const inside = options.inside ?? false;
  const direction = options.direction ?? "ltr";

  const start = axis === "x" ? rect.x : rect.y;
  const size = axis === "x" ? rect.width : rect.height;
  const pos = axis === "x" ? point.x : point.y;

  if (size <= 0) return "before";

  let ratio = (pos - start) / size;
  if (axis === "x" && direction === "rtl") {
    ratio = 1 - ratio;
  }

  if (!inside) {
    return ratio < 0.5 ? "before" : "after";
  }

  const rawInside = options.insideRatio ?? 0.5;
  const insideRatio = Math.max(0, Math.min(1, rawInside));
  const edge = (1 - insideRatio) / 2;

  if (ratio < edge) return "before";
  if (ratio > 1 - edge) return "after";
  return "inside";
}
