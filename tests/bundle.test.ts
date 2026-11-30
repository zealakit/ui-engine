import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const globalStateEntry = fileURLToPath(
  new URL("../dist/internal/global-state.js", import.meta.url),
);
const publicEntry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const root = fileURLToPath(new URL("..", import.meta.url));

const publicEntries = [
  publicEntry,
  fileURLToPath(new URL("../dist/pointer/index.js", import.meta.url)),
  fileURLToPath(new URL("../dist/keyboard/index.js", import.meta.url)),
  fileURLToPath(new URL("../dist/internal/position/index.js", import.meta.url)),
];

function collectDevWarnings(): string[] {
  const warnings = new Set<string>();
  const walk = (directory: string): void => {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      if (!path.endsWith(".ts")) {
        continue;
      }
      const source = readFileSync(path, "utf8");
      for (const match of source.matchAll(/devWarn\(\s*(?:`([^`$]+)|"([^"]+)"|'([^']+)')/g)) {
        const message = match[1] ?? match[2] ?? match[3];
        if (message) {
          warnings.add(message);
        }
      }
    }
  };
  walk(join(root, "src"));
  return [...warnings];
}

async function bundleFor(
  entryPoint: string,
  nodeEnv: "production" | "development",
): Promise<string> {
  const result = await build({
    bundle: true,
    define: { "process.env.NODE_ENV": JSON.stringify(nodeEnv) },
    entryPoints: [entryPoint],
    format: "esm",
    logLevel: "silent",
    minify: true,
    platform: "browser",
    write: false,
  });

  const output = result.outputFiles?.[0];
  assert.ok(output, "esbuild produced no output");
  return output.text;
}

test("[Q6] production bundles drop the version-mismatch warning", async () => {
  const production = await bundleFor(globalStateEntry, "production");

  assert.ok(production.includes("getGlobalState"));
  assert.equal(production.includes("Two engine versions share protocol"), false);
  assert.equal(production.includes("console.warn"), false);

  const development = await bundleFor(globalStateEntry, "development");
  assert.ok(development.includes("Two engine versions share protocol"));
});

test("[Q6] every public entry drops all dev warnings in production", async () => {
  const warnings = collectDevWarnings();
  assert.ok(warnings.length > 0, "no devWarn call sites found");

  for (const entry of publicEntries) {
    const production = await bundleFor(entry, "production");
    assert.equal(production.includes("console.warn"), false, `${entry} kept console.warn`);
    for (const warning of warnings) {
      assert.equal(production.includes(warning), false, `${entry} production kept: ${warning}`);
    }
  }

  const development = await bundleFor(publicEntry, "development");
  assert.ok(development.includes("was removed from the DOM without release"));
});
