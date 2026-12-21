import assert from "node:assert/strict";
import { test } from "node:test";
import { createId } from "../dist/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";

const store = globalThis as unknown as Record<symbol, unknown>;

function resetIds(): void {
  delete store[stateKey("ids")];
}

test("[§6] the counter is page-global and the prefix is optional", () => {
  resetIds();

  assert.equal(createId("layer"), "zealakit-layer-1");
  assert.equal(createId("layer"), "zealakit-layer-2");
  assert.equal(createId(), "zealakit-3");
  assert.equal(createId("  "), "zealakit-4");
  assert.equal(createId("focus-scope"), "zealakit-focus-scope-5");
});

test("[S3] a same-protocol ids state with a bad counter is replaced", () => {
  resetIds();

  const foreign: { next: string } = { next: "not a number" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("ids")] = foreign;

  assert.equal(createId("safe"), "zealakit-safe-1");
  assert.equal(createId("safe"), "zealakit-safe-2");
});
