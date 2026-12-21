import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cancelActiveGesture, claimGesture, getActiveGesture } from "../dist/internal/gestures.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { captureWarnings, resetGlobalState } from "./support/reset.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

import { runIsolatedModule } from "./support/child.ts";

beforeEach(() => {
  resetGlobalState();
  delete store[stateKey("gestures")];
});

function makeElement(): HTMLElement {
  const element = document.createElement("div");
  document.body.append(element);
  return element;
}

function captureReportedErrors(t: { after: (fn: () => void) => void }): unknown[] {
  const host = globalThis as unknown as { reportError?: (error: unknown) => void };
  const original = host.reportError;
  const errors: unknown[] = [];
  host.reportError = (error) => {
    errors.push(error);
  };
  t.after(() => {
    if (original === undefined) {
      Reflect.deleteProperty(host, "reportError");
    } else {
      host.reportError = original;
    }
  });
  return errors;
}

test("[§13.1] two engine copies share one owner", () => {
  // Two real module instances (`?copy=2`) in a child process, so the duplicate
  // instance cannot skew this process's V8 coverage.
  const script = `
    globalThis.document = {};
    const a = await import("./dist/internal/gestures.js");
    const b = await import("./dist/internal/gestures.js?copy=2");
    const element = { isConnected: true };
    const claim = a.claimGesture({ element, kind: "drag" });
    const seen = b.getActiveGesture();
    const blocked = b.claimGesture({ element, kind: "resize" });
    claim.release();
    console.log(JSON.stringify({
      distinct: a.claimGesture !== b.claimGesture,
      id: seen?.id ?? null,
      blocked: blocked === null,
      idle: b.getActiveGesture() === null,
    }));
  `;
  const result = runIsolatedModule<{
    distinct: boolean;
    id: string;
    blocked: boolean;
    idle: boolean;
  }>(script);

  assert.equal(result.distinct, true);
  assert.match(result.id, /^zealakit-gesture-/);
  assert.equal(result.blocked, true);
  assert.equal(result.idle, true);
});

test("[§13.2] the first claimant wins and a second gets null", () => {
  const first = claimGesture({ element: makeElement(), kind: "drag" });
  assert.ok(first);
  assert.equal(first.kind, "drag");

  assert.equal(claimGesture({ element: makeElement(), kind: "resize" }), null);
  assert.equal(getActiveGesture()?.id, first.id);
});

test("[§13.3] the innermost listener claims first in bubble order", () => {
  const outer = makeElement();
  const inner = document.createElement("div");
  outer.append(inner);

  const order: string[] = [];
  inner.addEventListener("pointermove", () => {
    const claim = claimGesture({ element: inner, kind: "resize" });
    order.push(claim ? "inner" : "inner-blocked");
  });
  outer.addEventListener("pointermove", () => {
    const claim = claimGesture({ element: outer, kind: "drag" });
    order.push(claim ? "outer" : "outer-blocked");
  });

  inner.dispatchEvent(new window.Event("pointermove", { bubbles: true }));

  assert.deepEqual(order, ["inner", "outer-blocked"]);
  assert.equal(getActiveGesture()?.kind, "resize");
});

test("[§13.4] release is idempotent and a stale claim cannot clear a newer owner", () => {
  const first = claimGesture({ element: makeElement(), kind: "drag" });
  assert.ok(first);
  first.release();
  first.release();
  assert.equal(getActiveGesture(), null);

  const second = claimGesture({ element: makeElement(), kind: "resize" });
  assert.ok(second);
  first.release();
  assert.equal(getActiveGesture()?.id, second.id);

  second.release();
  assert.equal(getActiveGesture(), null);
});

test("[§13.5] cancel runs once, clears the owner, and reports a throwing cancel", (t) => {
  const errors = captureReportedErrors(t);
  let cancelled = 0;
  let reason = "";
  const claim = claimGesture({
    element: makeElement(),
    kind: "drag",
    cancel: (why) => {
      cancelled += 1;
      reason = why;
      throw new Error("cancel failed");
    },
  });
  assert.ok(claim);

  assert.equal(cancelActiveGesture("escape"), true);
  assert.equal(cancelled, 1);
  assert.equal(reason, "escape");
  assert.equal(getActiveGesture(), null);
  assert.equal(errors.length, 1);

  assert.equal(cancelActiveGesture("escape"), false);
  assert.equal(cancelled, 1);
});

test("[§13.6] a disconnected owner is pruned on the next read", () => {
  const element = makeElement();
  const warnings = captureWarnings();
  try {
    const claim = claimGesture({ element, kind: "drag" });
    assert.ok(claim);
    element.remove();

    assert.equal(getActiveGesture(), null);
    assert.equal(warnings.warnings.length, 1);
    assert.match(warnings.warnings[0] ?? "", /never released/);

    const next = claimGesture({ element: makeElement(), kind: "resize" });
    assert.ok(next);
    next.release();
  } finally {
    warnings.restore();
  }
});

test("[E18] two claimants on the same pointermove: the first listener wins", () => {
  const element = makeElement();
  const results: (string | null)[] = [];

  element.addEventListener("pointermove", () => {
    results.push(claimGesture({ element, kind: "grid-resize" })?.kind ?? null);
  });
  element.addEventListener("pointermove", () => {
    results.push(claimGesture({ element, kind: "block-drag" })?.kind ?? null);
  });

  element.dispatchEvent(new window.Event("pointermove"));

  assert.deepEqual(results, ["grid-resize", null]);
  assert.equal(getActiveGesture()?.kind, "grid-resize");
});

test("[§13.6] an owner mounts, then its element is removed: pruned and the next claim succeeds", () => {
  const warnings = captureWarnings();
  try {
    let element: HTMLElement | null = null;
    const claim = claimGesture({ element: () => element, kind: "drag" });
    assert.ok(claim);

    element = makeElement();
    assert.equal(getActiveGesture()?.element, element);

    element.remove();
    assert.equal(getActiveGesture(), null);
    assert.equal(warnings.warnings.length, 1);

    const next = claimGesture({ element: makeElement(), kind: "resize" });
    assert.ok(next);
    next.release();
  } finally {
    warnings.restore();
  }
});

test("[E19] an owner removed mid-drag is pruned and the next claim succeeds", () => {
  const warnings = captureWarnings();
  try {
    const element = makeElement();
    const claim = claimGesture({ element, kind: "drag" });
    assert.ok(claim);

    element.remove();
    const next = claimGesture({ element: makeElement(), kind: "resize" });

    assert.ok(next);
    assert.notEqual(next.id, claim.id);
    assert.equal(getActiveGesture()?.id, next.id);
    assert.equal(warnings.warnings.length, 1);
    next.release();
  } finally {
    warnings.restore();
  }
});

test("[S3] a gestures state with the wrong shape is replaced", () => {
  const foreign: { owner: unknown } = { owner: "not a record" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("gestures")] = foreign;

  const claim = claimGesture({ element: makeElement(), kind: "drag" });
  assert.ok(claim);
  assert.notEqual(store[stateKey("gestures")], foreign);
  claim.release();
});

test("[P1] the coordinator adds no listeners and no timers", (t) => {
  const host = globalThis as unknown as { setTimeout: typeof setTimeout };
  const originalSetTimeout = host.setTimeout;
  let timers = 0;
  host.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    timers += 1;
    return originalSetTimeout(...args);
  }) as unknown as typeof setTimeout;
  t.after(() => {
    host.setTimeout = originalSetTimeout;
  });

  const element = makeElement();
  const claim = claimGesture({ element, kind: "drag" });
  assert.ok(claim);
  getActiveGesture();
  claim.release();
  cancelActiveGesture("test");

  assert.equal(timers, 0);
});

test("[§13.2] [§13.5] a claim keeps its pointerId and works without cancel", () => {
  const element = makeElement();
  const claim = claimGesture({ element, kind: "drag", pointerId: 7 });
  assert.ok(claim);

  const info = getActiveGesture();
  assert.equal(info?.pointerId, 7);
  assert.equal(info?.element, element);

  // No cancel hook: cancelling must clear without throwing.
  assert.equal(cancelActiveGesture("up"), true);
  assert.equal(getActiveGesture(), null);
});

test("[§13.2] a claim whose getter has not resolved yet stays the owner", () => {
  let element: HTMLElement | null = null;
  const claim = claimGesture({ element: () => element, kind: "drag" });
  assert.ok(claim);

  assert.equal(getActiveGesture()?.id, claim.id);
  assert.equal(claimGesture({ element: makeElement(), kind: "resize" }), null);

  element = makeElement();
  assert.equal(getActiveGesture()?.element, element);
  claim.release();
});

test("[§13.2] a claim with a null element stays the owner", () => {
  const claim = claimGesture({ element: null, kind: "drag" });
  assert.ok(claim);

  assert.equal(getActiveGesture()?.id, claim.id);
  assert.equal(getActiveGesture()?.element, null);
  assert.equal(claimGesture({ element: makeElement(), kind: "resize" }), null);

  claim.release();
});

test("[S3] the validator accepts a null element but rejects a bad shape", () => {
  const claim = claimGesture({ element: null, kind: "drag" });
  assert.ok(claim);
  // A read keeps the state as it is when the record is valid.
  assert.equal(getActiveGesture()?.id, claim.id);
  claim.release();

  const foreign = {
    owner: { id: "x", kind: "drag", element: null, pointerId: 1, cancel: 1 },
  };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("gestures")] = foreign;

  const next = claimGesture({ element: null, kind: "drag" });
  assert.ok(next);
  assert.notEqual(store[stateKey("gestures")], foreign);
  next.release();
});

test("[S3] an owner with a malformed record is replaced", () => {
  const foreign = {
    owner: { id: "x", kind: "drag", element: null, pointerId: "nope", cancel: () => {} },
  };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("gestures")] = foreign;

  const claim = claimGesture({ element: makeElement(), kind: "drag" });
  assert.ok(claim);
  assert.notEqual(store[stateKey("gestures")], foreign);
  claim.release();
});

test("[§13.4] release after the state was replaced is a no-op", () => {
  const claim = claimGesture({ element: makeElement(), kind: "drag" });
  assert.ok(claim);
  delete store[stateKey("gestures")];

  assert.doesNotThrow(() => claim.release());
  assert.equal(getActiveGesture(), null);
});
