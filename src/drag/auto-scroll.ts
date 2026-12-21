import type { AutoScrollHandle, AutoScrollOptions, DragPoint } from "./types.js";

const DEFAULT_EDGE_SIZE = 40;
const DEFAULT_MAX_SPEED = 20;

/**
 * Compute linear auto-scroll speed in pixels per frame for a distance from an edge (`E40`).
 *
 * @param distance Distance in pixels from the container edge.
 * @param edgeSize Activation band width in pixels. Defaults to `40`.
 * @param maxSpeed Maximum pixels per frame. Defaults to `20`.
 * @returns Scroll speed (`0` when outside the edge band).
 */
export function autoScrollSpeed(
  distance: number,
  edgeSize: number = DEFAULT_EDGE_SIZE,
  maxSpeed: number = DEFAULT_MAX_SPEED,
): number {
  if (edgeSize <= 0 || maxSpeed <= 0) return 0;
  const d = Math.max(0, distance);
  return d >= edgeSize ? 0 : Math.round(maxSpeed * (1 - d / edgeSize));
}

/**
 * Compute per-frame scroll deltas for `point` relative to `container`'s rect (`E40`).
 *
 * @param container Scrollable container, or `null`.
 * @param point Pointer position in client coordinates.
 * @param options Axis, edge size, and max speed.
 * @returns Pixel deltas `{ x, y }` to add to `scrollLeft` / `scrollTop`.
 */
export function autoScrollStep(
  container: HTMLElement | null,
  point: DragPoint,
  options: Omit<AutoScrollOptions, "container"> = {},
): DragPoint {
  if (!container) return { x: 0, y: 0 };
  const axis = options.axis ?? "both";
  const edgeSize = options.edgeSize ?? DEFAULT_EDGE_SIZE;
  const maxSpeed = options.maxSpeed ?? DEFAULT_MAX_SPEED;
  const rect = container.getBoundingClientRect();

  const x =
    axis === "y"
      ? 0
      : autoScrollSpeed(point.x - rect.left, edgeSize, maxSpeed) * -1 +
        autoScrollSpeed(rect.right - point.x, edgeSize, maxSpeed);
  const y =
    axis === "x"
      ? 0
      : autoScrollSpeed(point.y - rect.top, edgeSize, maxSpeed) * -1 +
        autoScrollSpeed(rect.bottom - point.y, edgeSize, maxSpeed);

  return { x, y };
}

/**
 * Create a stateless edge auto-scroll helper driven by an external frame loop (`E40`, `NP9`).
 *
 * @param options Container source and scroll settings.
 * @returns Handle with `update(point)` and `stop()`.
 */
export function createAutoScroll(options: AutoScrollOptions): AutoScrollHandle {
  const stepOptions: Omit<AutoScrollOptions, "container"> = {
    ...(options.axis !== undefined ? { axis: options.axis } : {}),
    ...(options.edgeSize !== undefined ? { edgeSize: options.edgeSize } : {}),
    ...(options.maxSpeed !== undefined ? { maxSpeed: options.maxSpeed } : {}),
  };

  return {
    update(point: DragPoint): DragPoint {
      const container =
        typeof options.container === "function" ? options.container() : options.container;
      if (!container) return { x: 0, y: 0 };
      const delta = autoScrollStep(container, point, stepOptions);
      const prevX = container.scrollLeft;
      const prevY = container.scrollTop;
      if (delta.x !== 0) container.scrollLeft += delta.x;
      if (delta.y !== 0) container.scrollTop += delta.y;
      return {
        x: container.scrollLeft - prevX,
        y: container.scrollTop - prevY,
      };
    },
    stop(): void {},
  };
}
