import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer, getTopLayer, subscribeLayers } from "../dist/internal/layer/index.js";
import type { LayerHandle } from "../dist/types/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import {
  dispatchDismiss,
  findRecord,
  getLayersState,
  pruneDisconnectedLayers,
} from "../dist/internal/layers.js";
import { captureWarnings, resetGlobalState } from "./support/reset.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

const secondarySpecifier = "../dist/internal/layer/create-layer.js?copy=2";
const secondary = (await import(secondarySpecifier)) as { createLayer: typeof createLayer };

beforeEach(() => {
  resetGlobalState();
});

function makeElement(tag = "div"): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

test("[§4.1] later registrations sit on top and report their depth", () => {
  const first = createLayer({ element: makeElement(), onDismiss: () => {} });
  const second = createLayer({ element: makeElement(), onDismiss: () => {} });
  const third = createLayer({ element: makeElement(), onDismiss: () => {} });

  assert.equal(first.depth, 0);
  assert.equal(second.depth, 1);
  assert.equal(third.depth, 2);
  assert.equal(first.isTopmost(), false);
  assert.equal(second.isTopmost(), false);
  assert.equal(third.isTopmost(), true);
  assert.equal(getTopLayer(), third);
});

test("[E11] order follows createLayer calls, not DOM order", () => {
  const laterInDom = makeElement();
  const earlierInDom = makeElement();
  document.body.prepend(laterInDom);

  const bottom = createLayer({ element: earlierInDom, onDismiss: () => {} });
  const top = createLayer({ element: laterInDom, onDismiss: () => {} });

  assert.equal(bottom.depth, 0);
  assert.equal(top.depth, 1);
  assert.equal(getTopLayer(), top);
});

test("[§4.5] creating a layer never dismisses anything by itself", () => {
  const reasons: string[] = [];
  const handle = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      reasons.push(reason);
    },
  });

  assert.deepEqual(reasons, []);
  assert.equal(getTopLayer(), handle);

  handle.release();
  assert.deepEqual(reasons, []);
  assert.equal(getTopLayer(), null);
});

test("[§4.6] releasing a parent signals descendants deepest first", () => {
  const order: string[] = [];
  let grandchild: LayerHandle | null = null;
  let child: LayerHandle | null = null;

  const root = createLayer({
    element: makeElement(),
    onDismiss: () => {
      order.push("root");
      root.release();
    },
  });

  child = createLayer({
    element: makeElement(),
    parent: root,
    onDismiss: (reason) => {
      order.push(`child:${reason}`);
      child?.release();
    },
  });

  grandchild = createLayer({
    element: makeElement(),
    parent: child,
    onDismiss: (reason) => {
      order.push(`grandchild:${reason}`);
      grandchild?.release();
    },
  });

  root.release();

  assert.deepEqual(order, ["grandchild:parent-dismissed", "child:parent-dismissed"]);
  assert.equal(grandchild.depth, -1);
  assert.equal(child.depth, -1);
  assert.equal(root.depth, -1);
  assert.equal(getLayersState().stack.length, 0);
});

test("[D4] a child that ignores parent-dismissed is re-parented once", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const parent = createLayer({ element: makeElement(), onDismiss: () => {} });
  const child = createLayer({
    element: makeElement(),
    parent,
    onDismiss: () => {},
  });

  parent.release();

  assert.equal(child.depth, 0);
  assert.equal(child.isTopmost(), true);
  assert.equal(getTopLayer(), child);
  assert.equal(getLayersState().stack.length, 1);
  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /ignored "parent-dismissed"/);
});

test("[§4.6] release is idempotent and update after release warns", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const handle = createLayer({ element: makeElement(), onDismiss: () => {} });
  handle.release();
  handle.release();

  assert.equal(getLayersState().stack.length, 0);

  assert.doesNotThrow(() => {
    handle.update({ modal: true });
  });
  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /released layer/);
});

test("[§4.1] update({ parent }) neither reorders nor notifies", () => {
  const bottom = createLayer({ element: makeElement(), onDismiss: () => {} });
  const top = createLayer({ element: makeElement(), onDismiss: () => {} });

  const snapshots: (readonly LayerHandle[])[] = [];
  const stop = subscribeLayers((layers) => {
    snapshots.push(layers);
  });

  bottom.update({ parent: top });

  assert.equal(bottom.depth, 0);
  assert.equal(top.depth, 1);
  assert.equal(getTopLayer(), top);
  assert.deepEqual(snapshots, []);

  stop();
});

test("[§4] subscribeLayers receives frozen snapshots and cleans up once", () => {
  const snapshots: (readonly LayerHandle[])[] = [];
  const stop = subscribeLayers((layers) => {
    snapshots.push(layers);
  });

  const first = createLayer({ element: makeElement(), onDismiss: () => {} });

  assert.equal(snapshots.length, 1);
  assert.deepEqual(snapshots[0], [first]);
  assert.equal(Object.isFrozen(snapshots[0]), true);

  first.release();

  assert.equal(snapshots.length, 2);
  assert.deepEqual(snapshots[1], []);
  assert.equal(Object.isFrozen(snapshots[1]), true);

  stop();
  stop();
  createLayer({ element: makeElement(), onDismiss: () => {} });
  assert.equal(snapshots.length, 2);
});

test("[E10] [D5] a disconnected element is pruned with its cascade", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const reasons: string[] = [];
  const parentElement = makeElement();
  const parent = createLayer({
    element: parentElement,
    onDismiss: () => {
      reasons.push("parent");
    },
  });

  let child: LayerHandle | null = null;
  child = createLayer({
    element: makeElement(),
    parent,
    onDismiss: (reason) => {
      reasons.push(`child:${reason}`);
      child?.release();
    },
  });

  parentElement.remove();
  pruneDisconnectedLayers(getLayersState());

  assert.deepEqual(reasons, ["child:parent-dismissed"]);
  assert.equal(parent.depth, -1);
  assert.equal(getLayersState().stack.length, 0);
  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /removed from the DOM without release/);
});

test("[E10] a null source is not mounted yet and is kept", () => {
  const handle = createLayer({ element: null, onDismiss: () => {} });

  pruneDisconnectedLayers(getLayersState());

  assert.equal(getTopLayer(), handle);
  assert.equal(handle.depth, 0);
});

test("[P4] ten thousand create/release cycles leave no residue", () => {
  const state = getLayersState();
  const subscriberCount = state.subscribers.size;

  for (let index = 0; index < 10_000; index += 1) {
    createLayer({ element: makeElement(), onDismiss: () => {} }).release();
  }

  assert.equal(state.stack.length, 0);
  assert.equal(state.subscribers.size, subscriberCount);
});

test("[S3] a layers global with valid metadata and a wrong shape is replaced", () => {
  const key = stateKey("layers");
  const foreign = { stack: "not a list" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  const handle = createLayer({ element: makeElement(), onDismiss: () => {} });

  assert.equal(getTopLayer(), handle);
  assert.notEqual(store[key], foreign);
});

test("[§3.1] separate module copies share one stack and one handle object", () => {
  assert.notEqual(secondary.createLayer, createLayer);

  const handle = secondary.createLayer({ element: makeElement(), onDismiss: () => {} });

  assert.equal(getTopLayer(), handle);
  assert.equal(handle.depth, 0);
  assert.equal(getLayersState().stack.length, 1);
});

test("[D2] a throwing onDismiss is reported, not propagated", () => {
  const state = getLayersState();
  const handle = createLayer({
    element: makeElement(),
    onDismiss: () => {
      throw new Error("boom");
    },
  });

  const record = findRecord(state, handle);
  assert.ok(record);

  const host = globalThis as unknown as {
    reportError?: ((error: unknown) => void) | undefined;
  };
  const original = host.reportError;
  const errors: unknown[] = [];
  host.reportError = (error) => {
    errors.push(error);
  };

  try {
    assert.doesNotThrow(() => {
      dispatchDismiss(record, "outside-press");
    });
  } finally {
    host.reportError = original;
  }

  assert.equal(errors.length, 1);
  assert.equal((errors[0] as Error).message, "boom");
});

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

test("[§4.5] a throwing subscriber does not stop the next subscriber", (t) => {
  captureReportedErrors(t);
  const seen: number[] = [];
  const stopThrowing = subscribeLayers(() => {
    throw new Error("subscriber failed");
  });
  const stopCounting = subscribeLayers((layers) => {
    seen.push(layers.length);
  });

  const layer = createLayer({ element: makeElement(), onDismiss: () => {} });
  assert.deepEqual(seen, [1]);

  layer.release();
  assert.deepEqual(seen, [1, 0]);

  stopThrowing();
  stopCounting();
});

test("[§4.5] release completes even when a subscriber throws", (t) => {
  captureReportedErrors(t);
  const stop = subscribeLayers(() => {
    throw new Error("subscriber failed");
  });

  const layer = createLayer({ element: makeElement(), onDismiss: () => {} });
  layer.release();

  assert.equal(layer.isTopmost(), false);
  assert.equal(getTopLayer(), null);
  stop();
});

test("[S3] a listeners record with non-function handlers is replaced", () => {
  resetGlobalState();
  const foreign = {
    stack: [],
    subscribers: new Set(),
    listeners: { keydown: 1, pointerdown: null },
  };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("layers")] = foreign;

  const state = getLayersState();
  assert.notEqual(state, foreign);
  assert.equal(state.listeners.keydown, null);
  assert.equal(state.listeners.pointerdown, null);
});
