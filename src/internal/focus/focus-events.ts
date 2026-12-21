import type { FocusScopeRecord, FocusScopesState } from "../focus-scopes.js";
import { composedContains } from "../composed.js";
import { resolveElement } from "../element-source.js";
import { getFocusScopesState, getTopScope } from "../focus-scopes.js";
import { dispatchDismiss, findRecord, getLayersState, isInsideLayerTarget } from "../layers.js";
import { getDeepActiveElement } from "./focusable.js";
import { restoreFocusInside } from "./trap.js";

/**
 * Handle `focusin`: track the last focused element, run the trap guard, then
 * report focus-outside.
 *
 * Order matters (plan 02-3 step 3.3): a trapping scope moves focus back first
 * and never also dispatches `"focus-outside"`, so a dialog cannot dismiss itself
 * while defending its trap.
 *
 * @param event The focus event from the shared capture listener.
 */
export function handleFocusIn(event: FocusEvent): void {
  const state = getFocusScopesState();
  const target =
    (typeof event.composedPath === "function" ? event.composedPath()[0] : null) ?? event.target;

  rememberLastFocused(state, target);

  const top = getTopScope(state);
  if (top === null) {
    return;
  }

  if (top.options.trap === true) {
    const container = resolveElement(top.options.container);
    if (container !== null && !containsTarget(container, target)) {
      restoreFocusInside(top, container);
      return;
    }
  }

  dismissOnFocusOutside(top, event, target);
}

/**
 * Remember the deepest active scope that contains the target.
 *
 * The trap guard uses this to restore focus after a programmatic focus that
 * escapes the container.
 */
function rememberLastFocused(state: FocusScopesState, target: EventTarget | null): void {
  const node = toNode(target);
  if (node === null) {
    return;
  }

  for (let index = state.stack.length - 1; index >= 0; index -= 1) {
    const record = state.stack[index];
    if (record === undefined || !record.active) {
      continue;
    }

    const container = resolveElement(record.options.container);
    if (container !== null && composedContains(container, node)) {
      record.lastFocused = node as HTMLElement;
      return;
    }
  }
}

/**
 * §5 `layer` option + E8: dismiss the linked layer when focus leaves both the
 * scope container and the layer's region.
 */
function dismissOnFocusOutside(
  top: FocusScopeRecord,
  event: FocusEvent,
  target: EventTarget | null,
): void {
  const layer = top.options.layer;
  if (layer === null) {
    return;
  }

  const container = resolveElement(top.options.container);
  if (container !== null && containsTarget(container, target)) {
    return;
  }

  const layers = getLayersState();
  const layerRecord = findRecord(layers, layer);
  if (layerRecord === null || layerRecord.options.dismiss.focusOutside !== true) {
    return;
  }

  if (isInsideLayerTarget(layerRecord, target, layers)) {
    return;
  }

  dispatchDismiss(layerRecord, "focus-outside", event);
}

/**
 * Handle `focusout` for E8: a cross-origin iframe receives no page events, but
 * focusing it does move `document.activeElement` to the iframe element.
 *
 * Only a `focusout` with no `relatedTarget` is interesting; then one deferred
 * check decides whether an iframe outside the scope and layer took focus. The
 * timer is stored on the record so deactivation cancels it (P1).
 *
 * @param event The focus event from the shared capture listener.
 */
export function handleFocusOut(event: FocusEvent): void {
  if (event.relatedTarget !== null) {
    return;
  }

  const state = getFocusScopesState();
  const top = getTopScope(state);
  if (top === null) {
    return;
  }

  const container = resolveElement(top.options.container);
  const target =
    (typeof event.composedPath === "function" ? event.composedPath()[0] : null) ?? event.target;
  if (container === null || !containsTarget(container, target)) {
    return;
  }

  if (!isFocusOutsideEnabled(top)) {
    return;
  }

  if (top.focusOutTimer !== null) {
    clearTimeout(top.focusOutTimer);
  }

  top.focusOutTimer = setTimeout(() => {
    top.focusOutTimer = null;
    checkIframeFocus(top);
  }, 0);
}

function checkIframeFocus(record: FocusScopeRecord): void {
  if (typeof document === "undefined" || !record.active) {
    return;
  }

  const active = getDeepActiveElement();
  // `body` means the window lost focus (tab switch); do nothing (E8).
  if (active === null || active === document.body || active === document.documentElement) {
    return;
  }

  if (active.tagName !== "IFRAME") {
    return;
  }

  const container = resolveElement(record.options.container);
  if (container !== null && containsTarget(container, active)) {
    return;
  }

  const layer = record.options.layer;
  if (layer === null) {
    return;
  }

  const layers = getLayersState();
  const layerRecord = findRecord(layers, layer);
  if (layerRecord === null || layerRecord.options.dismiss.focusOutside !== true) {
    return;
  }

  if (isInsideLayerTarget(layerRecord, active, layers)) {
    return;
  }

  dispatchDismiss(layerRecord, "focus-outside");
}

/** Whether the linked layer asks for focus-outside dismissal. */
function isFocusOutsideEnabled(record: FocusScopeRecord): boolean {
  const layer = record.options.layer;
  if (layer === null) {
    return false;
  }

  const layerRecord = findRecord(getLayersState(), layer);
  return layerRecord !== null && layerRecord.options.dismiss.focusOutside === true;
}

function containsTarget(container: Element, target: EventTarget | null): boolean {
  const node = toNode(target);
  if (node === null) {
    return false;
  }

  return composedContains(container, node);
}

/** Cross-realm node check: avoids `instanceof` for iframe realms. */
function toNode(target: EventTarget | null): Node | null {
  if (target === null) {
    return null;
  }

  const node = target as Node;
  return typeof node.nodeType === "number" ? node : null;
}
