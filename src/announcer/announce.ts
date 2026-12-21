import type { Politeness } from "../types/index.js";
import {
  DEFAULT_CLEAR_AFTER_MS,
  cancelPending,
  ensureRegion,
  getAnnouncerState,
  scheduleWrite,
} from "../internal/announcer.js";

/**
 * Options for {@link announce}.
 */
export type AnnounceOptions = {
  /** Which live region to use. Defaults to `"polite"`. */
  politeness?: Politeness;
  /**
   * Clear the region after this many milliseconds. Defaults to `7000` (D10,
   * matching Notice's behaviour). The clear never moves focus.
   */
  clearAfterMs?: number;
};

/**
 * Send a message to screen readers through a page-wide live region.
 *
 * Creates the polite/assertive region lazily, writes only through
 * `textContent` (S1), and clears the text before writing on the next frame so an
 * identical message is announced again (§6). A no-op during SSR.
 *
 * Use `"polite"` for status updates and `"assertive"` for errors. Do **not**
 * announce interactive content: a message cannot be focused or clicked; render
 * real components for that (spec §6 bullet 3).
 *
 * Known limitation (plan 10 manual check): some screen readers ignore live
 * regions rendered outside an `aria-modal` dialog, so a dialog-specific
 * announcement may need the dialog's own region.
 *
 * @param message The text to announce. Empty or whitespace-only messages are
 *   ignored.
 * @param options Politeness and auto-clear delay.
 *
 * @example
 * announce("Settings saved");
 * announce("Upload failed", { politeness: "assertive" });
 */
export function announce(message: string, options: AnnounceOptions = {}): void {
  if (typeof document === "undefined" || message.trim() === "") {
    return;
  }

  const politeness = options.politeness ?? "polite";
  const state = getAnnouncerState();
  const region = ensureRegion(state, politeness);
  if (region === null) {
    return;
  }

  cancelPending(state, politeness);
  // Clear first, then write on the next frame: a repeated message is read again.
  region.textContent = "";
  scheduleWrite(state, politeness, region, message, options.clearAfterMs ?? DEFAULT_CLEAR_AFTER_MS);
}

/**
 * Empty one or both live regions and cancel their pending work.
 *
 * Useful when a dialog closes or the meaning of the region changes; leaves no
 * timers or frames behind (P1).
 *
 * @param politeness Omit to clear both regions; pass one to clear only it.
 *
 * @example
 * clearAnnouncements(); // both
 * clearAnnouncements("assertive");
 */
export function clearAnnouncements(politeness?: Politeness): void {
  if (typeof document === "undefined") {
    return;
  }

  const state = getAnnouncerState();
  const targets: readonly Politeness[] =
    politeness === undefined ? ["polite", "assertive"] : [politeness];

  for (const target of targets) {
    cancelPending(state, target);
    const region = state.regions[target];
    if (region === null) {
      continue;
    }
    if (region.isConnected) {
      region.textContent = "";
    } else {
      state.regions[target] = null;
    }
  }
}
