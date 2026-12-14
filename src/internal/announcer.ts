import type { Politeness } from "../types/index.js";
import { getGlobalState } from "./global-state.js";

/**
 * Pending work for one politeness channel.
 *
 * `frame` is the read-again write; `clear` is the auto-clear timer. Both are
 * cancelled by `clearAnnouncements` and before the next announcement, so an
 * idle page owns neither (P1).
 */
export type AnnouncerPendingSlot = {
  /** `requestAnimationFrame` id, or the fallback timer handle. */
  frame: number | ReturnType<typeof setTimeout> | null;
  clear: ReturnType<typeof setTimeout> | null;
};

const slotFrameKinds = new WeakMap<AnnouncerPendingSlot, "raf" | "timeout">();

/** The two live regions, created lazily on first use (spec §6). */
export type AnnouncerRegions = {
  polite: HTMLElement | null;
  assertive: HTMLElement | null;
};

/**
 * Announcer state, protocol v1 (spec §3 rule 2).
 *
 * `regions` holds the page-wide live regions; `pending` holds the frame and
 * timer ids so any copy of the engine can cancel another copy's work.
 */
export type AnnouncerState = {
  regions: AnnouncerRegions;
  pending: {
    polite: AnnouncerPendingSlot;
    assertive: AnnouncerPendingSlot;
  };
};

/** Default auto-clear delay after the message is written (D10, matches Notice). */
export const DEFAULT_CLEAR_AFTER_MS = 7000;

/** Create an empty announcer state; used as the `getGlobalState` factory. */
export function createAnnouncerState(): AnnouncerState {
  return {
    regions: { polite: null, assertive: null },
    pending: {
      polite: { frame: null, clear: null },
      assertive: { frame: null, clear: null },
    },
  };
}

function isPendingSlot(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return "frame" in value && "clear" in value;
}

/**
 * Cross-realm shape guard for the `announcer` state (S3).
 *
 * A foreign global with the wrong shape is replaced rather than trusted, so a
 * bad copy cannot make `announce` throw.
 */
function isAnnouncerState(state: AnnouncerState): boolean {
  const candidate = state as Partial<AnnouncerState>;

  const regions = candidate.regions;
  if (
    typeof regions !== "object" ||
    regions === null ||
    !("polite" in regions) ||
    !("assertive" in regions)
  ) {
    return false;
  }

  const pending = candidate.pending;
  if (typeof pending !== "object" || pending === null) {
    return false;
  }

  return (
    isPendingSlot((pending as AnnouncerState["pending"]).polite) &&
    isPendingSlot((pending as AnnouncerState["pending"]).assertive)
  );
}

/**
 * Read the page-wide announcer state, creating it on first use.
 *
 * SSR-safe: it only touches `globalThis`; regions are created by
 * {@link ensureRegion} and only when a `document` exists.
 */
export function getAnnouncerState(): AnnouncerState {
  return getGlobalState<AnnouncerState>("announcer", createAnnouncerState, isAnnouncerState);
}

/** Visually-hidden properties, written through CSSOM only (S2). */
const VISUALLY_HIDDEN_PROPERTIES: ReadonlyArray<readonly [string, string]> = [
  ["position", "absolute"],
  ["width", "1px"],
  ["height", "1px"],
  ["margin", "-1px"],
  ["padding", "0"],
  ["overflow", "hidden"],
  ["clip", "rect(0 0 0 0)"],
  ["clip-path", "inset(50%)"],
  ["white-space", "nowrap"],
  ["border", "0"],
];

function applyVisuallyHidden(region: HTMLElement): void {
  for (const [property, value] of VISUALLY_HIDDEN_PROPERTIES) {
    region.style.setProperty(property, value);
  }
}

/**
 * Resolve the live region for a politeness, creating it lazily.
 *
 * Reuses the existing region while it is connected to the current document;
 * when an SPA replaced `body`, the old region is detached and a fresh one is
 * created. Returns `null` without a usable `document.body`, which makes
 * `announce` a no-op during SSR (§3 rule 4).
 *
 * @param state The page-wide announcer state.
 * @param politeness Which region to resolve.
 */
export function ensureRegion(state: AnnouncerState, politeness: Politeness): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }

  const body = document.body as HTMLElement | null;
  if (body === null) {
    return null;
  }

  const current = state.regions[politeness];
  if (current !== null && current.isConnected && current.ownerDocument === document) {
    return current;
  }

  const region = document.createElement("div");
  region.setAttribute("aria-live", politeness);
  region.setAttribute("aria-atomic", "true");
  region.setAttribute("data-zealakit-announcer", politeness);
  applyVisuallyHidden(region);
  body.append(region);
  state.regions[politeness] = region;

  return region;
}

function requestFrame(callback: () => void): {
  id: number | ReturnType<typeof setTimeout>;
  kind: "raf" | "timeout";
} {
  if (typeof requestAnimationFrame === "function") {
    return { id: requestAnimationFrame(callback), kind: "raf" };
  }
  return { id: setTimeout(callback, 0), kind: "timeout" };
}

function cancelFrame(
  handle: number | ReturnType<typeof setTimeout>,
  kind: "raf" | "timeout" | null | undefined,
): void {
  if (kind === "raf") {
    if (typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(handle as number);
    }
    return;
  }
  if (kind === "timeout") {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
    return;
  }
  // Legacy fallback for cross-copy state without `frameKind`.
  if (typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(handle as number);
  } else {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  }
}

/**
 * Cancel the pending write and the pending clear for one channel.
 *
 * @param state The page-wide announcer state.
 * @param politeness Which channel to cancel.
 */
export function cancelPending(state: AnnouncerState, politeness: Politeness): void {
  const slot = state.pending[politeness];

  if (slot.frame !== null) {
    cancelFrame(slot.frame, slotFrameKinds.get(slot));
    slot.frame = null;
    slotFrameKinds.delete(slot);
  }

  if (slot.clear !== null) {
    clearTimeout(slot.clear);
    slot.clear = null;
  }
}

/**
 * Schedule the auto-clear for one channel, replacing any previous timer.
 *
 * @param state The page-wide announcer state.
 * @param politeness Which channel to clear.
 * @param afterMs Delay in milliseconds.
 */
export function scheduleClear(
  state: AnnouncerState,
  politeness: Politeness,
  afterMs: number,
): void {
  const slot = state.pending[politeness];
  if (slot.clear !== null) {
    clearTimeout(slot.clear);
  }

  slot.clear = setTimeout(() => {
    slot.clear = null;
    const region = state.regions[politeness];
    if (region === null) {
      return;
    }
    if (region.isConnected) {
      region.textContent = "";
    } else {
      state.regions[politeness] = null;
    }
  }, afterMs);
}

/**
 * Queue the read-again write for one channel on the next frame.
 *
 * Clearing first and writing on the next frame makes an identical message read
 * again (§6 bullet 2).
 *
 * @param state The page-wide announcer state.
 * @param politeness Which channel to write to.
 * @param region The region resolved by {@link ensureRegion}.
 * @param message The already-validated, non-empty message.
 * @param afterMs Auto-clear delay once the message is written.
 */
export function scheduleWrite(
  state: AnnouncerState,
  politeness: Politeness,
  region: HTMLElement,
  message: string,
  afterMs: number,
): void {
  const slot = state.pending[politeness];
  const scheduled = requestFrame(() => {
    slot.frame = null;
    slotFrameKinds.delete(slot);
    if (!region.isConnected) {
      return;
    }
    region.textContent = message;
    scheduleClear(state, politeness, afterMs);
  });
  slot.frame = scheduled.id;
  slotFrameKinds.set(slot, scheduled.kind);
}
