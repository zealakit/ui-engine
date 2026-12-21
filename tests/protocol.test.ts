import assert from "node:assert/strict";
import { test } from "node:test";
import * as primary from "../dist/index.js";
import { stateKey } from "../dist/internal/global-state.js";
import type { StateName } from "../dist/internal/global-state.js";
import { claimGesture } from "../dist/internal/gestures.js";
import { createRegion } from "../dist/internal/regions.js";
import { acquireInteractionLock } from "../dist/internal/interaction-lock.js";

// A query suffix creates a second module instance of `createId` while the rest
// of the engine stays shared. A module-level counter would now be split in two.
const secondarySpecifier = "../dist/id/index.js?copy=2";
const secondary = (await import(secondarySpecifier)) as Pick<typeof primary, "createId">;

const store = globalThis as unknown as Record<symbol, unknown>;

function kind(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  const tag = Object.prototype.toString.call(value);
  if (tag === "[object Set]") {
    return "set";
  }
  if (tag === "[object WeakMap]") {
    return "weakmap";
  }
  if (tag === "[object Map]") {
    return "map";
  }
  return typeof value;
}

function topShape(name: StateName): Record<string, string> {
  const state = store[stateKey(name)] as Record<string, unknown> | undefined;
  assert.ok(state, `missing ${name} state`);
  return Object.fromEntries(
    Object.keys(state)
      .sort()
      .map((key) => [key, kind(state[key])]),
  );
}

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

test("[§3.2] protocol v1 state shapes match docs/specs/protocol-v1/protocol-v1.en-US.md", () => {
  const element = document.createElement("div");
  const trigger = document.createElement("button");
  element.tabIndex = -1;
  document.body.append(element, trigger);

  const layer = primary.createLayer({ element, onDismiss: () => {} });
  const scope = primary.createFocusScope({ container: element });
  scope.activate();
  const unlock = primary.createScrollLock();
  primary.announce("shape");
  const gesture = claimGesture({ element, kind: "drag" });
  const region = createRegion({ element, label: "shape" });
  const lock = acquireInteractionLock({ cursor: "grabbing" });
  const releaseBg = primary.createModalBackground(element);

  assert.deepEqual(topShape("layers"), {
    listeners: "object",
    stack: "array",
    subscribers: "set",
  });
  assert.deepEqual(topShape("focus-scopes"), {
    hadInputInTask: "boolean",
    listeners: "object",
    modality: "string",
    modalitySubscribers: "set",
    stack: "array",
    tracking: "object",
    trackingRetainers: "number",
  });
  assert.deepEqual(topShape("scroll-lock"), { count: "number", saved: "object" });
  assert.deepEqual(topShape("ids"), { next: "number" });
  assert.deepEqual(topShape("announcer"), { pending: "object", regions: "object" });
  assert.deepEqual(topShape("gestures"), { owner: "object" });

  const announcer = store[stateKey("announcer")] as {
    regions: Record<string, unknown>;
    pending: Record<string, unknown>;
  };
  assert.deepEqual(Object.keys(announcer.regions).sort(), ["assertive", "polite"]);
  assert.deepEqual(Object.keys(announcer.pending).sort(), ["assertive", "polite"]);
  const politeSlot = announcer.pending.polite as Record<string, unknown>;
  assert.deepEqual(Object.keys(politeSlot).sort(), ["clear", "frame"]);

  const gestures = store[stateKey("gestures")] as { owner: Record<string, unknown> };
  assert.deepEqual(Object.keys(gestures.owner).sort(), [
    "cancel",
    "element",
    "id",
    "kind",
    "mounted",
    "pointerId",
  ]);
  assert.deepEqual(topShape("regions"), {
    byElement: "weakmap",
    detach: "function",
    lastFocused: "weakmap",
    records: "map",
  });
  const regions = store[stateKey("regions")] as { records: Map<string, unknown> };
  const records = [...regions.records.values()] as Record<string, unknown>[];
  assert.deepEqual(Object.keys(records[0] ?? {}).sort(), [
    "element",
    "id",
    "label",
    "lastElement",
    "mounted",
    "parent",
  ]);

  assert.deepEqual(topShape("interaction-lock"), {
    count: "number",
    cursor: "string",
    owners: "map",
    saved: "object",
  });
  const lockState = store[stateKey("interaction-lock")] as {
    saved: Record<string, unknown>;
    owners: Map<string, Record<string, unknown>>;
  };
  assert.deepEqual(Object.keys(lockState.saved).sort(), [
    "cursor",
    "userSelect",
    "webkitUserSelect",
  ]);
  const firstLock = [...lockState.owners.values()][0] as Record<string, unknown>;
  assert.deepEqual(Object.keys(firstLock).sort(), ["cursor", "gestureId", "userSelect"]);

  lock.release();
  region.release();
  gesture?.release();

  const listeners = store[stateKey("listeners")] as WeakMap<Document, Record<string, unknown>>;
  assert.equal(kind(listeners), "weakmap");
  const entry = listeners.get(document);
  assert.ok(entry, "document listener entry");
  assert.deepEqual(Object.keys(entry).sort(), ["focusin", "focusout", "keydown", "pointerdown"]);
  const hub = entry.keydown as Record<string, unknown>;
  assert.deepEqual(Object.keys(hub).sort(), ["listener", "passive", "subscriptions"]);
  assert.equal(kind(hub.subscriptions), "set");

  const modalBgStates = store[stateKey("modal-background")] as WeakMap<
    Document,
    { entries: unknown[]; hidden: Map<unknown, unknown> }
  >;
  assert.equal(kind(modalBgStates), "weakmap");
  const docBgState = modalBgStates.get(document);
  assert.ok(docBgState, "document modal-background state");
  assert.equal(kind(docBgState.entries), "array");
  assert.equal(kind(docBgState.hidden), "map");

  releaseBg();
  scope.deactivate();
  layer.release();
  unlock();
  primary.clearAnnouncements();
  element.remove();
  trigger.remove();
});
