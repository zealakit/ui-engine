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
