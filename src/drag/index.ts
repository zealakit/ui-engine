export { createDragSession } from "./create-drag-session.js";
export { autoScrollSpeed, autoScrollStep, createAutoScroll } from "./auto-scroll.js";
export { clampPoint, getDropZone, snapToGrid, snapToStep } from "./helpers.js";
export { cancelActiveGesture, claimGesture, getActiveGesture } from "../internal/gestures.js";
export type { GestureClaim, GestureInfo, GestureOptions } from "../internal/gestures.js";
export {
  acquireInteractionLock,
  releaseInteractionLocksFor,
} from "../internal/interaction-lock.js";
export type { InteractionLock, InteractionLockOptions } from "../internal/interaction-lock.js";
export type {
  AutoScrollHandle,
  AutoScrollOptions,
  DragAxis,
  DragMoveContext,
  DragPoint,
  DragSessionHandle,
  DragSessionOptions,
  DragStartContext,
  DropZone,
  DropZoneOptions,
} from "./types.js";
