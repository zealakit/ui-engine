import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Run an ESM snippet in a child process rooted at the package and parse its
 * last stdout line as JSON.
 *
 * Used for "two module instances" tests: a `?copy=2` import in this process
 * would create a second V8 script with almost no coverage and skew the report,
 * and Node's test coverage re-injects `NODE_V8_COVERAGE` into children. Both
 * are avoided by giving the child its own coverage directory and deleting it.
 */
export function runIsolatedModule<T>(script: string): T {
  const coverageDir = mkdtempSync(join(tmpdir(), "ui-engine-child-cov-"));
  try {
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: packageRoot,
      encoding: "utf8",
      env: { ...process.env, NODE_V8_COVERAGE: coverageDir },
    });
    return JSON.parse(output.trim().split("\n").pop() ?? "null") as T;
  } finally {
    rmSync(coverageDir, { recursive: true, force: true });
  }
}
