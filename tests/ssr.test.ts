import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function runWithoutDom<T>(script: string): T {
  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });
  return JSON.parse(output.trim()) as T;
}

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

  const result = runWithoutDom<{
    windowType: string;
    documentType: string;
    addedNames: string[];
    addedSymbols: string[];
    exports: string[];
  }>(script);

  assert.equal(result.windowType, "undefined");
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.addedNames, []);
  assert.deepEqual(result.addedSymbols, []);
  assert.deepEqual(result.exports, [
    "announce",
    "clearAnnouncements",
    "createFocusScope",
    "createId",
    "createLayer",
    "createModalBackground",
    "createRegion",
    "createScrollLock",
    "focusElement",
    "getFocusableElements",
    "getModality",
    "getOwningRegion",
    "getTopLayer",
    "isFocusable",
    "subscribeLayers",
    "subscribeModality",
  ]);
});

test("[NFR-5] importing /drag without a DOM is inert until a claim is made", () => {
  const script = `
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const drag = await import("./dist/drag/index.js");
    const addedAtImport = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key));
    const active = drag.getActiveGesture();
    console.log(JSON.stringify({
      windowType: typeof window,
      exports: Object.keys(drag).sort(),
      addedAtImport,
      active,
    }));
  `;

  const result = runWithoutDom<{
    windowType: string;
    exports: string[];
    addedAtImport: unknown[];
    active: unknown;
  }>(script);

  assert.equal(result.windowType, "undefined");
  assert.deepEqual(result.addedAtImport, []);
  assert.equal(result.active, null);
  assert.deepEqual(result.exports, [
    "acquireInteractionLock",
    "autoScrollSpeed",
    "autoScrollStep",
    "cancelActiveGesture",
    "claimGesture",
    "clampPoint",
    "createAutoScroll",
    "createDragSession",
    "getActiveGesture",
    "getDropZone",
    "releaseInteractionLocksFor",
    "snapToGrid",
    "snapToStep",
  ]);
});

test("[P2] listener subscriptions are inert without a document", () => {
  const script = `
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const { addKeydownListener, addPointerdownListener } = await import(
      "./dist/internal/listener-hub.js"
    );
    const stopKeydown = addKeydownListener(() => {
      throw new Error("should not run");
    });
    const stopPointerdown = addPointerdownListener(() => {
      throw new Error("should not run");
    });
    stopKeydown();
    stopKeydown();
    stopPointerdown();
    const addedSymbols = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key))
      .map(String);
    console.log(JSON.stringify({
      documentType: typeof document,
      addedSymbols,
      cleanupTypes: [typeof stopKeydown, typeof stopPointerdown],
    }));
  `;

  const result = runWithoutDom<{
    documentType: string;
    addedSymbols: string[];
    cleanupTypes: string[];
  }>(script);

  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.addedSymbols, []);
  assert.deepEqual(result.cleanupTypes, ["function", "function"]);
});

test("[NFR-5] importing /drag with no DOM is inert", () => {
  const script = `
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const drag = await import("./dist/drag/index.js");
    const addedSymbols = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key))
      .map(String);
    console.log(JSON.stringify({
      documentType: typeof document,
      addedSymbols,
      exports: Object.keys(drag).sort(),
    }));
  `;
  const result = runWithoutDom<{
    documentType: string;
    addedSymbols: string[];
    exports: string[];
  }>(script);
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.addedSymbols, []);
  assert.ok(result.exports.includes("createDragSession"));
  assert.ok(result.exports.includes("getDropZone"));
});

test("[NFR-5] importing /clipboard with no DOM is inert and helpers run in Node", () => {
  const script = `
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const clipboard = await import("./dist/clipboard/index.js");
    const addedSymbols = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key))
      .map(String);
    console.log(JSON.stringify({
      documentType: typeof document,
      addedSymbols,
      exports: Object.keys(clipboard).sort(),
      safeHttps: clipboard.isSafeUrlScheme("https://example.com"),
      safeJs: clipboard.isSafeUrlScheme("javascript:alert(1)"),
    }));
  `;
  const result = runWithoutDom<{
    documentType: string;
    addedSymbols: string[];
    exports: string[];
    safeHttps: boolean;
    safeJs: boolean;
  }>(script);
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.addedSymbols, []);
  assert.deepEqual(result.exports, ["isSafeUrlScheme", "parseUriList", "readDataTransfer"]);
  assert.equal(result.safeHttps, true);
  assert.equal(result.safeJs, false);
});

test("[NFR-5] createId during SSR does not mutate globalThis", () => {
  const script = `
    const beforeSymbols = Object.getOwnPropertySymbols(globalThis);
    const { createId } = await import("./dist/index.js");
    const first = createId("ssr");
    const second = createId("ssr");
    const addedSymbols = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !beforeSymbols.includes(key))
      .map(String);
    console.log(JSON.stringify({
      documentType: typeof document,
      first,
      second,
      addedSymbols,
    }));
  `;
  const result = runWithoutDom<{
    documentType: string;
    first: string;
    second: string;
    addedSymbols: string[];
  }>(script);
  assert.equal(result.documentType, "undefined");
  assert.equal(result.first, "zealakit-ssr-1");
  assert.equal(result.second, "zealakit-ssr-2");
  assert.deepEqual(result.addedSymbols, []);
});

test("[NFR-5] createId does not collide when document appears after SSR calls", () => {
  const script = `
    const { createId } = await import("./dist/index.js");
    const first = createId("mix");
    const second = createId("mix");
    globalThis.document = {};
    const third = createId("mix");
    console.log(JSON.stringify({ first, second, third }));
  `;
  const result = runWithoutDom<{ first: string; second: string; third: string }>(script);
  assert.equal(result.first, "zealakit-mix-1");
  assert.equal(result.second, "zealakit-mix-2");
  assert.equal(result.third, "zealakit-mix-3");
});
