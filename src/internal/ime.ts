/**
 * Whether a keydown belongs to IME composition (E2).
 *
 * IME composition must never trigger engine shortcuts (Escape, typeahead).
 * `isComposing` is the standard flag; Safari reports `keyCode === 229` while a
 * composition is active.
 *
 * @param event The keydown to test.
 */
export function isImeComposing(event: KeyboardEvent): boolean {
  // E2: keep the legacy keyCode check for Safari in the one shared place.
  return event.isComposing || event.keyCode === 229;
}
