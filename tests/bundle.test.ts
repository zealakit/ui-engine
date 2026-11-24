import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const globalStateEntry = fileURLToPath(
  new URL("../dist/internal/global-state.js", import.meta.url),
);
const publicEntry = fileURLToPath(new URL("../dist/index.js", import.meta.url));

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

test("[Q6] the public entry ships no dev warning strings in production", async () => {
  const warnings = [
    "Two engine versions share protocol",
    "was removed from the DOM without release",
    'ignored "parent-dismissed"',
    "update() was called on released layer",
    "could not resolve its container",
    "has no tabbable element and its container is not focusable",
  ];

  const production = await bundleFor(publicEntry, "production");

  assert.ok(production.includes("createLayer"));
  assert.ok(production.includes("createFocusScope"));
  assert.ok(production.includes("createScrollLock"));
  assert.equal(production.includes("console.warn"), false);
  for (const warning of warnings) {
    assert.equal(production.includes(warning), false, `production kept: ${warning}`);
  }

  const development = await bundleFor(publicEntry, "development");
  assert.ok(development.includes("was removed from the DOM without release"));
});
