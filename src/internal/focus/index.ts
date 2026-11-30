export { createFocusScope } from "./create-focus-scope.js";
export type { FocusInitialTarget, FocusScopeHandle, FocusScopeOptions, Modality } from "./types.js";
export {
  focusElement,
  getDeepActiveElement,
  getFocusableCandidates,
  getFocusableElements,
  isElementVisible,
  isFocusable,
} from "./focusable.js";
export { getModality, subscribeModality } from "./modality.js";
