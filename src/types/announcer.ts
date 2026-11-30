/**
 * How urgent an announcement is.
 *
 * - `polite`: read when the screen reader is idle; use for status updates.
 * - `assertive`: interrupts speech; reserve it for errors and time-sensitive
 *   information.
 */
export type Politeness = "polite" | "assertive";
