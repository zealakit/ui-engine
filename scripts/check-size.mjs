#!/usr/bin/env node
/**
 * Size report for every public entry (P6, NFR-3).
 *
 * Bundles one entry per import group with esbuild (production `NODE_ENV`,
 * minified, ESM, browser platform) and reports minified, gzip, and brotli
 * bytes against `size-budgets.json`.
 *
 * Size never blocks a release (spec §12): this script always exits `0` when it
 * can measure, prints an `above budget` warning per metric, and prints
 * `significant growth` when a metric exceeds its budget by more than
 * `warnAbovePercent`.
 *
 * `--json` prints the measurements instead of the table; use it to refresh the
 * budgets after an intentional change.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { build } from "esbuild";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const budgetsPath = path.join(rootDir, "size-budgets.json");
const jsonOutput = process.argv.includes("--json");

/** One virtual entry per import group a consumer can start from. */
const entries = {
  createId: 'import { createId } from "./dist/index.js"; export { createId };',
  createLayer: 'import { createLayer } from "./dist/index.js"; export { createLayer };',
  createFocusScope:
    'import { createFocusScope } from "./dist/index.js"; export { createFocusScope };',
  createScrollLock:
    'import { createScrollLock } from "./dist/index.js"; export { createScrollLock };',
  createModalBackground:
    'import { createModalBackground } from "./dist/index.js"; export { createModalBackground };',
  createRegion: 'import { createRegion } from "./dist/index.js"; export { createRegion };',
  announce: 'import { announce } from "./dist/index.js"; export { announce };',
  pointer: 'export * from "./dist/pointer/index.js";',
  keyboard: 'export * from "./dist/keyboard/index.js";',
  matchShortcut:
    'import { matchShortcut } from "./dist/keyboard/index.js"; export { matchShortcut };',
  createRovingFocus:
    'import { createRovingFocus } from "./dist/keyboard/index.js"; export { createRovingFocus };',
  createActiveDescendant:
    'import { createActiveDescendant } from "./dist/keyboard/index.js"; export { createActiveDescendant };',
  createTypeahead:
    'import { createTypeahead } from "./dist/keyboard/index.js"; export { createTypeahead };',
  position: 'export * from "./dist/position/index.js";',
  floating: 'export * from "./dist/floating/index.js";',
  presence: 'export * from "./dist/presence/index.js";',
  drag: 'export * from "./dist/drag/index.js";',
  clipboard: 'export * from "./dist/clipboard/index.js";',
  root: 'export * from "./dist/index.js";',
};

let budgets;
try {
  budgets = JSON.parse(readFileSync(budgetsPath, "utf8"));
} catch (error) {
  console.error(`check-size: cannot read ${path.relative(rootDir, budgetsPath)}: ${error.message}`);
  process.exit(1);
}

const warnAbovePercent =
  typeof budgets.warnAbovePercent === "number" ? budgets.warnAbovePercent : 10;
const measurements = {};

try {
  for (const [name, source] of Object.entries(entries)) {
    const result = await build({
      bundle: true,
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      format: "esm",
      logLevel: "silent",
      minify: true,
      platform: "browser",
      stdin: {
        contents: source,
        loader: "js",
        resolveDir: rootDir,
        sourcefile: `${name}.js`,
      },
      target: "es2022",
      write: false,
    });

    const output = result.outputFiles?.[0];
    if (!output) {
      throw new Error(`esbuild produced no output for "${name}"`);
    }

    const code = output.text;
    measurements[name] = {
      minified: Buffer.byteLength(code),
      gzip: gzipSync(code).length,
      brotli: brotliCompressSync(code).length,
    };
  }
} catch (error) {
  console.error(`check-size: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

if (jsonOutput) {
  console.log(JSON.stringify({ warnAbovePercent, entries: measurements }, null, 2));
  process.exit(0);
}

const metrics = ["minified", "gzip", "brotli"];
const labels = {
  minified: "minified (bytes)",
  gzip: "gzip (bytes)",
  brotli: "brotli (bytes)",
};
const warnings = [];

function pad(value, width) {
  return String(value).padStart(width);
}

console.log("");
console.log("Size report (bytes) — size never blocks a release (spec §12)");
console.log(
  `${"entry".padEnd(22)}${pad(labels.minified, 18)}${pad(labels.gzip, 14)}${pad(labels.brotli, 16)}  budget (bytes: min/gzip/brotli)`,
);

for (const [name, measured] of Object.entries(measurements)) {
  const budget = budgets.entries?.[name];

  for (const metric of metrics) {
    const limit = budget?.[metric];
    if (typeof limit !== "number" || limit <= 0 || measured[metric] <= limit) {
      continue;
    }

    const percent = Math.round(((measured[metric] - limit) / limit) * 100);
    const level = percent > warnAbovePercent ? "significant growth" : "above budget";
    warnings.push(
      `${name}.${metric}: ${measured[metric]}B is ${percent}% over ${limit}B (${level})`,
    );
  }

  const budgetText = budget ? `${budget.minified}/${budget.gzip}/${budget.brotli}` : "not budgeted";

  console.log(
    `${name.padEnd(22)}${pad(measured.minified, 18)}${pad(measured.gzip, 14)}${pad(measured.brotli, 16)}  ${budgetText}`,
  );
}

console.log("");

if (warnings.length > 0) {
  for (const warning of warnings) {
    console.warn(`check-size: WARN ${warning}`);
  }
  console.warn(
    `check-size: ${warnings.length} metric(s) over budget; growth is reported, not blocked.`,
  );
} else {
  console.log("check-size: every entry is within budget.");
}
