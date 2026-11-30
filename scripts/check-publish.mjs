#!/usr/bin/env node
/**
 * Publish readiness (Q3, S4): pack the package and lint the artefact.
 *
 * Steps: build, `pnpm pack` into a temp folder, then `publint` and
 * `@arethetypeswrong/cli` (`esm-only` profile) against the tarball itself. The
 * tarball is what npm would receive, so linting it catches missing `dist` files
 * and wrong `exports` conditions.
 *
 * Never publishes, tags, or pushes.
 */
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    shell: process.platform === "win32",
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`check-publish: could not run ${command}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`check-publish: \`${command} ${args.join(" ")}\` failed.`);
    process.exit(result.status ?? 1);
  }
}

const packDir = mkdtempSync(path.join(tmpdir(), "ui-engine-pack-"));

try {
  run("pnpm", ["build"]);
  run("pnpm", ["pack", "--pack-destination", packDir]);

  const tarball = readdirSync(packDir).find((name) => name.endsWith(".tgz"));
  if (tarball === undefined) {
    console.error("check-publish: `pnpm pack` produced no tarball.");
    process.exit(1);
  }

  const tarballPath = path.join(packDir, tarball);
  console.log(`check-publish: packed ${tarball}`);

  run("pnpm", ["exec", "publint", tarballPath]);
  run("pnpm", ["exec", "attw", tarballPath, "--profile", "esm-only"]);
} finally {
  rmSync(packDir, { recursive: true, force: true });
}

console.log("check-publish: OK.");
