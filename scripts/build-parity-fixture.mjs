import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  entryPoints: [`${root}e2e/fixtures/parity-entry.js`],
  bundle: true,
  format: "iife",
  outfile: `${root}e2e/fixtures/position-parity.bundle.js`,
  platform: "browser",
  target: "es2020",
  logLevel: "warning",
});

console.log("parity fixture bundled");
