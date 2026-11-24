import type { Cleanup } from "../types/index.js";
import type { ContextMenuEvent, ContextMenuHandler, PointerKind } from "./types.js";
import { createLongPress } from "./create-long-press.js";

/** How long a native `contextmenu` is ignored after a handled touch press. */
const ANDROID_DUPLICATE_WINDOW_MS = 1000;

/**
 * Unified context-menu requests from mouse, keyboard, and touch.
 *
 * - Mouse right-click and the keyboard ContextMenu key / Shift+F10 fire the
 *   native `contextmenu`; the event is always `preventDefault()`ed so the
 *   browser menu does not open.
 * - iOS Safari does not fire `contextmenu` for touch, so a long press is
 *   detected with {@link createLongPress}.
 * - Android fires `contextmenu` during the touch gesture; each gesture produces
 *   exactly one call, whichever signal arrives first.
 * - Keyboard-triggered events (no coordinates) use the element's rect center and
 *   `pointerType: "keyboard"`.
 *
 * The name follows the spec even though it returns a cleanup rather than
 * creating a resource (spec §7 wins over the `create*` convention).
 *
 * @param element The element that owns the context menu.
 * @param handler Receives the normalized request.
 * @returns Cleanup that removes every listener and cancels a pending long press.
 *
 * @example
 * const stop = onContextMenu(grid, ({ clientX, clientY, pointerType }) => {
 *   openMenu({ x: clientX, y: clientY, source: pointerType });
 * });
 * stop();
 */
export function onContextMenu(element: HTMLElement, handler: ContextMenuHandler): Cleanup {
  let touchPointer: PointerKind | null = null;
  let handled = false;
  let ignoreNativeUntil = 0;

  const emit = (request: ContextMenuEvent): void => {
    handler(request);
  };

  const longPress = createLongPress(element, {
    onLongPress: (event) => {
      if (handled || touchPointer === null) {
        return;
      }
      handled = true;
      ignoreNativeUntil = Date.now() + ANDROID_DUPLICATE_WINDOW_MS;
      emit({
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: touchPointer,
        originalEvent: event,
      });
    },
  });

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") {
      return;
    }
    touchPointer = event.pointerType;
    handled = false;
  };

  const onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") {
      return;
    }
    touchPointer = null;
    handled = false;
  };

  const onNative = (event: Event): void => {
    event.preventDefault();
    const native = event as MouseEvent;
    const now = Date.now();

    // Already handled by the touch long press in this gesture (Android).
    if (now < ignoreNativeUntil) {
      return;
    }

    // Android fires contextmenu while the touch pointer is still down.
    if (touchPointer !== null) {
      handled = true;
      ignoreNativeUntil = now + ANDROID_DUPLICATE_WINDOW_MS;
      emit({
        clientX: native.clientX,
        clientY: native.clientY,
        pointerType: touchPointer,
        originalEvent: native,
      });
      return;
    }

    if (isKeyboardContextMenu(native)) {
      const rect = element.getBoundingClientRect();
      emit({
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        pointerType: "keyboard",
        originalEvent: native,
      });
      return;
    }

    emit({
      clientX: native.clientX,
      clientY: native.clientY,
      pointerType: "mouse",
      originalEvent: native,
    });
  };

  element.addEventListener("contextmenu", onNative);
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointerup", onPointerEnd);
  element.addEventListener("pointercancel", onPointerEnd);

  return () => {
    longPress();
    element.removeEventListener("contextmenu", onNative);
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointerup", onPointerEnd);
    element.removeEventListener("pointercancel", onPointerEnd);
  };
}

/**
 * Keyboard-triggered `contextmenu` has no pointer: browsers report detail 0
 * and/or the (0, 0) coordinate. A right-click reports button 2, so that wins.
 */
function isKeyboardContextMenu(event: MouseEvent): boolean {
  if (event.button === 2) {
    return false;
  }
  return event.detail === 0 || (event.clientX === 0 && event.clientY === 0);
}
