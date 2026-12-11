import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const entry = join(root, "e2e/fixtures/copy-entry.js");

function patchEngine({ version, protocol }, tracker) {
  return {
    name: "patch-engine",
    setup(build) {
      build.onLoad({ filter: /dist[\\/]internal[\\/]global-state\.js$/ }, async (args) => {
        tracker.loaded = true;
        let contents = await readFile(args.path, "utf8");
        if (version) {
          const next = contents.replace(
            /export const ENGINE_VERSION = "[^"]+";/,
            `export const ENGINE_VERSION = "${version}";`,
          );
          if (next === contents) {
            throw new Error(`patchEngine: failed to replace ENGINE_VERSION in ${args.path}`);
          }
          contents = next;
        }
        if (protocol) {
          const next = contents.replace(
            /export const PROTOCOL = \d+;/,
            `export const PROTOCOL = ${protocol};`,
          );
          if (next === contents) {
            throw new Error(`patchEngine: failed to replace PROTOCOL in ${args.path}`);
          }
          contents = next;
        }
        return { contents, loader: "js" };
      });
    },
  };
}

async function bundleCopy(name, target, patch) {
  const tracker = { loaded: false };
  await build({
    entryPoints: [entry],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    outfile: join(root, `e2e/fixtures/copies/${name}.js`),
    define: {
      COPY_NAME: JSON.stringify(target),
      // Define the whole `process` object so the engine's `typeof process`
      // guard enables the development version-mismatch warning (E14).
      process: JSON.stringify({ env: { NODE_ENV: "development" } }),
    },
    plugins: patch ? [patchEngine(patch, tracker)] : [],
    logLevel: "warning",
  });
  if (patch && !tracker.loaded) {
    throw new Error(`bundleCopy("${name}"): patchEngine hook never matched global-state.js`);
  }
}

await bundleCopy("copy-a", "__engineA");
await bundleCopy("copy-b", "__engineB", { version: "9.9.9-e2e" });
await bundleCopy("copy-v2", "__engineV2", { protocol: 2 });

console.log("e2e engine copies bundled");
