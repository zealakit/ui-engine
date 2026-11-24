/**
 * Test-only reference drag session for E23–E26.
 *
 * This file is never shipped (it lives under `tests/`) and is not an engine
 * API. It encodes the rules the package drag sessions must follow once `/drag`
 * exists (plan 10), so the rules are proven before any package implements them:
 *
 *   E23 capture only after a successful claim
 *   E24 threshold detection on the gesture element, never on window/document
 *   E25 a handle owned by another component wins over this session
 *   E26 a native `dragstart` cancels the session with reason `"native-drag"`
 */
import { claimGesture } from "../../dist/internal/gestures.js";
import type { GestureClaim } from "../../dist/internal/gestures.js";

/** Attribute a component puts on its drag handle (E25). */
export const GESTURE_HANDLE_ATTRIBUTE = "data-zealakit-gesture-handle";

/** A recorded step, so a test can assert the order (E23). */
export type SessionEvent = "claim" | "capture" | "move" | "end" | "cancel";

export type ReferenceSessionOptions = {
  /** The element whose bubble-phase listener detects the threshold (E24). */
  element: HTMLElement;
  /** This component's name; compared against `data-zealakit-gesture-handle`. */
  owner: string;
  /** Pixels of movement before the session starts. Defaults to 4. */
  threshold?: number;
  /** Called when the session ends by itself (pointerup or pointercancel). */
  onEnd?: (reason: string) => void;
  /** Called for every accepted move after the claim. */
  onMove?: (point: { x: number; y: number }) => void;
};

export type ReferenceSession = {
  /** `null` until the session claims, and stays `null` when it is blocked. */
  readonly claimId: string | null;
  /** Whether pointer capture was taken. */
  readonly captured: boolean;
  /** Ordered log of what happened, for E23. */
  readonly events: readonly SessionEvent[];
  cancel(reason: string): void;
  destroy(): void;
};

type Point = { x: number; y: number };

/**
 * Whether `path` reaches a gesture handle of a different owner before `root`
 * (E25). A dashboard title bar or a pane separator therefore wins over the
 * content it contains.
 */
export function hasForeignHandle(
  path: readonly EventTarget[],
  root: Element,
  owner: string,
): boolean {
  for (const candidate of path) {
    if (candidate === root) {
      return false;
    }
    if (!(candidate instanceof HTMLElement)) {
      continue;
    }
    const declared = candidate.getAttribute(GESTURE_HANDLE_ATTRIBUTE);
    if (declared === null || declared === "") {
      continue;
    }
    if (declared !== owner) {
      return true;
    }
  }
  return false;
}

/** Mark a handle and its images `draggable="false"` (E26). */
export function markHandle(handle: HTMLElement): void {
  handle.setAttribute("draggable", "false");
  for (const image of handle.querySelectorAll("img")) {
    image.setAttribute("draggable", "false");
  }
}

/**
 * Create the reference session. All listeners are element-scoped (E24) and are
 * removed by `destroy()`.
 *
 * @param options The element, owner name, threshold and callbacks.
 * @returns The session handle.
 */
export function createReferenceSession(options: ReferenceSessionOptions): ReferenceSession {
  const { element, owner } = options;
  const threshold = options.threshold ?? 4;
  const events: SessionEvent[] = [];

  markHandle(element);

  let claim: GestureClaim | null = null;
  let captureTaken = false;
  let pointerId: number | null = null;
  let start: Point | null = null;
  let last: Point = { x: 0, y: 0 };
  let blocked = false;
  let destroyed = false;

  const distance = (point: Point): number => {
    if (start === null) {
      return 0;
    }
    return Math.hypot(point.x - start.x, point.y - start.y);
  };

  const end = (reason: string): void => {
    if (claim === null) {
      return;
    }
    events.push("end");
    claim.release();
    claim = null;
    captureTaken = false;
    start = null;
    blocked = false;
    options.onEnd?.(reason);
  };

  const cancel = (reason: string): void => {
    if (claim === null) {
      return;
    }
    events.push("cancel");
    claim.release();
    claim = null;
    captureTaken = false;
    start = null;
    blocked = false;
    options.onEnd?.(reason);
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (destroyed || event.button !== 0) {
      return;
    }
    // E25: a deeper component's handle wins even though this element started
    // the event first in bubble order.
    if (hasForeignHandle(event.composedPath(), element, owner)) {
      blocked = true;
      return;
    }
    blocked = false;
    pointerId = event.pointerId;
    start = { x: event.clientX, y: event.clientY };
    last = start;
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (destroyed || blocked || start === null) {
      return;
    }
    last = { x: event.clientX, y: event.clientY };
    if (claim !== null) {
      events.push("move");
      options.onMove?.(last);
      return;
    }
    if (distance(last) < threshold) {
      return;
    }

    // E24: the threshold is detected on the element's own bubble listener, so
    // the innermost session runs first (§13.3).
    const next = claimGesture({
      element,
      kind: "reference-drag",
      pointerId,
      cancel: () => cancel("gesture-cancelled"),
    });
    if (next === null) {
      blocked = true;
      start = null;
      return;
    }
    events.push("claim");
    claim = next;

    // E23: capture only after a successful claim. Capturing first would retarget
    // every later pointermove here and starve an inner session.
    if (pointerId !== null && typeof element.setPointerCapture === "function") {
      try {
        element.setPointerCapture(pointerId);
        captureTaken = true;
        events.push("capture");
      } catch {
        // An inactive pointer cannot be captured; the session still runs.
      }
    }
  };

  const onPointerUp = (): void => {
    end("pointerup");
  };

  const onPointerCancel = (): void => {
    cancel("pointercancel");
  };

  const onDragStart = (event: Event): void => {
    if (claim === null) {
      return;
    }
    // E26: a native drag cannot run inside a pointer session.
    event.preventDefault();
    cancel("native-drag");
  };

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerUp);
  element.addEventListener("pointercancel", onPointerCancel);
  element.addEventListener("dragstart", onDragStart);

  return {
    get claimId(): string | null {
      return claim?.id ?? null;
    },
    get captured(): boolean {
      return captureTaken;
    },
    get events(): SessionEvent[] {
      return events;
    },
    cancel,
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      cancel("destroyed");
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", onPointerUp);
      element.removeEventListener("pointercancel", onPointerCancel);
      element.removeEventListener("dragstart", onDragStart);
    },
  };
}
