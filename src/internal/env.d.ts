/**
 * Ambient `process` declaration for the inlined dev-only gates.
 *
 * Bundlers replace the exact `process.env.NODE_ENV` member expression; a direct
 * browser import has no `process` and hits the `typeof process === "undefined"`
 * branch. Every gate keeps that exact expression so Q6 tree-shaking still works.
 */
declare const process: { env: Record<string, string | undefined> } | undefined;
