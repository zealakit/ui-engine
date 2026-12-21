export { announce, clearAnnouncements } from "./announcer/index.js";
export type { AnnounceOptions } from "./announcer/index.js";
export { createId } from "./id/index.js";
export { createLayer, getTopLayer, subscribeLayers } from "./internal/layer/index.js";
export { createRegion, getOwningRegion } from "./internal/regions.js";
export type { RegionHandle, RegionOptions } from "./internal/regions.js";
export { createModalBackground } from "./internal/modal-background.js";
export type { ModalBackgroundOptions } from "./internal/modal-background.js";
export { createScrollLock } from "./scroll-lock/index.js";
export {
  createFocusScope,
  focusElement,
  getFocusableElements,
  getModality,
  isFocusable,
  subscribeModality,
} from "./internal/focus/index.js";
export type {
  FocusInitialTarget,
  FocusScopeHandle,
  FocusScopeOptions,
  Modality,
} from "./internal/focus/types.js";
export type {
  Cleanup,
  Politeness,
  DismissReason,
  ElementSource,
  LayerDismissOptions,
  LayerHandle,
  LayerOptions,
  OutsidePressPredicate,
} from "./types/index.js";
