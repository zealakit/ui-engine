import type { ElementSource } from "../types/index.js";
import { devWarn } from "./dev.js";
import { isConnected, resolveElement } from "./element-source.js";
import { getGlobalState } from "./global-state.js";
import { nextId } from "./ids.js";
import { releaseInteractionLocksFor } from "./interaction-lock.js";
import { reportLayerError } from "./report.js";

declare const process: { env: Record<string, string | undefined> } | undefined;

/**
 * Options for {@link claimGesture}.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 *
 * `element` is where the gesture runs; it is resolved lazily. A claim whose
 * element has not mounted yet stays the owner until it mounts, is released, or
 * is cancelled; it is only pruned once it has been connected and then goes
 * away. `cancel` runs when another part of the page cancels the gesture (for
 * example a package that takes over the pointer).
 */
export type GestureOptions = {
  /**
   * The element the gesture acts on (or a getter for it). Spelled out rather
   * than reused from `ElementSource` so the `/internal` report stays
   * self-contained.
   */
  element: HTMLElement | (() => HTMLElement | null) | null;
  /** Free-form kind, e.g. `"drag"` or `"resize"`; used for matching and logs. */
  kind: string;
  /** Pointer that owns the gesture, when it has one. */
  pointerId?: number | null;
  /** Called once by `cancelActiveGesture`; throwing is reported, not rethrown. */
  cancel?: (reason: string) => void;
};

/**
 * A held claim. `release()` is idempotent.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type GestureClaim = {
  /** Page-unique id, `zealakit-gesture-<n>`. */
  readonly id: string;
  /** The kind passed to {@link claimGesture}. */
  readonly kind: string;
  /** Release the claim; a no-op when another claim has taken over. */
  release(): void;
};

/**
 * A snapshot of the current owner.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type GestureInfo = {
  /** Page-unique id of the owner. */
  readonly id: string;
  /** Kind of the owner. */
  readonly kind: string;
  /** Pointer that claimed, or `null`. */
  readonly pointerId: number | null;
  /** The owner's element, resolved now, or `null` when it is gone. */
  readonly element: HTMLElement | null;
};

/** Protocol v1 `gestures` state: one owner per page. */
type GestureRecord = {
  id: string;
  kind: string;
  element: ElementSource;
  pointerId: number | null;
  cancel: (reason: string) => void;
  /**
   * Set the first time the element resolves to a connected node. E19 pruning
   * waits for it, so a claim made before mount is not mistaken for a removed
   * element (§13.2, §13.6).
   */
  mounted?: boolean;
};

type GesturesState = {
  owner: GestureRecord | null;
};

function isGestureRecord(value: unknown): value is GestureRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Partial<GestureRecord>;
  const element = record.element;
  return (
    typeof record.id === "string" &&
    typeof record.kind === "string" &&
    (element === null || element instanceof Object || typeof element === "function") &&
    (record.pointerId === null || typeof record.pointerId === "number") &&
    typeof record.cancel === "function" &&
    (record.mounted === undefined || typeof record.mounted === "boolean")
  );
}

function isGesturesState(state: GesturesState): boolean {
  const candidate = state as Partial<GesturesState>;
  return "owner" in candidate && (candidate.owner === null || isGestureRecord(candidate.owner));
}

/**
 * The page-wide gesture state.
 */
function getGesturesState(): GesturesState {
  return getGlobalState<GesturesState>("gestures", () => ({ owner: null }), isGesturesState);
}

/**
 * E10-style cleanup: an owner whose element was connected and then left the DOM
 * cannot be released by its own package, so the next claim or read drops it
 * with a dev warning. An owner that has never mounted is kept: it may be
 * waiting for a portal or a lazy render (§13.2, §13.6).
 *
 * @param state The gesture state.
 */
function pruneDisconnectedOwner(state: GesturesState): void {
  const owner = state.owner;
  if (owner === null) {
    return;
  }

  const element = resolveElement(owner.element);
  if (isConnected(element)) {
    owner.mounted = true;
    return;
  }

  if (owner.mounted !== true) {
    return;
  }

  state.owner = null;
  // §13.7 rule 4: a pruned gesture cannot release its own lock any more.
  releaseInteractionLocksFor(owner.id);
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `gesture-disconnected:${owner.id}`,
      () =>
        `Gesture "${owner.id}" (${owner.kind}) was never released and its element is gone; ` +
        "dropping it (E19).",
    );
  }
}

/**
 * Claim the page's single active gesture (§13.2).
 *
 * The first claimant wins and no claimant preempts another. Packages call this
 * from the event that crosses their own movement threshold, on a bubble-phase
 * listener, so the innermost interactive element runs first (§13.3).
 *
 * Adds no listeners and no timers (P1): pointer capture, Escape and
 * `pointercancel` belong to the drag session that owns the claim.
 *
 * @param options The element, kind, pointer, and cancellation hook.
 * @returns The claim, or `null` when another part of the page owns the gesture.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function claimGesture(options: GestureOptions): GestureClaim | null {
  const state = getGesturesState();
  pruneDisconnectedOwner(state);

  if (state.owner !== null) {
    return null;
  }

  const id = nextId("gesture");
  const record: GestureRecord = {
    id,
    kind: options.kind,
    element: options.element,
    pointerId: options.pointerId ?? null,
    cancel: options.cancel ?? (() => {}),
    mounted: isConnected(resolveElement(options.element)),
  };
  state.owner = record;

  let released = false;
  return {
    id,
    kind: record.kind,
    release(): void {
      if (released) {
        return;
      }
      released = true;
      // A stale claim must not clear a newer owner (§13.4).
      if (state.owner !== record) {
        return;
      }
      state.owner = null;
    },
  };
}

/**
 * Read the current gesture owner (§13.1, §13.6).
 *
 * A disconnected owner is pruned first, so callers never see a stale one.
 *
 * @returns A snapshot of the owner, or `null` when the page is idle.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function getActiveGesture(): GestureInfo | null {
  const state = getGesturesState();
  pruneDisconnectedOwner(state);

  const owner = state.owner;
  if (owner === null) {
    return null;
  }

  return {
    id: owner.id,
    kind: owner.kind,
    pointerId: owner.pointerId,
    element: resolveElement(owner.element),
  };
}

/**
 * Cancel the active gesture (§13.5).
 *
 * The owner's `cancel` runs once and the owner is cleared even when it throws
 * (the error is reported, never rethrown). Cancelling an idle page is a no-op.
 *
 * @param reason Why the gesture is cancelled; passed to the owner's `cancel`.
 * @returns Whether a gesture was cancelled.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function cancelActiveGesture(reason: string): boolean {
  const state = getGesturesState();
  pruneDisconnectedOwner(state);

  const owner = state.owner;
  if (owner === null) {
    return false;
  }

  state.owner = null;
  // §13.7 rule 4: cancelling the gesture also releases its interaction lock.
  releaseInteractionLocksFor(owner.id);
  try {
    owner.cancel(reason);
  } catch (error) {
    reportLayerError(error);
  }

  return true;
}
