import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer, getTopLayer } from "../dist/internal/layer/index.js";
import type { LayerHandle } from "../dist/types/index.js";
import { captureWarnings, resetGlobalState } from "./support/reset.ts";
import { pressEscape, watchDocumentListeners } from "./support/dom.ts";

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

test("[§4.3] three stacked layers dismiss one per press, top first", () => {
  const order: string[] = [];
  const handles: LayerHandle[] = [];

  for (const name of ["bottom", "middle", "top"]) {
    const handle = createLayer({
      element: makeElement(),
      onDismiss: (reason, event) => {
        order.push(`${name}:${reason}:${event?.type}`);
        handle.release();
      },
    });
    handles.push(handle);
  }

  pressEscape();
  assert.deepEqual(order, ["top:escape-key:keydown"]);
  assert.equal(getTopLayer(), handles[1]);

  pressEscape();
  assert.deepEqual(order, ["top:escape-key:keydown", "middle:escape-key:keydown"]);
  assert.equal(getTopLayer(), handles[0]);

  pressEscape();
  assert.equal(order.length, 3);
  assert.equal(order[2], "bottom:escape-key:keydown");
  assert.equal(getTopLayer(), null);
});

test("[§4.3] Escape goes to the stack top even when focus is in a lower layer", () => {
  const bottomElement = makeElement();
  const input = document.createElement("input");
  bottomElement.append(input);

  let bottomDismisses = 0;
  let topDismisses = 0;

  const bottom = createLayer({
    element: bottomElement,
    onDismiss: () => {
      bottomDismisses += 1;
      bottom.release();
    },
  });
  const top = createLayer({
    element: makeElement(),
    onDismiss: () => {
      topDismisses += 1;
      top.release();
    },
  });

  input.focus();
  pressEscape(input);

  assert.equal(topDismisses, 1);
  assert.equal(bottomDismisses, 0);
  assert.equal(getTopLayer(), bottom);
});

test("[E1] escapeKey: false swallows Escape and protects lower layers", () => {
  const calls: string[] = [];
  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      calls.push(`bottom:${reason}`);
      bottom.release();
    },
  });
  const top = createLayer({
    element: makeElement(),
    dismiss: { escapeKey: false },
    onDismiss: (reason) => {
      calls.push(`top:${reason}`);
    },
  });

  pressEscape();

  assert.deepEqual(calls, []);
  assert.equal(getTopLayer(), top);
});

test("[E15] escapeKey: ignore passes Escape to the next lower layer", () => {
  const calls: string[] = [];
  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      calls.push(`bottom:${reason}`);
      bottom.release();
    },
  });
  const top = createLayer({
    element: makeElement(),
    dismiss: { escapeKey: "ignore" },
    onDismiss: (reason) => {
      calls.push(`top:${reason}`);
    },
  });

  pressEscape();

  assert.deepEqual(calls, ["bottom:escape-key"]);
  assert.equal(getTopLayer(), top);

  top.release();
  resetGlobalState();

  let allIgnoreCalls = 0;
  createLayer({
    element: makeElement(),
    dismiss: { escapeKey: "ignore" },
    onDismiss: () => {
      allIgnoreCalls += 1;
    },
  });
  createLayer({
    element: makeElement(),
    dismiss: { escapeKey: "ignore" },
    onDismiss: () => {
      allIgnoreCalls += 1;
    },
  });

  pressEscape();
  assert.equal(allIgnoreCalls, 0);
});

test("[E15] [E1] ignore above false stops the walk at the false layer", () => {
  const calls: string[] = [];
  const bottom = createLayer({
    element: makeElement(),
    dismiss: { escapeKey: false },
    onDismiss: () => {
      calls.push("bottom");
    },
  });
  const top = createLayer({
    element: makeElement(),
    dismiss: { escapeKey: "ignore" },
    onDismiss: () => {
      calls.push("top");
    },
  });

  pressEscape();

  assert.deepEqual(calls, []);
  assert.equal(getTopLayer(), top);
  assert.equal(bottom.depth, 0);
});

test("[E2] Escape is ignored while an IME is composing", () => {
  let dismissals = 0;
  createLayer({
    element: makeElement(),
    onDismiss: () => {
      dismissals += 1;
    },
  });

  pressEscape(document.body, { composing: true });
  assert.equal(dismissals, 0);

  pressEscape(document.body, { keyCode: 229 });
  assert.equal(dismissals, 0);
});

test("[E3] a component that calls preventDefault keeps its layer open", () => {
  const layerElement = makeElement();
  const input = document.createElement("input");
  layerElement.append(input);

  let dismissals = 0;
  createLayer({
    element: layerElement,
    onDismiss: () => {
      dismissals += 1;
    },
  });

  input.addEventListener("keydown", (event) => {
    event.preventDefault();
  });

  const event = pressEscape(input);

  assert.equal(event.defaultPrevented, true);
  assert.equal(dismissals, 0);
});

test("[§4.7] the shared listener is bubble phase, after inner handlers", () => {
  const layerElement = makeElement();
  const child = document.createElement("span");
  layerElement.append(child);

  const order: string[] = [];
  createLayer({
    element: layerElement,
    onDismiss: () => {
      order.push("engine");
    },
  });

  child.addEventListener("keydown", () => {
    order.push("component");
  });

  pressEscape(child);

  assert.deepEqual(order, ["component", "engine"]);
});

test("[§4.5] a layer that ignores onDismiss stays on top for the next Escape", () => {
  let dismissals = 0;
  const handle = createLayer({
    element: makeElement(),
    onDismiss: () => {
      dismissals += 1;
    },
  });

  pressEscape();
  assert.equal(dismissals, 1);
  assert.equal(getTopLayer(), handle);

  pressEscape();
  assert.equal(dismissals, 2);
  assert.equal(getTopLayer(), handle);
});

test("[E10] a disconnected top layer is pruned and does not eat the Escape", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const calls: string[] = [];
  const topElement = makeElement();
  const top = createLayer({
    element: topElement,
    onDismiss: () => {
      calls.push("top");
      top.release();
    },
  });
  const bottom = createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      calls.push(`bottom:${reason}`);
      bottom.release();
    },
  });

  topElement.remove();
  pressEscape();

  assert.deepEqual(calls, ["bottom:escape-key"]);
  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /removing from|without release/);
});

test("[P1] the keydown listener exists only while layers do", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const keydownAdds = (): number => spy.added.filter((call) => call.type === "keydown").length;
  const keydownRemoves = (): number => spy.removed.filter((call) => call.type === "keydown").length;

  assert.equal(keydownAdds(), 0);

  const handle = createLayer({ element: makeElement(), onDismiss: () => {} });
  assert.equal(keydownAdds(), 1);
  assert.equal(spy.added.find((call) => call.type === "keydown")?.passive, true);

  handle.release();
  assert.equal(keydownRemoves(), 1);

  pressEscape();
  assert.equal(keydownAdds(), 1);
});

test("[P1] no dismissal listener exists while every layer opts out", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const layer = createLayer({
    element: makeElement(),
    dismiss: { escapeKey: false, outsidePress: false },
    onDismiss: () => {},
  });

  assert.equal(spy.added.length, 0);

  // Turning one opt-out back on attaches that listener, and only that one.
  layer.update({ dismiss: { escapeKey: true } });
  assert.equal(spy.added.filter((call) => call.type === "keydown").length, 1);
  assert.equal(spy.added.filter((call) => call.type === "pointerdown").length, 0);

  layer.release();
  assert.equal(spy.removed.filter((call) => call.type === "keydown").length, 1);
});

test("[P2] ten layers still share one keydown listener", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const handles = Array.from({ length: 10 }, () =>
    createLayer({ element: makeElement(), onDismiss: () => {} }),
  );

  assert.equal(spy.added.filter((call) => call.type === "keydown").length, 1);

  for (const handle of handles) {
    handle.release();
  }

  assert.equal(spy.removed.filter((call) => call.type === "keydown").length, 1);
});

test("[D2] dismissal never prevents default", () => {
  createLayer({
    element: makeElement(),
    onDismiss: () => {},
  });

  const event = pressEscape();

  assert.equal(event.defaultPrevented, false);
});

test("[§3.1] a layer from the second module copy is dismissed by the first copy", () => {
  const primary = createLayer({ element: makeElement(), onDismiss: () => {} });

  let copyDismissals = 0;
  const copyLayer = secondary.createLayer({
    element: makeElement(),
    onDismiss: (reason) => {
      copyDismissals += 1;
      assert.equal(reason, "escape-key");
      copyLayer.release();
    },
  });

  pressEscape();

  assert.equal(copyDismissals, 1);
  assert.equal(getTopLayer(), primary);
});

test("[D2] a throwing onDismiss is reported and the hub keeps working", (t) => {
  const host = globalThis as unknown as {
    reportError?: ((error: unknown) => void) | undefined;
  };
  const original = host.reportError;
  const errors: unknown[] = [];
  host.reportError = (error) => {
    errors.push(error);
  };
  t.after(() => {
    host.reportError = original;
  });

  const bad = createLayer({
    element: makeElement(),
    onDismiss: () => {
      throw new Error("boom");
    },
  });

  pressEscape();
  assert.equal(errors.length, 1);
  assert.equal(getTopLayer(), bad);

  bad.release();

  let dismissed = false;
  const good = createLayer({
    element: makeElement(),
    onDismiss: () => {
      dismissed = true;
      good.release();
    },
  });

  pressEscape();
  assert.equal(dismissed, true);
  assert.equal(errors.length, 1);
});

test("[§4.3] non-Escape keys never dismiss", () => {
  let dismissals = 0;
  createLayer({
    element: makeElement(),
    onDismiss: () => {
      dismissals += 1;
    },
  });

  pressEscape(document.body, { key: "Enter" });
  pressEscape(document.body, { key: "a" });

  assert.equal(dismissals, 0);
});
