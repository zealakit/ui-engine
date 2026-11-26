#!/usr/bin/env node
/**
 * Package-surface checks: zero runtime dependencies, no install scripts, a
 * clean `exports` map whose targets all exist after a build, and an engine
 * version constant that cannot drift from the manifest.
 *
 * Codes match the technical spec: NFR-1 (zero dependencies), S4 (no install
 * scripts), §2.3 (`src/internal/` is never exported; the single D36 exception is
 * `./internal` → `dist/internal-api/` with an allow-listed, @internal surface),
 * §11 (release version).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const manifestPath = path.join(rootDir, "package.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const failures = [];

/**
 * D36: the only export names `@zealakit/ui-engine/internal` may expose. Reviewed
 * in pull requests; a coordinator leaves the list when it moves to a public
 * subpath.
 */
const INTERNAL_ALLOW_LIST = [
  "cancelActiveGesture",
  "claimGesture",
  "getActiveGesture",
  "GestureClaim",
  "GestureInfo",
  "GestureOptions",
  "createRegion",
  "getOwningRegion",
  "RegionHandle",
  "RegionOptions",
  "acquireInteractionLock",
  "releaseInteractionLocksFor",
  "InteractionLock",
  "InteractionLockOptions",
];

const INTERNAL_EXPORT_KEY = "./internal";

/** @param {string} code @param {string} message */
function fail(code, message) {
  failures.push(`[${code}] ${message}`);
}

const dependencies = manifest.dependencies ?? {};
if (Object.keys(dependencies).length > 0) {
  fail("NFR-1", `dependencies must stay empty; found ${Object.keys(dependencies).join(", ")}.`);
}

if (manifest.peerDependencies && Object.keys(manifest.peerDependencies).length > 0) {
  fail("NFR-1", "peerDependencies are not allowed; the engine is what others peer on.");
}

for (const script of ["preinstall", "install", "postinstall", "prepare"]) {
  if (manifest.scripts?.[script]) {
    fail("S4", `Install-time script \`${script}\` is banned.`);
  }
}

// D23: the version is fixed for the beta and only the user's release step lifts
// these two checks. Every plan after 04-2 keeps them as written.
if (manifest.version !== "1.0.0-beta.1") {
  fail("§11", `version must be "1.0.0-beta.1" (D23); found "${manifest.version}".`);
}
if (manifest.private !== true) {
  fail("§11", "private must stay true until the user releases (D23).");
}

const globalStateSource = readFileSync(
  path.join(rootDir, "src", "internal", "global-state.ts"),
  "utf8",
);
const engineVersionMatch = globalStateSource.match(/export const ENGINE_VERSION = "([^"]+)";/);
if (!engineVersionMatch) {
  fail("§11", "Could not read ENGINE_VERSION from src/internal/global-state.ts.");
} else if (engineVersionMatch[1] !== manifest.version) {
  fail(
    "§11",
    `ENGINE_VERSION (${engineVersionMatch[1]}) must match package.json version (${manifest.version}).`,
  );
}

const FILES_FIELD = ["dist", "README.md", "LICENSE"];
const files = Array.isArray(manifest.files) ? [...manifest.files].sort() : [];
if (
  files.length !== FILES_FIELD.length ||
  files.some((entry, index) => entry !== [...FILES_FIELD].sort()[index])
) {
  fail(
    "§2.3",
    `files must be exactly ${JSON.stringify(FILES_FIELD)}; found ${JSON.stringify(manifest.files)}.`,
  );
}

if (manifest.sideEffects !== false) {
  fail("§2.3", "sideEffects must be false so bundlers can tree-shake every entry.");
}

const publishConfig = manifest.publishConfig ?? {};
if (publishConfig.access !== "public" || publishConfig.provenance !== true) {
  fail(
    "S4",
    'publishConfig must be { "access": "public", "provenance": true }; provenance is required (S4).',
  );
}

const exportsField = manifest.exports;
if (!exportsField || typeof exportsField !== "object") {
  fail("§2.3", "package.json must define an `exports` object.");
} else {
  for (const [key, value] of Object.entries(exportsField)) {
    if (key === INTERNAL_EXPORT_KEY) {
      checkInternalTarget(key, value);
      continue;
    }
    if (key.includes("internal")) {
      fail(
        "§2.3",
        `\`src/internal/\` must never be exported; the only exception is \`${INTERNAL_EXPORT_KEY}\` ` +
          `(D36); found export key \`${key}\`.`,
      );
      continue;
    }
    checkTarget(key, value);
  }
}

/**
 * D36: `./internal` may only point into `dist/internal-api/`, and only through
 * the two subpath keys (`types`, `import`).
 *
 * @param {string} exportKey
 * @param {unknown} target
 */
function checkInternalTarget(exportKey, target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    fail(
      "§2.3",
      `Export \`${exportKey}\` must map to { types, import } under \`dist/internal-api/\`.`,
    );
    return;
  }
  for (const [condition, value] of Object.entries(target)) {
    if (condition !== "types" && condition !== "import") {
      fail("§2.3", `Export \`${exportKey}\` has an unexpected condition \`${condition}\`.`);
      continue;
    }
    if (typeof value !== "string" || !value.startsWith("./dist/internal-api/")) {
      fail(
        "§2.3",
        `Export \`${exportKey}\` condition \`${condition}\` must point under ./dist/internal-api/.`,
      );
      continue;
    }
    if (!existsSync(path.resolve(rootDir, value))) {
      fail("§2.3", `Export \`${exportKey}\` target \`${value}\` does not exist; run the build.`);
    }
  }
}

const internalApiDir = path.join(rootDir, "src", "internal-api");
const internalApiEntry = path.join(internalApiDir, "index.ts");
if (existsSync(internalApiDir)) {
  if (!existsSync(internalApiEntry)) {
    fail("§2.3", "src/internal-api/ exists without an index.ts.");
  } else {
    checkInternalSurface(internalApiEntry);
  }
}

/**
 * Every name exported from `src/internal-api/index.ts` must be on the allow-list
 * and re-exported explicitly (never `export *`).
 *
 * @param {string} file
 */
function checkInternalSurface(file) {
  const source = readFileSync(file, "utf8");
  if (/export\s*\*/.test(source)) {
    fail("§2.3", "src/internal-api/index.ts must not use `export *` (D36).");
  }

  const names = [];
  for (const match of source.matchAll(
    /export\s+(?:async\s+)?(?:function|const|let|var|type|class|enum)\s+(\w+)/g,
  )) {
    names.push(match[1]);
  }
  for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of (match[1] ?? "").split(",")) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (name) names.push(name);
    }
  }

  for (const name of names) {
    if (!INTERNAL_ALLOW_LIST.includes(name)) {
      fail("§2.3", `src/internal-api exports \`${name}\`, which is not on the allow-list (D36).`);
    }
  }
}

const PUBLIC_ENTRY_FILES = [
  "src/index.ts",
  "src/pointer/index.ts",
  "src/keyboard/index.ts",
  "src/position/index.ts",
  "src/floating/index.ts",
  "src/layer/index.ts",
  "src/focus/index.ts",
  "src/scroll-lock/index.ts",
  "src/announcer/index.ts",
  "src/id/index.ts",
];
for (const entry of PUBLIC_ENTRY_FILES) {
  const entryPath = path.join(rootDir, entry);
  if (!existsSync(entryPath)) continue;
  if (/internal-api/.test(readFileSync(entryPath, "utf8"))) {
    fail("§2.3", `${entry} must not import or re-export \`internal-api/\` (D36).`);
  }
}

/**
 * @param {string} exportKey
 * @param {unknown} target
 */
function checkTarget(exportKey, target) {
  if (typeof target === "string") {
    const targetPath = path.resolve(rootDir, target);
    if (target.includes("internal")) {
      fail(
        "§2.3",
        `Export \`${exportKey}\` exposes \`src/internal/\` through \`${target}\`; ` +
          `only \`${INTERNAL_EXPORT_KEY}\` → \`dist/internal-api/\` is allowed (D36).`,
      );
      return;
    }
    if (target.startsWith("src/") || target.startsWith("./src/")) {
      fail("§2.3", `Export \`${exportKey}\` points at source instead of \`dist/\`.`);
      return;
    }
    if (!existsSync(targetPath)) {
      fail("§2.3", `Export \`${exportKey}\` target \`${target}\` does not exist; run the build.`);
    }
    return;
  }

  if (Array.isArray(target)) {
    for (const entry of target) {
      checkTarget(exportKey, entry);
    }
    return;
  }

  if (target && typeof target === "object") {
    for (const entry of Object.values(target)) {
      checkTarget(exportKey, entry);
    }
    return;
  }

  fail("§2.3", `Export \`${exportKey}\` has an unsupported target.`);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  console.error(`\ncheck-package: ${failures.length} violation(s).`);
  process.exit(1);
}

console.log("check-package: OK.");
