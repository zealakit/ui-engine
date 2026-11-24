#!/usr/bin/env node
/**
 * Package-surface checks: zero runtime dependencies, no install scripts, a
 * clean `exports` map whose targets all exist after a build, and an engine
 * version constant that cannot drift from the manifest.
 *
 * Codes match the technical spec: NFR-1 (zero dependencies), S4 (no install
 * scripts), §2.3 (`internal/` is never exported), §11 (release version).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const manifestPath = path.join(rootDir, "package.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const failures = [];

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
    if (key.includes("internal")) {
      fail("§2.3", `\`internal/\` must never be exported; found export key \`${key}\`.`);
    }
    checkTarget(key, value);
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
      fail("§2.3", `Export \`${exportKey}\` exposes \`internal/\` through \`${target}\`.`);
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
