import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer, getTopLayer } from "../dist/internal/layer/index.js";
import type { LayerHandle } from "../dist/types/index.js";
import { findRecord, getLayersState, getRegionElements } from "../dist/internal/layers.js";
import { captureWarnings, resetGlobalState } from "./support/reset.ts";
import { pressPointer, watchDocumentListeners } from "./support/dom.ts";
import type { PressInit } from "./support/dom.ts";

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

test("[§4.4] a press on empty page dismisses the whole chain, top first", () => {
  const order: string[] = [];

  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
      bottom.release();
    },
  });
  const middle = createLayer({
    element: makeElement(),
    parent: bottom,
    onDismiss: (reason) => {
      order.push(`middle:${reason}`);
      middle.release();
    },
  });
  let top: LayerHandle | null = null;
  top = createLayer({
    element: makeElement(),
    parent: middle,
    onDismiss: (reason) => {
      order.push(`top:${reason}`);
      top?.release();
    },
  });

  pressPointer(document.body);

  assert.deepEqual(order, ["top:outside-press", "middle:outside-press", "bottom:outside-press"]);
  assert.equal(top.depth, -1);
  assert.equal(getTopLayer(), null);
});

test("[§4.4] a press inside the middle layer only closes the top layer", () => {
  const order: string[] = [];
  const middleElement = makeElement();

  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
      bottom.release();
    },
  });
  const middle = createLayer({
    element: middleElement,
    parent: bottom,
    onDismiss: (reason) => {
      order.push(`middle:${reason}`);
      middle.release();
    },
  });
  const top = createLayer({
    element: makeElement(),
    parent: middle,
    onDismiss: (reason) => {
      order.push(`top:${reason}`);
      top.release();
    },
  });

  pressPointer(middleElement);

  assert.deepEqual(order, ["top:outside-press"]);
  assert.equal(getTopLayer(), middle);
});

test("[§4.2] a layer's region includes its inside sources and its descendants", () => {
  const parentElement = makeElement();
  const trigger = makeElement("button");
  const childElement = makeElement();

  const parent = createLayer({
    element: parentElement,
    inside: [trigger],
    onDismiss: () => {},
  });
  createLayer({ element: childElement, parent, onDismiss: () => {} });

  const state = getLayersState();
  const parentRecord = findRecord(state, parent);
  assert.ok(parentRecord);

  const regions = getRegionElements(parentRecord, state);

  assert.ok(regions.includes(parentElement));
  assert.ok(regions.includes(trigger));
  assert.ok(regions.includes(childElement));
});

test("[§4.4] a layer with no resolvable region is skipped, not dismissed", () => {
  const lower = makeElement();
  let lowerDismissed = false;

  const bottom = createLayer({
    element: lower,
    onDismiss: () => {
      lowerDismissed = true;
      bottom.release();
    },
  });

  let emptyDismissed = false;
  const empty = createLayer({
    element: null,
    onDismiss: () => {
      emptyDismissed = true;
      empty.release();
    },
  });

  pressPointer(document.body);

  assert.equal(emptyDismissed, false);
  assert.equal(lowerDismissed, true);
});

test("[E4] a press on an element listed in inside dismisses nothing", () => {
  const panel = makeElement();
  const trigger = makeElement("button");
  document.body.append(trigger);

  let dismissals = 0;
  const handle = createLayer({
    element: panel,
    inside: [trigger],
    onDismiss: () => {
      dismissals += 1;
      handle.release();
    },
  });

  pressPointer(trigger);

  assert.equal(dismissals, 0);
  assert.equal(getTopLayer(), handle);
});

test("[E5] only a primary press counts as outside", () => {
  const dismissedBy = (init: PressInit): boolean => {
    let dismissed = false;
    const handle = createLayer({
      element: makeElement(),
      onDismiss: () => {
        dismissed = true;
        handle.release();
      },
    });

    pressPointer(document.body, init);
    handle.release();
    return dismissed;
  };

  // A synthetic/legacy event with no `pointerType` still follows the button
  // rule; only touch and pen count without a primary button (E5).
  const dismissedByUnknownPointerType = (): boolean => {
    let dismissed = false;
    const handle = createLayer({
      element: makeElement(),
      onDismiss: () => {
        dismissed = true;
        handle.release();
      },
    });

    const event = new window.PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "button", { configurable: true, value: 2 });
    document.body.dispatchEvent(event);

    handle.release();
    return dismissed;
  };

  assert.equal(dismissedBy({ button: 2 }), false);
  assert.equal(dismissedBy({ button: 1 }), false);
  assert.equal(dismissedBy({ isPrimary: false }), false);
  assert.equal(dismissedBy({ pointerType: "touch" }), true);
  assert.equal(dismissedBy({ pointerType: "pen" }), true);
  assert.equal(dismissedByUnknownPointerType(), false);
});

test("[E6] a drag that starts inside and ends outside does not dismiss", () => {
  const panel = makeElement();

  let dismissals = 0;
  createLayer({
    element: panel,
    onDismiss: () => {
      dismissals += 1;
    },
  });

  pressPointer(panel);
  const pointerUp = new window.PointerEvent("pointerup", { bubbles: true, composed: true });
  document.body.dispatchEvent(pointerUp);

  assert.equal(dismissals, 0);
});

test("[E7] a press on the page scrollbar is ignored", (t) => {
  const root = document.documentElement;
  Object.defineProperty(root, "clientWidth", { configurable: true, value: 100 });
  Object.defineProperty(root, "clientHeight", { configurable: true, value: 100 });
  t.after(() => {
    Reflect.deleteProperty(root, "clientWidth");
    Reflect.deleteProperty(root, "clientHeight");
  });

  let dismissals = 0;
  createLayer({
    element: makeElement(),
    onDismiss: () => {
      dismissals += 1;
    },
  });

  pressPointer(root, { clientX: 150, clientY: 10 });

  assert.equal(dismissals, 0);
});

test("[E12] a portaled child keeps its parent open", () => {
  const parentElement = makeElement();
  const childElement = makeElement();

  let parentDismissals = 0;
  const parent = createLayer({
    element: parentElement,
    onDismiss: () => {
      parentDismissals += 1;
      parent.release();
    },
  });
  const child = createLayer({
    element: childElement,
    parent,
    onDismiss: () => {
      child.release();
    },
  });

  pressPointer(childElement);

  assert.equal(parentDismissals, 0);
  assert.equal(getTopLayer(), child);
});

test("[E13] a non-floating editing cell behaves like any other layer", () => {
  const table = makeElement("table");
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  row.append(cell);
  table.append(row);

  const order: string[] = [];
  const layer = createLayer({
    element: cell,
    onDismiss: (reason) => {
      order.push(reason);
      layer.release();
    },
  });

  pressPointer(makeElement());

  assert.deepEqual(order, ["outside-press"]);
  assert.equal(layer.depth, -1);
});

test("[E16] outsidePress: false is skipped, so the layer below still closes", () => {
  const order: string[] = [];

  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
      bottom.release();
    },
  });
  const top = createLayer({
    element: makeElement(),
    dismiss: { outsidePress: false },
    onDismiss: (reason) => {
      order.push(`top:${reason}`);
    },
  });

  pressPointer(document.body);

  assert.deepEqual(order, ["bottom:outside-press"]);
  assert.equal(getTopLayer(), top);
});

test("[D3] a modal with outsidePress: false stops the walk", () => {
  let bottomDismissals = 0;
  createLayer({
    element: makeElement(),
    onDismiss: () => {
      bottomDismissals += 1;
    },
  });
  const modal = createLayer({
    element: makeElement(),
    modal: true,
    dismiss: { outsidePress: false },
    onDismiss: () => {},
  });

  pressPointer(document.body);

  assert.equal(bottomDismissals, 0);
  assert.equal(getTopLayer(), modal);
});

test("[§4.4] a modal receives outside-press and stops the walk", () => {
  const order: string[] = [];

  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
    },
  });
  const modal = createLayer({
    element: makeElement(),
    modal: true,
    onDismiss: (reason) => {
      order.push(`modal:${reason}`);
      modal.release();
    },
  });

  pressPointer(document.body);

  assert.deepEqual(order, ["modal:outside-press"]);
  assert.equal(getTopLayer(), bottom);
});

test("[E17] a non-modal layer above a modal closes first, then the modal", () => {
  const order: string[] = [];

  createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
    },
  });
  const modal = createLayer({
    element: makeElement(),
    modal: true,
    onDismiss: (reason) => {
      order.push(`modal:${reason}`);
      modal.release();
    },
  });
  const parallel = createLayer({
    element: makeElement(),
    parent: modal,
    onDismiss: (reason) => {
      order.push(`parallel:${reason}`);
      parallel.release();
    },
  });

  pressPointer(document.body);

  assert.deepEqual(order, ["parallel:outside-press", "modal:outside-press"]);
  assert.equal(parallel.depth, -1);
  assert.equal(modal.depth, -1);
});

test("[D16] an outsidePress predicate can claim the press", () => {
  const outcomes: string[] = [];

  const claiming = createLayer({
    element: makeElement(),
    dismiss: { outsidePress: () => false },
    onDismiss: (reason) => {
      outcomes.push(`claiming:${reason}`);
    },
  });

  pressPointer(document.body);
  assert.equal(outcomes.length, 0);
  assert.equal(getTopLayer(), claiming);

  claiming.release();

  const accepting = createLayer({
    element: makeElement(),
    dismiss: { outsidePress: () => true },
    onDismiss: (reason) => {
      outcomes.push(`accepting:${reason}`);
      accepting.release();
    },
  });

  pressPointer(document.body);
  assert.deepEqual(outcomes, ["accepting:outside-press"]);
  assert.equal(accepting.depth, -1);
});

test("[D6] a press inside the layer's shadow root counts as inside", () => {
  const host = makeElement();
  const shadow = host.attachShadow({ mode: "open" });
  const button = document.createElement("button");
  shadow.append(button);

  let dismissals = 0;
  const handle = createLayer({
    element: host,
    onDismiss: () => {
      dismissals += 1;
      handle.release();
    },
  });

  pressPointer(button);

  assert.equal(dismissals, 0);
  assert.equal(getTopLayer(), handle);
});

test("[P1] [P2] one capture pointerdown listener serves every layer", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const pointerAdds = (): number => spy.added.filter((call) => call.type === "pointerdown").length;
  const pointerRemoves = (): number =>
    spy.removed.filter((call) => call.type === "pointerdown").length;

  assert.equal(pointerAdds(), 0);

  const handles = Array.from({ length: 3 }, () =>
    createLayer({ element: makeElement(), onDismiss: () => {} }),
  );

  assert.equal(pointerAdds(), 1);
  const pointerListener = spy.added.find((call) => call.type === "pointerdown");
  assert.equal(pointerListener?.capture, true);
  assert.equal(pointerListener?.passive, true);

  for (const handle of handles) {
    handle.release();
  }

  assert.equal(pointerRemoves(), 1);
});

test("[P3] the scrollbar check reads layout at most once per event", (t) => {
  const root = document.documentElement;
  let widthReads = 0;
  Object.defineProperty(root, "clientWidth", {
    configurable: true,
    get: () => {
      widthReads += 1;
      return 100;
    },
  });
  Object.defineProperty(root, "clientHeight", { configurable: true, value: 100 });
  t.after(() => {
    Reflect.deleteProperty(root, "clientWidth");
    Reflect.deleteProperty(root, "clientHeight");
  });

  createLayer({ element: makeElement(), onDismiss: () => {} });

  pressPointer(root, { clientX: 150, clientY: 10 });

  assert.equal(widthReads, 1);
});

test("[D2] outside-press dismissal never prevents default", () => {
  createLayer({ element: makeElement(), onDismiss: () => {} });

  const event = pressPointer(document.body);

  assert.equal(event.defaultPrevented, false);
});

test("[§3.1] layers from both module copies take part in one walk", () => {
  const order: string[] = [];

  secondary.createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`copy:${reason}`);
    },
  });
  const primary = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`primary:${reason}`);
      primary.release();
    },
  });

  pressPointer(document.body);

  assert.deepEqual(order, ["primary:outside-press", "copy:outside-press"]);
});

test("[E10] a disconnected top layer does not absorb the press", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const order: string[] = [];
  const topElement = makeElement();
  createLayer({
    element: topElement,
    onDismiss: (reason) => {
      order.push(`top:${reason}`);
    },
  });
  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      order.push(`bottom:${reason}`);
      bottom.release();
    },
  });

  topElement.remove();
  pressPointer(document.body);

  assert.deepEqual(order, ["bottom:outside-press"]);
  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /without release/);
});

test("[P3] an outside press resolves a layer's region sources once", () => {
  const panel = makeElement();
  const extra = makeElement();
  const outside = makeElement();
  let resolutions = 0;

  const layer = createLayer({
    element: panel,
    inside: [
      () => {
        resolutions += 1;
        return extra;
      },
    ],
    onDismiss: () => {},
  });
  resolutions = 0;

  pressPointer(outside);
  assert.equal(resolutions, 1);

  layer.release();
});
