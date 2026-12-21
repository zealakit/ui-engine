import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const distDir = fileURLToPath(new URL("../dist", import.meta.url));

/**
 * Bundle a one-line virtual entry against `dist/`, the way a consumer importing
 * a single export would. `minify: false` keeps function names readable for the
 * marker checks; production `NODE_ENV` drops the dev warnings (Q6).
 */
async function bundleEntry(source: string): Promise<string> {
  const result = await build({
    bundle: true,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    format: "esm",
    logLevel: "silent",
    minify: false,
    platform: "browser",
    stdin: {
      contents: source,
      loader: "js",
      resolveDir: distDir,
      sourcefile: "entry.js",
    },
    write: false,
  });

  const output = result.outputFiles?.[0];
  assert.ok(output, "esbuild produced no output");
  return output.text;
}

const LAYER_MARKERS = ["createLayer", "escape-key", "outside-press"];
const FOCUS_MARKERS = ["createFocusScope", "focus-scope"];
const SCROLL_LOCK_MARKERS = ["createScrollLock", "scrollbar-gutter", "scroll-lock"];
const ANNOUNCER_MARKERS = ["aria-live", "zealakit-announcer"];

function assertAbsent(code: string, markers: readonly string[], label: string): void {
  for (const marker of markers) {
    assert.equal(code.includes(marker), false, `${label} bundle kept "${marker}"`);
  }
}

test("[P5] importing createId pulls in no layer, focus, or scroll-lock code", async () => {
  const code = await bundleEntry('import { createId } from "./index.js"; export { createId };');

  assert.ok(code.includes("createId"));
  assertAbsent(code, LAYER_MARKERS, "createId");
  assertAbsent(code, FOCUS_MARKERS, "createId");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "createId");
  assertAbsent(code, ANNOUNCER_MARKERS, "createId");
});

test("[P5] importing from /pointer pulls in no kernel code", async () => {
  const code = await bundleEntry(
    'import { isPrimaryPointer } from "./pointer/index.js"; export { isPrimaryPointer };',
  );

  assert.ok(code.includes("isPrimaryPointer"));
  assertAbsent(code, LAYER_MARKERS, "pointer");
  assertAbsent(code, FOCUS_MARKERS, "pointer");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "pointer");
  assertAbsent(code, ANNOUNCER_MARKERS, "pointer");
  assert.equal(code.includes("@zealakit/ui-engine/v1/"), false);
});

test("[P5] importing /position pulls in no kernel or page-global state", async () => {
  const code = await bundleEntry(
    'import { computePosition, autoUpdate } from "./position/index.js"; export { computePosition, autoUpdate };',
  );

  assert.ok(code.includes("computePosition"));
  assert.ok(code.includes("autoUpdate"));
  assertAbsent(code, LAYER_MARKERS, "position");
  assertAbsent(code, FOCUS_MARKERS, "position");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "position");
  assertAbsent(code, ANNOUNCER_MARKERS, "position");
  assert.equal(code.includes("@zealakit/ui-engine/v1/"), false);
});

test("[P5] importing /keyboard pulls in no layer, focus scope, or global state", async () => {
  const code = await bundleEntry(
    'import { createRovingFocus, createTypeahead } from "./keyboard/index.js"; export { createRovingFocus, createTypeahead };',
  );

  assert.ok(code.includes("createRovingFocus"));
  assert.ok(code.includes("createTypeahead"));
  assertAbsent(code, LAYER_MARKERS, "keyboard");
  assertAbsent(code, FOCUS_MARKERS, "keyboard");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "keyboard");
  assertAbsent(code, ANNOUNCER_MARKERS, "keyboard");
  assert.equal(code.includes("@zealakit/ui-engine/v1/"), false);
});

test("[P5] importing createScrollLock pulls in no layer or focus code", async () => {
  const code = await bundleEntry(
    'import { createScrollLock } from "./index.js"; export { createScrollLock };',
  );

  assert.ok(code.includes("createScrollLock"));
  assertAbsent(code, LAYER_MARKERS, "createScrollLock");
  assertAbsent(code, FOCUS_MARKERS, "createScrollLock");
  assertAbsent(code, ANNOUNCER_MARKERS, "createScrollLock");
});

test("[P5] importing createLayer pulls in no focus-scope or scroll-lock code", async () => {
  const code = await bundleEntry(
    'import { createLayer } from "./index.js"; export { createLayer };',
  );

  assert.ok(code.includes("createLayer"));
  assertAbsent(code, FOCUS_MARKERS, "createLayer");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "createLayer");
  assertAbsent(code, ANNOUNCER_MARKERS, "createLayer");
});

test("[P5] importing gesture helpers from /drag pulls in no layer, focus, announcer or position code", async () => {
  const code = await bundleEntry(
    'import { claimGesture, getActiveGesture } from "./drag/index.js"; export { claimGesture, getActiveGesture };',
  );

  assert.ok(code.includes("claimGesture"));
  assert.ok(code.includes("getActiveGesture"));
  assertAbsent(code, LAYER_MARKERS, "drag-gestures");
  assertAbsent(code, FOCUS_MARKERS, "drag-gestures");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "drag-gestures");
  assertAbsent(code, ANNOUNCER_MARKERS, "drag-gestures");
  assert.equal(code.includes("computePosition"), false);
});

test("[NP8] importing /presence pulls in no kernel code or page-global state", async () => {
  const code = await bundleEntry(
    'import { createPresence, waitForExit } from "./presence/index.js"; export { createPresence, waitForExit };',
  );

  assert.ok(code.includes("createPresence"));
  assert.ok(code.includes("waitForExit"));
  assertAbsent(code, LAYER_MARKERS, "presence");
  assertAbsent(code, FOCUS_MARKERS, "presence");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "presence");
  assertAbsent(code, ANNOUNCER_MARKERS, "presence");
  assert.equal(code.includes("@zealakit/ui-engine/v1/"), false);
  assert.equal(code.includes("getGlobalState"), false);
});

test("[NP8] importing /drag pulls in no focus, announcer or position code", async () => {
  const code = await bundleEntry(
    'import { createDragSession } from "./drag/index.js"; export { createDragSession };',
  );

  assert.ok(code.includes("createDragSession"));
  assertAbsent(code, FOCUS_MARKERS, "drag");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "drag");
  assertAbsent(code, ANNOUNCER_MARKERS, "drag");
  assert.equal(code.includes("computePosition"), false);
});

test("[NP8] importing /clipboard pulls in no layer, focus, drag, or position code", async () => {
  const code = await bundleEntry(
    'import { readDataTransfer, isSafeUrlScheme } from "./clipboard/index.js"; export { readDataTransfer, isSafeUrlScheme };',
  );

  assert.ok(code.includes("readDataTransfer"));
  assert.ok(code.includes("isSafeUrlScheme"));
  assertAbsent(code, LAYER_MARKERS, "clipboard");
  assertAbsent(code, FOCUS_MARKERS, "clipboard");
  assertAbsent(code, SCROLL_LOCK_MARKERS, "clipboard");
  assertAbsent(code, ANNOUNCER_MARKERS, "clipboard");
  assert.equal(code.includes("computePosition"), false);
  assert.equal(code.includes("createDragSession"), false);
});
