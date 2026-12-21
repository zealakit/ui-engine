import type { Cleanup, Modality } from "../../types/index.js";
import {
  getFocusScopesState,
  releaseModalityTracking,
  retainModalityTracking,
} from "../focus-scopes.js";

/**
 * The input modality most recently used by the user (§5 rule 5).
 *
 * Before any input this is `"keyboard"` (D7), so focus rings show until the
 * user proves otherwise.
 *
 * @example
 * document.documentElement.dataset.input = getModality();
 */
export function getModality(): Modality {
  if (typeof document === "undefined") {
    return "keyboard";
  }
  return getFocusScopesState().modality;
}

/**
 * Observe modality changes.
 *
 * The listener runs only when the value changes, and subscribing starts the
 * shared modality tracking: the first subscriber attaches three hub listeners,
 * the last cleanup detaches them (P1). Cleanup is idempotent.
 *
 * @param listener Called with the new modality.
 * @returns Idempotent cleanup.
 *
 * @example
 * const stop = subscribeModality((modality) => {
 *   html.dataset.input = modality;
 * });
 * stop();
 */
export function subscribeModality(listener: (modality: Modality) => void): Cleanup {
  if (typeof document === "undefined") {
    return () => {};
  }
  const state = getFocusScopesState();
  state.modalitySubscribers.add(listener);
  retainModalityTracking();

  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.modalitySubscribers.delete(listener);
    releaseModalityTracking();
  };
}
