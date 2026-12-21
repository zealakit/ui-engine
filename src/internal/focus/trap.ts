import type { FocusScopeRecord } from "../focus-scopes.js";
import { composedContains } from "../composed.js";
import { resolveElement } from "../element-source.js";
import { getFocusScopesState, getTopScope } from "../focus-scopes.js";
import {
  firstVisibleElement,
  focusElement,
  getDeepActiveElement,
  getFocusableCandidates,
  lastVisibleElement,
} from "./focusable.js";

/**
 * Keep Tab inside a trapping focus scope (§5 rule 4).
 *
 * Runs from the shared `keydown` listener, which is the only non-passive engine
 * listener: `preventDefault()` is what stops the browser from leaving the
 * container.
 *
 * Visibility is checked from each end only (D9), after the DOM query and before
 * any focus change, so the hot path reads layout at most twice (P3).
 *
 * @param event The keydown event from the shared listener.
 */
export function handleTabKey(event: KeyboardEvent): void {
  if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) {
    return;
  }

  if (event.defaultPrevented) {
    return;
  }

  const state = getFocusScopesState();
  const top = getTopScope(state);
  if (top === null || top.paused || top.options.trap !== true) {
    return;
  }

  const container = resolveElement(top.options.container);
  if (container === null) {
    return;
  }

  const candidates = getFocusableCandidates(container);
  const first = firstVisibleElement(candidates);
  const last = lastVisibleElement(candidates);

  // §5 rule 4: no tabbable element, keep focus on the container (it needs
  // tabindex="-1"; activation already warned when it cannot take focus).
  if (first === null || last === null) {
    event.preventDefault();
    focusElement(container);
    return;
  }

  const active = getDeepActiveElement();
  const inside = active !== null && composedContains(container, active);
  const inShadow = active !== null && active.getRootNode() !== container.getRootNode();
  const isCandidate = active !== null && candidates.includes(active as HTMLElement);
  const isLightNonCandidate = !inShadow && !isCandidate;

  if (event.shiftKey) {
    if (!inside || isLightNonCandidate || active === first) {
      event.preventDefault();
      focusElement(last);
    }
    return;
  }

  if (!inside || isLightNonCandidate || active === last) {
    event.preventDefault();
    focusElement(first);
  }
}

/**
 * Move focus back inside a trapping scope.
 *
 * Used by the focus guard: prefer the last element focused inside the container,
 * then the first visible tabbable, then the container itself.
 *
 * @param record The trapping scope.
 * @param container Its resolved container.
 */
export function restoreFocusInside(record: FocusScopeRecord, container: HTMLElement): void {
  const last = record.lastFocused;
  if (last !== null && focusElement(last)) {
    return;
  }

  const first = firstVisibleElement(getFocusableCandidates(container));
  if (first !== null && focusElement(first)) {
    return;
  }

  focusElement(container);
}
