/**
 * Pointer helpers shared by layer dismissal (plan 01) and focus-outside
 * (plan 02). The public `/pointer` subpath arrives later with its own API.
 */

/**
 * Whether a pointer event is a primary press that can dismiss a layer (E5).
 *
 * Touch and pen always count: they have no secondary buttons. For a mouse only
 * the primary button counts, so right-click and middle-click never dismiss —
 * a right-click on a menu item is expected to open its own context menu.
 *
 * `isPrimary` is treated as `true` when absent so synthetic events behave like
 * a normal left press.
 *
 * @param event The `pointerdown` event.
 */
export function isPrimaryPointer(event: PointerEvent): boolean {
  if (event.isPrimary === false) {
    return false;
  }

  // Touch and pen have no secondary buttons. Everything else (mouse, and events
  // where `pointerType` is missing) must use the primary button: a synthetic or
  // legacy event with button 2 must not dismiss a layer (E5).
  if (event.pointerType === "touch" || event.pointerType === "pen") {
    return true;
  }

  return event.button === 0;
}

/**
 * Whether an element is in an event's composed path.
 *
 * Shared by the kernel's layer regions and the `/pointer` subpath, so both use
 * the same shadow-DOM-safe containment rule.
 *
 * @param path `event.composedPath()` computed once by the caller.
 * @param element The element to look for.
 */
export function pathContainsElement(path: readonly EventTarget[], element: Element): boolean {
  return path.includes(element);
}

/**
 * Read an event's composed path once.
 *
 * `composedPath()` spans shadow roots, which is what makes D6 work, but it can
 * throw for synthetic events from other realms. An empty array tells the caller
 * to fall back to target containment.
 *
 * @param event The event to read.
 */
export function getComposedPath(event: Event): readonly EventTarget[] {
  if (typeof event.composedPath !== "function") {
    return [];
  }

  try {
    return event.composedPath();
  } catch {
    return [];
  }
}
