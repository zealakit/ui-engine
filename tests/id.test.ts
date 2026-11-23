import assert from "node:assert/strict";
import { test } from "node:test";
import { createId } from "../dist/index.js";
import { stateKey } from "../dist/internal/index.js";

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
