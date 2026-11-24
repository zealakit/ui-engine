export { computePosition } from "./compute-position.js";
export { computeBaseCoords } from "./compute-coords.js";
export {
  getClippingRect,
  getContainingBlock,
  getFloatingRect,
  getOffsetParent,
  getReferenceRect,
  getViewportRect,
  isRtl,
  toContainingBlockCoords,
  toOffsetParentCoords,
} from "./dom.js";
export type {
  Alignment,
  Coords,
  Dimensions,
  Placement,
  PositionBoundary,
  PositionOptions,
  PositionReference,
  PositionResult,
  Rect,
  Side,
  Strategy,
  VirtualReference,
} from "./types.js";
export type { BaseCoordsOptions } from "./compute-coords.js";
export { runMiddleware } from "./middleware/index.js";
export { offsetCoords } from "./middleware/offset.js";
export type { MiddlewareResult, MiddlewareState, PositionedState } from "./middleware/index.js";
export type { FlipOptions, OffsetOptions, ShiftOptions } from "./types.js";
