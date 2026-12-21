import { isImeComposing } from "../ime.js";
import { dispatchDismiss, getLayersState, pruneDisconnectedLayers } from "../layers.js";

/**
 * Escape dismissal: at most one layer per press, top first (§4.3).
 *
 * The shared `keydown` listener on `document` (bubble phase, §4.7) calls this
 * for every keydown; non-Escape keys return immediately.
 *
 * Walk rules, in order:
 * 1. `escapeKey: "ignore"` — skip the layer and keep walking down (E15).
 * 2. `escapeKey: false` — swallow the event: nothing closes and nothing below
 *    is tried (E1, decided).
 * 3. `escapeKey: true` (default) — dismiss this layer and stop.
 *
 * The engine never prevents default and never releases the layer: the component
 * decides (§4 rule 5, D2). If it ignores `onDismiss`, the layer stays on top and
 * the next Escape tries it again.
 *
 * @param event The keydown event from the shared listener.
 */
export function handleEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape") {
    return;
  }

  // E3: a component inside the layer already handled Escape. The hub listens in
  // the bubble phase on `document`, so inner handlers run first (§4.7).
  if (event.defaultPrevented) {
    return;
  }

  // E2: never dismiss while an IME is composing (Vietnamese Telex, Japanese).
  // `keyCode` is deprecated but still the only reliable signal for some IMEs.
  if (isImeComposing(event)) {
    return;
  }

  const state = getLayersState();

  // E10: a layer whose element left the DOM must not consume this Escape.
  pruneDisconnectedLayers(state);

  const stack = [...state.stack];
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const record = stack[index];
    if (record.released) {
      continue;
    }

    const escapeKey = record.options.dismiss.escapeKey;
    if (escapeKey === "ignore") {
      continue;
    }
    if (escapeKey === false) {
      return;
    }

    dispatchDismiss(record, "escape-key", event);
    return;
  }
}
