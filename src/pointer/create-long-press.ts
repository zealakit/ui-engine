import type { Cleanup } from "../types/index.js";
import type { LongPressOptions, PointerKind } from "./types.js";
import { isPrimaryPointer } from "../internal/index.js";

const DEFAULT_DELAY = 500;
const DEFAULT_MOVE_TOLERANCE = 10;
const DEFAULT_POINTER_TYPES: readonly PointerKind[] = ["touch", "pen"];

/**
 * Detect a long press on an element.
 *
 * Listens on the element itself (stateless utility): the press starts on a
 * primary `pointerdown` of a configured pointer kind and fires once after
 * `delay`. It is cancelled by `pointerup`, `pointercancel`, moving more than
 * `moveTolerance` px, or the page scrolling. After firing, the next `click` on
 * the element is suppressed once so the press does not also activate it.
 *
 * Defaults match the two consumers: 500 ms hold, 10 px movement, touch and pen
 * only (overlay's touch context menu, datagrid's long-press range selection).
 *
 * @param element The element to watch.
 * @param options Handler and timing.
 * @returns Cleanup that removes every listener and cancels a pending timer.
 *
 * @example
 * const stop = createLongPress(cell, {
 *   onLongPress: (event) => openMenuAt(event.clientX, event.clientY),
 * });
 * stop();
 */
export function createLongPress(element: HTMLElement, options: LongPressOptions): Cleanup {
  const delay = options.delay ?? DEFAULT_DELAY;
  const moveTolerance = options.moveTolerance ?? DEFAULT_MOVE_TOLERANCE;
  const pointerTypes = options.pointerTypes ?? DEFAULT_POINTER_TYPES;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let press: { pointerId: number; x: number; y: number } | null = null;
  let removeClickSuppressor: Cleanup | null = null;
  let active = true;

  const cancelTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const cancelPress = (): void => {
    cancelTimer();
    press = null;
  };

  const consumeClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressorOff();
  };

  function suppressorOff(): void {
    if (removeClickSuppressor === null) {
      return;
    }
    removeClickSuppressor();
    removeClickSuppressor = null;
  }

  const suppressNextClick = (): void => {
    suppressorOff();
    element.addEventListener("click", consumeClick, true);
    removeClickSuppressor = () => {
      element.removeEventListener("click", consumeClick, true);
    };
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!isPrimaryPointer(event) || !pointerTypes.includes(event.pointerType as PointerKind)) {
      return;
    }

    cancelPress();
    press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    const downEvent = event;

    timer = setTimeout(() => {
      timer = null;
      press = null;
      options.onLongPress(downEvent);
      suppressNextClick();
    }, delay);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (press === null || event.pointerId !== press.pointerId) {
      return;
    }

    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > moveTolerance) {
      cancelPress();
    }
  };

  const onPointerEnd = (event: PointerEvent): void => {
    if (press === null || event.pointerId !== press.pointerId) {
      return;
    }
    cancelPress();
  };

  const onScroll = (): void => {
    cancelPress();
  };

  const view = element.ownerDocument.defaultView;

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerEnd);
  element.addEventListener("pointercancel", onPointerEnd);
  view?.addEventListener("scroll", onScroll, true);

  return () => {
    if (!active) {
      return;
    }
    active = false;
    cancelPress();
    suppressorOff();
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", onPointerEnd);
    element.removeEventListener("pointercancel", onPointerEnd);
    view?.removeEventListener("scroll", onScroll, true);
  };
}
