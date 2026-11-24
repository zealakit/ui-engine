import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const entry = `${root}e2e/fixtures/copy-entry.js`;

function patchEngine({ version, protocol }) {
  return {
    name: "patch-engine",
    setup(build) {
      build.onLoad({ filter: /dist[\\/]internal[\\/]global-state\.js$/ }, async (args) => {
        let contents = await readFile(args.path, "utf8");
        if (version) {
          contents = contents.replace(
            'export const ENGINE_VERSION = "1.0.0-beta.1";',
            `export const ENGINE_VERSION = "${version}";`,
          );
        }
        if (protocol) {
          contents = contents.replace(
            "export const PROTOCOL = 1;",
            `export const PROTOCOL = ${protocol};`,
          );
        }
        return { contents, loader: "js" };
      });
    },
  };
}

async function bundleCopy(name, target, patch) {
  await build({
    entryPoints: [entry],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2020",
    outfile: `${root}e2e/fixtures/copies/${name}.js`,
    define: {
      COPY_NAME: JSON.stringify(target),
      // Define the whole `process` object so the engine's `typeof process`
      // guard enables the development version-mismatch warning (E14).
      process: JSON.stringify({ env: { NODE_ENV: "development" } }),
    },
    plugins: patch ? [patchEngine(patch)] : [],
    logLevel: "warning",
  });
}

await bundleCopy("copy-a", "__engineA");
await bundleCopy("copy-b", "__engineB", { version: "9.9.9-e2e" });
await bundleCopy("copy-v2", "__engineV2", { protocol: 2 });

console.log("e2e engine copies bundled");
