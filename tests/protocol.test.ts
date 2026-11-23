import assert from "node:assert/strict";
import { test } from "node:test";
import * as primary from "../dist/index.js";
import { stateKey } from "../dist/internal/index.js";

// A query suffix creates a second module instance of `createId` while the rest
// of the engine stays shared. A module-level counter would now be split in two.
const secondarySpecifier = "../dist/id/index.js?copy=2";
const secondary = (await import(secondarySpecifier)) as Pick<typeof primary, "createId">;

const store = globalThis as unknown as Record<symbol, unknown>;

test("[§3.1] separately loaded copies are distinct modules over one ids state", () => {
  assert.notEqual(primary.createId, secondary.createId);

  delete store[stateKey("ids")];
  assert.equal(primary.createId("copy"), "zealakit-copy-1");
  assert.equal(secondary.createId("copy"), "zealakit-copy-2");
  assert.equal(primary.createId("copy"), "zealakit-copy-3");
});

test("[§3.1] a v2 key is invisible to v1 state lookups", () => {
  const v2Key = Symbol.for("@zealakit/ui-engine/v2/ids");
  const v2State = { next: 500 };
  store[v2Key] = v2State;

  try {
    delete store[stateKey("ids")];
    assert.equal(primary.createId(), "zealakit-1");
    assert.equal(secondary.createId(), "zealakit-2");
    assert.equal(store[v2Key], v2State);
  } finally {
    delete store[v2Key];
  }
});
