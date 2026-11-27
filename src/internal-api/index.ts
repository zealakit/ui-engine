/**
 * Internal entry for Zealakit packages (D36).
 *
 * Nothing here is public API: it has no SemVer guarantee, is not part of the
 * root barrel or the README API overview, and is not in the generated docs.
 * Packages import it by name (`@zealakit/ui-engine/internal`) so they share one
 * typed contract instead of reading `globalThis`.
 */
export { cancelActiveGesture, claimGesture, getActiveGesture } from "../internal/gestures.js";
export type { GestureClaim, GestureInfo, GestureOptions } from "../internal/gestures.js";
/** @deprecated Use the root `@zealakit/ui-engine` export instead. Removed in 1.0.0. */
export { createRegion, getOwningRegion } from "../internal/regions.js";
/** @deprecated Use the root `@zealakit/ui-engine` export instead. Removed in 1.0.0. */
export type { RegionHandle, RegionOptions } from "../internal/regions.js";
export {
  acquireInteractionLock,
  releaseInteractionLocksFor,
} from "../internal/interaction-lock.js";
export type { InteractionLock, InteractionLockOptions } from "../internal/interaction-lock.js";
