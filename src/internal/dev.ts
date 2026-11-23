/**
 * Development-only warnings, dropped entirely from production bundles.
 *
 * The warned-key set is module-level on purpose: it is dev-only, per copy, and
 * never shared across page globals, so hard boundary 3 (page-global state goes
 * through `getGlobalState`) does not apply. Keeping it local also means one copy
 * cannot silence another copy's warning.
 */

declare const process: { env: Record<string, string | undefined> } | undefined;

const warned = new Set<string>();

let warnOnce: (key: string, message: string) => void = () => {};

/*
 * Gate on the exact `process.env.NODE_ENV` member expression so bundlers can
 * replace it and minifiers can drop this block, including the message strings.
 * The `typeof` guard keeps a direct browser import (no bundler, no `process`)
 * safe: warnings are then simply not emitted (E14, Q6).
 */
if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
  warnOnce = (key, message) => {
    if (warned.has(key)) {
      return;
    }
    warned.add(key);
    console.warn(`[@zealakit/ui-engine] ${message}`);
  };
}

/**
 * Emit one development warning per key.
 *
 * Does nothing in a production build, and nothing in a browser without a
 * bundler that defines `process.env.NODE_ENV`. Use a stable key (for example a
 * layer id) so one situation is reported once, not once per event.
 *
 * @param key Deduplication key; the first call with this key wins.
 * @param message Human-readable message, without the package prefix.
 */
export function devWarn(key: string, message: string): void {
  warnOnce(key, message);
}
