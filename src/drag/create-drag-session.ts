import { scrollParent } from "../internal/dom-scroll.js";
import { getComposedPath, isPrimaryPointer } from "../internal/pointer.js";
import { claimGesture, type GestureClaim } from "../internal/gestures.js";
import { acquireInteractionLock, type InteractionLock } from "../internal/interaction-lock.js";
import { createLayer } from "../internal/layer/create-layer.js";
import { isElement } from "../internal/realm.js";
import type { LayerHandle } from "../types/index.js";
import { createAutoScroll } from "./auto-scroll.js";
import type {
  AutoScrollHandle,
  DragMoveContext,
  DragPoint,
  DragSessionHandle,
  DragSessionOptions,
  DragStartContext,
} from "./types.js";

const DEFAULT_THRESHOLD = 4;
const DEFAULT_LONG_PRESS_MS = 400;
const DEFAULT_TOUCH_SLOP = 8;
const GESTURE_HANDLE_ATTR = "data-zealakit-gesture-handle";

const hasFrames = typeof requestAnimationFrame === "function";

function scheduleFrame(cb: () => void): number {
  return hasFrames ? requestAnimationFrame(cb) : (setTimeout(cb, 16) as unknown as number);
}

function cancelFrame(id: number): void {
  if (hasFrames) {
    cancelAnimationFrame(id);
  } else {
    clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
  }
}

function hasForeignHandle(
  path: readonly EventTarget[],
  root: HTMLElement,
  owner: string | undefined,
): boolean {
  for (const node of path) {
    if (node === root) return false;
    if (!isElement(node)) continue;
    const declared = node.getAttribute(GESTURE_HANDLE_ATTR);
    if (declared === null || declared === "") continue;
    if (owner === undefined || declared !== owner) return true;
  }
  return false;
}

function readElementScale(element: HTMLElement): DragPoint {
  const rect = element.getBoundingClientRect();
  const ow = element.offsetWidth;
  const oh = element.offsetHeight;
  const sx = ow > 0 && rect.width > 0 ? rect.width / ow : 1;
  const sy = oh > 0 && rect.height > 0 ? rect.height / oh : 1;
  return { x: sx || 1, y: sy || 1 };
}

function normalizePointerType(raw: string): "mouse" | "touch" | "pen" {
  if (raw === "touch" || raw === "pen") return raw;
  return "mouse";
}

/**
 * Create a pointer drag session on `element` with threshold detection, gesture
 * claim before capture (`E23`), foreign handle priority (`E25`), native drag
 * cancel (`E26`), temporary Escape layer, interaction lock, single rAF loop
 * (`NP9`), and optional edge auto-scroll.
 *
 * @param element Root element listening for `pointerdown`.
 * @param options Session thresholds, callbacks, and optional auto-scroll.
 * @returns Handle with `active`, `cancel(reason?)`, and `destroy()`.
 */
export function createDragSession(
  element: HTMLElement,
  options: DragSessionOptions,
): DragSessionHandle {
  const axis = options.axis ?? "both";
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  const longPressDelay = options.longPressDelay ?? DEFAULT_LONG_PRESS_MS;
  const touchSlop = options.touchSlop ?? DEFAULT_TOUCH_SLOP;
  const allowedTypes = new Set(options.pointerTypes ?? ["mouse", "touch", "pen"]);

  let destroyed = false;
  let dragging = false;
  let swallowClick = false;
  let longPressTimer: ReturnType<typeof setTimeout> | undefined;
  let frameHandle = 0;

  let pressed: {
    pointerId: number;
    pointerType: "mouse" | "touch" | "pen";
    startPoint: DragPoint;
    target: EventTarget | null;
    event: PointerEvent;
  } | null = null;

  let scale: DragPoint = { x: 1, y: 1 };
  let lastPoint: DragPoint = { x: 0, y: 0 };
  let pendingMove = false;
  let claim: GestureClaim | null = null;
  let lock: InteractionLock | null = null;
  let layer: LayerHandle | null = null;
  let autoScroller: AutoScrollHandle | null = null;

  const view = (): Window | null => element.ownerDocument?.defaultView ?? null;
  let detachActiveListeners = (): void => {};
  let frameTick = (): void => {};

  const buildMoveContext = (point: DragPoint): DragMoveContext => {
    const start = pressed?.startPoint ?? point;
    const rawDx = axis === "y" ? 0 : (point.x - start.x) / scale.x;
    const rawDy = axis === "x" ? 0 : (point.y - start.y) / scale.y;
    return {
      point: { x: point.x, y: point.y },
      startPoint: { x: start.x, y: start.y },
      delta: { x: rawDx, y: rawDy },
      pointerType: pressed?.pointerType ?? "mouse",
    };
  };

  const cleanupActive = (): void => {
    clearTimeout(longPressTimer);
    longPressTimer = undefined;
    if (frameHandle !== 0) {
      cancelFrame(frameHandle);
      frameHandle = 0;
    }
    detachActiveListeners();
    if (pressed) {
      try {
        element.releasePointerCapture?.(pressed.pointerId);
      } catch {
        // Pointer may already be released.
      }
    }
    autoScroller?.stop();
    autoScroller = null;
    lock?.release();
    lock = null;
    layer?.release();
    layer = null;
    claim?.release();
    claim = null;
    pressed = null;
    dragging = false;
    pendingMove = false;
  };

  const abort = (reason: string): void => {
    const wasDragging = dragging;
    cleanupActive();
    if (wasDragging) {
      swallowClick = true;
      options.onCancel?.(reason);
    }
  };

  const beginDrag = (event: PointerEvent): void => {
    if (!pressed || dragging || destroyed) return;
    if (!element.isConnected) {
      cleanupActive();
      return;
    }

    const nextClaim = claimGesture({
      element,
      kind: options.handleOwner ?? "drag",
      pointerId: pressed.pointerId,
      cancel: abort,
    });
    if (!nextClaim) {
      cleanupActive();
      return;
    }

    const startCtx: DragStartContext = {
      point: { ...pressed.startPoint },
      pointerType: pressed.pointerType,
      event,
      target: pressed.target,
    };
    if (options.onStart?.(startCtx) === false) {
      nextClaim.release();
      cleanupActive();
      return;
    }

    claim = nextClaim;
    dragging = true;
    scale = readElementScale(element);

    // Capture strictly AFTER claimGesture succeeds (E23).
    try {
      element.setPointerCapture?.(pressed.pointerId);
    } catch {
      // Synthetic events in unit tests may lack active pointerId.
    }

    lock = acquireInteractionLock({
      ...(options.cursor !== undefined ? { cursor: options.cursor } : {}),
      userSelect: "none",
      gestureId: claim.id,
    });

    layer = createLayer({
      element,
      modal: false,
      dismiss: { escapeKey: true, outsidePress: false },
      onDismiss: () => abort("escape"),
    });

    if (options.autoScroll) {
      const containerOpt = options.autoScroll.container;
      let cachedContainer: HTMLElement | null | undefined;
      const resolveContainer =
        containerOpt !== undefined
          ? containerOpt
          : (): HTMLElement | null => {
              if (
                cachedContainer === undefined ||
                (cachedContainer !== null && !cachedContainer.isConnected)
              ) {
                cachedContainer = scrollParent(element);
              }
              return cachedContainer;
            };
      autoScroller = createAutoScroll({
        container: resolveContainer,
        ...(options.autoScroll.axis !== undefined ? { axis: options.autoScroll.axis } : {}),
        ...(options.autoScroll.edgeSize !== undefined
          ? { edgeSize: options.autoScroll.edgeSize }
          : {}),
        ...(options.autoScroll.maxSpeed !== undefined
          ? { maxSpeed: options.autoScroll.maxSpeed }
          : {}),
      });
    }

    frameHandle = scheduleFrame(frameTick);
  };

  frameTick = (): void => {
    frameHandle = 0;
    if (!dragging) return;
    if (!element.isConnected) {
      abort("unmount");
      return;
    }
    if (pendingMove) {
      pendingMove = false;
      options.onMove?.(buildMoveContext(lastPoint));
    }
    let scrolling = false;
    if (autoScroller) {
      const delta = autoScroller.update(lastPoint);
      scrolling = delta.x !== 0 || delta.y !== 0;
    }
    if (dragging && (pendingMove || scrolling)) {
      frameHandle = scheduleFrame(frameTick);
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    const pt = { x: event.clientX, y: event.clientY };

    if (!dragging) {
      const dx = pt.x - pressed.startPoint.x;
      const dy = pt.y - pressed.startPoint.y;
      const dist = Math.hypot(dx, dy);
      if (pressed.pointerType === "touch") {
        if (dist > touchSlop) {
          cleanupActive();
        }
        return;
      }
      if (dist >= threshold) {
        lastPoint = pt;
        pendingMove = true;
        beginDrag(event);
      }
      return;
    }

    lastPoint = pt;
    pendingMove = true;
    if (frameHandle === 0) {
      frameHandle = scheduleFrame(frameTick);
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    if (!dragging) {
      cleanupActive();
      return;
    }
    const endPoint = { x: event.clientX, y: event.clientY };
    const ctx = buildMoveContext(endPoint);
    cleanupActive();
    swallowClick = true;
    options.onEnd?.(ctx);
  };

  const onPointerCancel = (event: PointerEvent): void => {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    abort("pointercancel");
  };

  const onLostPointerCapture = (event: PointerEvent): void => {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    abort("lostpointercapture");
  };

  const onDragStart = (event: Event): void => {
    if (!dragging) return;
    event.preventDefault();
    abort("native-drag");
  };

  const onTouchMove = (event: TouchEvent): void => {
    if (dragging && event.cancelable) {
      event.preventDefault();
    }
  };

  const onWindowBlur = (): void => {
    abort("blur");
  };

  const attachActiveListeners = (): void => {
    const doc = element.ownerDocument;
    doc?.addEventListener("pointermove", onPointerMove);
    doc?.addEventListener("pointerup", onPointerUp);
    doc?.addEventListener("pointercancel", onPointerCancel);
    element.addEventListener("lostpointercapture", onLostPointerCapture);
    element.addEventListener("dragstart", onDragStart);
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    view()?.addEventListener("blur", onWindowBlur);
  };

  detachActiveListeners = (): void => {
    const doc = element.ownerDocument;
    doc?.removeEventListener("pointermove", onPointerMove);
    doc?.removeEventListener("pointerup", onPointerUp);
    doc?.removeEventListener("pointercancel", onPointerCancel);
    element.removeEventListener("lostpointercapture", onLostPointerCapture);
    element.removeEventListener("dragstart", onDragStart);
    element.removeEventListener("touchmove", onTouchMove);
    view()?.removeEventListener("blur", onWindowBlur);
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (destroyed || pressed) return;
    if (!isPrimaryPointer(event)) return;

    const pointerType = normalizePointerType(event.pointerType);
    if (!allowedTypes.has(pointerType)) return;

    if (options.handleSelector && isElement(event.target)) {
      if (!event.target.closest(options.handleSelector)) return;
    }

    if (hasForeignHandle(getComposedPath(event), element, options.handleOwner)) {
      return;
    }

    const startPoint = { x: event.clientX, y: event.clientY };
    if (
      options.onPress?.({
        point: startPoint,
        pointerType,
        event,
        target: event.target,
      }) === false
    ) {
      return;
    }

    swallowClick = false;
    pressed = {
      pointerId: event.pointerId,
      pointerType,
      startPoint,
      target: event.target,
      event,
    };
    lastPoint = { ...startPoint };
    attachActiveListeners();

    if (pointerType === "touch") {
      longPressTimer = setTimeout(() => {
        if (pressed) beginDrag(pressed.event);
      }, longPressDelay);
    }
  };

  const onClickCapture = (event: MouseEvent): void => {
    if (!swallowClick) return;
    swallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("click", onClickCapture, true);

  return {
    get active(): boolean {
      return dragging;
    },
    cancel(reason = "programmatic"): void {
      abort(reason);
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      cleanupActive();
      swallowClick = false;
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("click", onClickCapture, true);
    },
  };
}
