import type { ElementSource, FocusScopeHandle, FocusScopeOptions } from "../../types/index.js";
import type { FocusScopeRecord, FocusScopesState } from "../focus-scopes.js";
import { composedContains } from "../composed.js";
import { devWarn } from "../dev.js";
import { resolveElement } from "../element-source.js";
import {
  getFocusScopesState,
  getTopScope,
  normalizeFocusScopeOptions,
  releaseModalityTracking,
  retainModalityTracking,
} from "../focus-scopes.js";
import { nextId } from "../ids.js";
import { findRecord, getLayersState } from "../layers.js";
import {
  focusElement,
  getDeepActiveElement,
  getFocusableElements,
  isFocusable,
} from "./focusable.js";
import { syncFocusListeners } from "./sync-listeners.js";

/**
 * Create a focus scope.
 *
 * Building a scope does not move focus or touch the stack: call `activate()`.
 * Activation pauses the scope currently on top, pushes this one, retains the
 * shared modality tracking, and applies `initialFocus`. Deactivation resumes the
 * scope below and returns focus per §5 rules 2 and 3.
 *
 * @param options Container, trap, and focus-return policy.
 * @returns A handle to activate and deactivate the scope.
 *
 * @example
 * const scope = createFocusScope({ container: dialog, trap: true });
 * scope.activate();
 * // later
 * scope.deactivate();
 */
export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle {
  const state = getFocusScopesState();
  const id = nextId("focus-scope");

  // `record` is assigned before any handle method can run, so the closures below
  // always observe a complete record.
  let record: FocusScopeRecord;

  const handle: FocusScopeHandle = {
    get active(): boolean {
      return record.active;
    },
    activate(): void {
      activateScope(state, record);
    },
    deactivate(deactivateOptions?: { returnFocus?: boolean }): void {
      deactivateScope(state, record, deactivateOptions);
    },
  };

  record = {
    id,
    handle,
    options: normalizeFocusScopeOptions(options),
    active: false,
    paused: false,
    restoreTarget: null,
    lastFocused: null,
    focusOutTimer: null,
  };

  return handle;
}

/**
 * Push a scope and move focus in (§5 rules 1, 4 and D22).
 *
 * Without a `document` this is a no-op: the handle stays inactive, which is what
 * server rendering needs.
 */
function activateScope(state: FocusScopesState, record: FocusScopeRecord): void {
  if (record.active) {
    return;
  }

  if (typeof document === "undefined") {
    return;
  }

  const top = getTopScope(state);
  if (top !== null) {
    top.paused = true;
  }

  record.restoreTarget = captureRestoreTarget(record.options.returnFocus);
  state.stack.push(record);
  record.active = true;
  record.paused = false;

  retainModalityTracking();

  const container = resolveElement(record.options.container);
  if (container === null) {
    warnMissingContainer(record);
  } else {
    applyInitialFocus(record, container);
  }

  syncFocusListeners(state);
}

/**
 * Capture where focus should return.
 *
 * `returnFocus: true` stores the element that has focus now (nothing for
 * `body`); an explicit `ElementSource` is stored as-is and resolved later, when
 * the caller's element may exist.
 */
function captureRestoreTarget(
  returnFocus: FocusScopeRecord["options"]["returnFocus"],
): ElementSource | null {
  if (returnFocus === false) {
    return null;
  }

  if (returnFocus === true) {
    const active = getDeepActiveElement();
    if (active === null || active === document.body || active === document.documentElement) {
      return null;
    }
    return active as HTMLElement;
  }

  return returnFocus;
}

/** §5 `initialFocus` table, with D22 short-circuiting when focus is already in. */
function applyInitialFocus(record: FocusScopeRecord, container: HTMLElement): void {
  const active = getDeepActiveElement();
  if (active !== null && composedContains(container, active)) {
    return;
  }

  const initial = record.options.initialFocus;

  if (initial === "none") {
    return;
  }

  if (initial === "container") {
    if (!focusElement(container)) {
      warnContainerNotFocusable(record);
    }
    return;
  }

  if (initial === "first") {
    focusFirstIn(record, container);
    return;
  }

  const explicit = resolveElement(initial);
  if (explicit !== null && isFocusable(explicit) && focusElement(explicit)) {
    return;
  }

  focusFirstIn(record, container);
}

/** First tabbable element, else the container (§5 rule 4). */
function focusFirstIn(record: FocusScopeRecord, container: HTMLElement): void {
  const [first] = getFocusableElements(container);
  if (first !== undefined && focusElement(first)) {
    return;
  }

  if (!focusElement(container)) {
    warnContainerNotFocusable(record);
  }
}

/**
 * Pop a scope and return focus (§5 rules 2 and 3).
 *
 * Out-of-order deactivation is allowed: removing a lower scope leaves the top
 * scope untouched. Pending timers and element references are cleared so nothing
 * keeps the nodes alive (P4, P1).
 */
function deactivateScope(
  state: FocusScopesState,
  record: FocusScopeRecord,
  options?: { returnFocus?: boolean },
): void {
  if (!record.active) {
    return;
  }

  const wasTop = state.stack[state.stack.length - 1] === record;
  const index = state.stack.indexOf(record);
  if (index !== -1) {
    state.stack.splice(index, 1);
  }

  record.active = false;
  record.paused = false;

  if (record.focusOutTimer !== null) {
    clearTimeout(record.focusOutTimer);
    record.focusOutTimer = null;
  }

  const newTop = getTopScope(state);
  if (wasTop && newTop !== null) {
    newTop.paused = false;
  }

  const restoreTarget = record.restoreTarget;
  record.restoreTarget = null;
  record.lastFocused = null;

  if (shouldReturnFocus(record, options)) {
    returnFocus(record, restoreTarget, newTop);
  }

  releaseModalityTracking();
  syncFocusListeners(state);
}

/**
 * §5 rule 3: do not steal focus when the user has already moved on.
 *
 * Focus must still be inside the scope (or on `body`/nothing) for the return to
 * happen.
 */
function shouldReturnFocus(record: FocusScopeRecord, options?: { returnFocus?: boolean }): boolean {
  if (record.options.returnFocus === false || options?.returnFocus === false) {
    return false;
  }

  if (typeof document === "undefined") {
    return false;
  }

  const active = getDeepActiveElement();
  if (active === null || active === document.body || active === document.documentElement) {
    return true;
  }

  const container = resolveElement(record.options.container);
  if (container === null) {
    return true;
  }

  return composedContains(container, active);
}

/**
 * Try the §5 rule 2 targets in order, then fall back to blurring to `body` (E9).
 */
function returnFocus(
  record: FocusScopeRecord,
  restoreTarget: ElementSource | null,
  newTop: FocusScopeRecord | null,
): void {
  const candidates: (Element | null)[] = [resolveElement(restoreTarget)];

  if (newTop !== null) {
    candidates.push(resolveElement(newTop.options.container));
  }

  candidates.push(parentLayerElement(record));

  for (const candidate of candidates) {
    if (candidate !== null && focusElement(candidate)) {
      return;
    }
  }

  blurActiveElement();
}

/** E9 step 3: the element of the linked layer's parent layer. */
function parentLayerElement(record: FocusScopeRecord): Element | null {
  const layer = record.options.layer;
  if (layer === null) {
    return null;
  }

  const layers = getLayersState();
  const layerRecord = findRecord(layers, layer);
  const parent = layerRecord?.options.parent ?? null;
  if (parent === null) {
    return null;
  }

  const parentRecord = findRecord(layers, parent);
  return parentRecord === null ? null : resolveElement(parentRecord.options.element);
}

/** E9 last resort: blur so focus lands on `body`. Never throws. */
function blurActiveElement(): void {
  const active = getDeepActiveElement();
  if (active === null) {
    return;
  }

  const blur = (active as HTMLElement).blur;
  if (typeof blur === "function") {
    blur.call(active);
  }
}

/**
 * Report a container that never resolved, e.g. a getter that returned `null`.
 *
 * The dev gate is inlined so production bundles drop the message text (Q6).
 */
function warnMissingContainer(record: FocusScopeRecord): void {
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `focus-scope-missing-container:${record.id}`,
      () =>
        `Focus scope "${record.id}" could not resolve its container; focus was not moved (§5 rule 4).`,
    );
  }
}

/**
 * Report a container that cannot take focus when it is the fallback target
 * (§5 rule 4: it needs `tabindex="-1"`). Same inlined dev gate (Q6).
 */
function warnContainerNotFocusable(record: FocusScopeRecord): void {
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `focus-scope-container-tabindex:${record.id}`,
      () =>
        `Focus scope "${record.id}" has no tabbable element and its container is not focusable; add tabindex="-1" (§5 rule 4).`,
    );
  }
}
