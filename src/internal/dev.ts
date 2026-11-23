/**
 * Development-only warnings, dropped from production bundles.
 *
 * The warned-key set is module-level on purpose: it is dev-only, per copy, and
 * never shared across page globals, so hard boundary 3 (page-global state goes
 * through `getGlobalState`) does not apply. Keeping it local also means one copy
 * cannot silence another copy's warning.
 *
 * The gate lives in an `if` whose condition folds to `false` under a production
 * `process.env.NODE_ENV` define, so the `console.warn` call and its prefix are
 * removed. Kernel call sites also inline the same gate so their message text is
 * removed too (Q6); keep both guards.
 */

declare const process: { env: Record<string, string | undefined> } | undefined;

const warned = new Set<string>();

let warnOnce: (key: string, message: () => string) => void = () => {};

if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
  warnOnce = (key, message) => {
    if (warned.has(key)) {
      return;
    }
    warned.add(key);
    console.warn(`[@zealakit/ui-engine] ${message()}`);
  };
}

/**
 * Emit one development warning per key.
 *
 * Does nothing in a production build, and nothing in a browser without a
 * bundler that defines `process.env.NODE_ENV`.
 *
 * @param key Deduplication key; the first call with this key wins.
 * @param message Builds the human-readable message, without the package prefix.
 *   It is a factory so production bundles can drop the text entirely.
 */
export function devWarn(key: string, message: () => string): void {
  warnOnce(key, message);
}
