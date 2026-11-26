/**
 * Focus module type surface.
 *
 * The declarations live in `src/types/focus.ts` because `internal/` must be able
 * to reference them without importing a public subpath (§2.3); this barrel keeps
 * the focus module's type surface in one place.
 */
export type {
  FocusInitialTarget,
  FocusScopeHandle,
  FocusScopeOptions,
  Modality,
} from "../../types/index.js";
