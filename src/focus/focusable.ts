/**
 * Stateless focus helpers (spec §5).
 *
 * The implementation lives in `internal/focusable.ts` so the `/keyboard`
 * subpath can share focusability and `focusElement` without importing `focus/`
 * (subpaths may import only their own files, `types/`, and `internal/`).
 */
export {
  firstVisibleElement,
  focusElement,
  getDeepActiveElement,
  getFocusableCandidates,
  getFocusableElements,
  isElementVisible,
  isFocusable,
  lastVisibleElement,
} from "../internal/focusable.js";
