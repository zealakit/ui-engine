import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const entryPoint = fileURLToPath(new URL("../dist/internal/global-state.js", import.meta.url));

async function bundleFor(nodeEnv: "production" | "development"): Promise<string> {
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
  const production = await bundleFor("production");

  assert.ok(production.includes("getGlobalState"));
  assert.equal(production.includes("Two engine versions share protocol"), false);
  assert.equal(production.includes("console.warn"), false);

  const development = await bundleFor("development");
  assert.ok(development.includes("Two engine versions share protocol"));
});
