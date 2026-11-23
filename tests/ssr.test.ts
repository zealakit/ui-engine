import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

test("[NFR-5] importing the entry with no DOM is inert", () => {
  const script = `
    const beforeNames = Object.getOwnPropertyNames(globalThis);
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const engine = await import("./dist/index.js");
    const addedNames = Object.getOwnPropertyNames(globalThis).filter(
      (key) => !beforeNames.includes(key),
    );
    const addedSymbols = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key))
      .map(String);
    console.log(JSON.stringify({
      windowType: typeof window,
      documentType: typeof document,
      addedNames,
      addedSymbols,
      exports: Object.keys(engine).sort(),
    }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as {
    windowType: string;
    documentType: string;
    addedNames: string[];
    addedSymbols: string[];
    exports: string[];
  };

  assert.equal(result.windowType, "undefined");
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.addedNames, []);
  assert.deepEqual(result.addedSymbols, []);
  assert.deepEqual(result.exports, ["createId"]);
});
