import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer } from "../dist/internal/layer/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { createRegion, getOwningRegion } from "../dist/internal/regions.js";
import { resetGlobalState } from "./support/reset.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

import { runIsolatedModule } from "./support/child.ts";

beforeEach(() => {
  resetGlobalState();
  delete store[stateKey("regions")];
});

function makeRegion(label?: string): { element: HTMLElement; id: string; release: () => void } {
  const element = document.createElement("section");
  element.tabIndex = 0;
  document.body.append(element);
  const region = createRegion({ element, label: label ?? null });
  return { element, id: region.id, release: region.release };
}

function pressF6(shiftKey = false): KeyboardEvent {
  const event = new window.KeyboardEvent("keydown", {
    key: "F6",
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

test("[§14.1] a region registers, updates and releases idempotently", () => {
  const first = makeRegion("first");
  const child = createRegion({ element: document.createElement("div"), parent: first.id });

  assert.match(first.id, /^zealakit-region-\d+$/);
  child.release();
  child.release();
  first.release();
  first.release();

  const state = store[stateKey("regions")] as { records: Map<string, unknown> };
  assert.equal(state.records.size, 0);
});

test("[§14.1] releasing a parent moves its children's link up", () => {
  const parent = makeRegion("parent");
  const childElement = document.createElement("div");
  parent.element.append(childElement);
  const child = createRegion({ element: childElement, parent: parent.id });
  parent.release();

  const state = store[stateKey("regions")] as {
    records: Map<string, { parent: string | null }>;
  };
  assert.equal(state.records.get(child.id)?.parent, null);
  child.release();
});

test("[§14.2] getOwningRegion returns the innermost region", () => {
  const outer = makeRegion("outer");
  const inner = document.createElement("div");
  outer.element.append(inner);
  const innerRegion = createRegion({ element: inner });

  assert.equal(getOwningRegion(inner), innerRegion.id);
  assert.equal(getOwningRegion(outer.element), outer.id);
  assert.equal(getOwningRegion(document.body), null);

  innerRegion.release();
  outer.release();
});

test("[§14.3] F6 and Shift+F6 cycle regions in document order and wrap", () => {
  const first = makeRegion("one");
  const second = makeRegion("two");
  const third = makeRegion("three");

  pressF6();
  assert.equal(document.activeElement, first.element);
  pressF6();
  assert.equal(document.activeElement, second.element);
  pressF6();
  assert.equal(document.activeElement, third.element);
  pressF6();
  assert.equal(document.activeElement, first.element);

  pressF6(true);
  assert.equal(document.activeElement, third.element);

  third.release();
  second.release();
  first.release();
});

test("[§14.3] a nested region joins the same flat cycle", () => {
  const outer = makeRegion("outer");
  const inner = document.createElement("section");
  inner.tabIndex = 0;
  outer.element.append(inner);
  const innerRegion = createRegion({ element: inner });

  outer.element.focus();
  pressF6();
  assert.equal(document.activeElement, inner);

  innerRegion.release();
  outer.release();
});

test("[§14.4] the focus target is the last focused element, else the first tabbable", () => {
  const region = makeRegion("editor");
  const button = document.createElement("button");
  const link = document.createElement("a");
  link.href = "#";
  region.element.append(button, link);

  button.focus();
  document.body.focus();
  pressF6();
  assert.equal(document.activeElement, button);

  region.element.remove();
  region.release();
});

test("[§14.4] a region without tabbable children focuses the region element", () => {
  const region = makeRegion("empty");
  pressF6();
  assert.equal(document.activeElement, region.element);
  assert.equal(region.element.tabIndex, 0);
  region.release();
});

test("[§14.5] an open modal limits the cycle to its own regions", () => {
  const page = makeRegion("page");
  const dialog = document.createElement("div");
  document.body.append(dialog);
  const inside = document.createElement("section");
  inside.tabIndex = 0;
  dialog.append(inside);
  const dialogRegion = createRegion({ element: inside });

  const layer = createLayer({ element: dialog, modal: true, onDismiss: () => {} });

  pressF6();
  assert.equal(document.activeElement, inside);
  pressF6();
  assert.equal(document.activeElement, inside);

  layer.release();
  dialogRegion.release();
  page.release();
});

test("[§14.6] F6 is ignored when prevented, composing, or unhandled", () => {
  const region = makeRegion("only");

  const prevented = new window.KeyboardEvent("keydown", {
    key: "F6",
    bubbles: true,
    cancelable: true,
  });
  prevented.preventDefault();
  document.body.dispatchEvent(prevented);
  assert.notEqual(document.activeElement, region.element);

  const composing = new window.KeyboardEvent("keydown", {
    key: "F6",
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(composing, "isComposing", { configurable: true, value: true });
  document.body.dispatchEvent(composing);
  assert.notEqual(document.activeElement, region.element);

  const handled = pressF6();
  assert.equal(document.activeElement, region.element);
  assert.equal(handled.defaultPrevented, true);

  region.release();
  const afterRelease = pressF6();
  assert.equal(afterRelease.defaultPrevented, false);
});

test("[§14.7] [P1] [P2] one keydown and one focusin subscription, none after the last release", (t) => {
  const documentRef = document;
  const originalAdd = documentRef.addEventListener;
  const originalRemove = documentRef.removeEventListener;
  const active = new Map<string, number>();

  Object.defineProperty(documentRef, "addEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      active.set(type, (active.get(type) ?? 0) + 1);
      originalAdd.call(documentRef, type, listener, options as AddEventListenerOptions);
    },
  });
  Object.defineProperty(documentRef, "removeEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      active.set(type, (active.get(type) ?? 0) - 1);
      originalRemove.call(documentRef, type, listener, options as EventListenerOptions);
    },
  });
  t.after(() => {
    Reflect.deleteProperty(documentRef, "addEventListener");
    Reflect.deleteProperty(documentRef, "removeEventListener");
  });

  const first = makeRegion("one");
  const second = makeRegion("two");
  assert.equal(active.get("keydown"), 1);
  assert.equal(active.get("focusin"), 1);

  first.release();
  assert.equal(active.get("keydown"), 1);
  second.release();
  assert.equal(active.get("keydown"), 0);
  assert.equal(active.get("focusin"), 0);
});

test("[§3.3] two copies share the cycle", () => {
  // Two real module instances in a child process (no DOM needed for the state
  // lookup); see gestures.test.ts for why it is a child.
  const script = `
    globalThis.document = { addEventListener() {}, removeEventListener() {} };
    const a = await import("./dist/internal/regions.js");
    const b = await import("./dist/internal/regions.js?copy=2");
    const element = { isConnected: true, contains: () => true };
    const region = a.createRegion({ element, label: "shared" });
    const seen = b.getOwningRegion(element);
    region.release();
    console.log(JSON.stringify({
      distinct: a.createRegion !== b.createRegion,
      id: region.id,
      seen,
    }));
  `;
  const result = runIsolatedModule<{ distinct: boolean; id: string; seen: string }>(script);

  assert.equal(result.distinct, true);
  assert.match(result.id, /^zealakit-region-/);
  assert.equal(result.seen, result.id);
});

test("[§14.8] F6 in one document never focuses a region in another", () => {
  const mainOne = makeRegion("main-one");
  const mainTwo = makeRegion("main-two");

  const other = document.implementation.createHTMLDocument("other");
  const otherElement = other.createElement("section");
  otherElement.id = "other-region";
  otherElement.tabIndex = 0;
  other.body.append(otherElement);
  const otherRegion = createRegion({ element: otherElement });

  pressF6();
  assert.equal(document.activeElement, mainOne.element);
  pressF6();
  assert.equal(document.activeElement, mainTwo.element);
  pressF6();
  assert.equal(document.activeElement, mainOne.element);

  assert.notEqual(other.activeElement, otherElement);
  otherRegion.release();
  mainTwo.release();
  mainOne.release();
});

test("[§14.8] a document with a single region keeps focus in it", () => {
  const only = makeRegion("only");
  pressF6();
  assert.equal(document.activeElement, only.element);
  pressF6();
  assert.equal(document.activeElement, only.element);
  only.release();
});

test("[§14.8] F6 in a second document cycles only that document", () => {
  // A fresh realm (happy-dom Window) with its own document, like an iframe.
  const script = `
    import { Window } from "happy-dom";
    const w = new Window({ url: "http://localhost/" });
    const globals = {
      window: w,
      document: w.document,
      Element: w.Element,
      HTMLElement: w.HTMLElement,
      Node: w.Node,
      getComputedStyle: w.getComputedStyle.bind(w),
      requestAnimationFrame: w.requestAnimationFrame.bind(w),
    };
    for (const [key, value] of Object.entries(globals)) globalThis[key] = value;
    const { createRegion } = await import("./dist/internal/regions.js");
    const outer = w.document.createElement("section");
    outer.id = "b-outer";
    outer.tabIndex = 0;
    w.document.body.append(outer);
    const button = w.document.createElement("button");
    button.id = "b-button";
    outer.append(button);
    const region = createRegion({ element: outer, label: "b" });
    w.document.body.dispatchEvent(
      new w.KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true }),
    );
    const first = w.document.activeElement?.id ?? "";
    w.document.body.dispatchEvent(
      new w.KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true }),
    );
    const second = w.document.activeElement?.id ?? "";
    region.release();
    console.log(JSON.stringify({ first, second, id: region.id }));
  `;
  const result = runIsolatedModule<{ first: string; second: string; id: string }>(script);
  assert.match(result.id, /^zealakit-region-/);
  assert.equal(result.first, "b-button");
  assert.equal(result.second, "b-button");
});

test("[E21] a removed region is pruned on the next F6 with one dev warning", (t) => {
  const originalWarn = console.warn;
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  t.after(() => {
    console.warn = originalWarn;
  });

  const gone = makeRegion("gone");
  gone.element.remove();

  assert.equal(getOwningRegion(document.body), null);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? "", /never released/);
  gone.release();
});

test("[S3] a regions state with the wrong shape is replaced", () => {
  const foreign = { records: [], lastFocused: new WeakMap() };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("regions")] = foreign;

  const region = makeRegion("fresh");
  assert.notEqual(store[stateKey("regions")], foreign);
  assert.equal(getOwningRegion(region.element), region.id);
  region.release();
});

test("[§14.1] update() re-resolves a lazy element after mount", () => {
  let element: HTMLElement | null = null;
  const region = createRegion({ element: () => element, label: "lazy" });

  assert.equal(getOwningRegion(document.body), null);

  element = document.createElement("section");
  document.body.append(element);
  region.update();
  assert.equal(getOwningRegion(element), region.id);

  region.release();
});

test("[§14.4] a removed last-focused element falls back to the first tabbable", () => {
  const region = makeRegion("editor");
  const first = document.createElement("button");
  const second = document.createElement("button");
  region.element.append(first, second);

  first.focus();
  first.remove();
  document.body.focus();
  pressF6();

  assert.equal(document.activeElement, second);
  region.release();
});

test("[§14.4] a region element with no tabindex gets tabindex=-1 before focus", () => {
  const element = document.createElement("section");
  document.body.append(element);
  assert.equal(element.getAttribute("tabindex"), null);
  const region = createRegion({ element });

  pressF6();
  assert.equal(document.activeElement, element);
  assert.equal(element.getAttribute("tabindex"), "-1");
  region.release();
});

test("[§14.5] a modal without a resolvable element does not limit the cycle", () => {
  const page = makeRegion("page");
  const layer = createLayer({ element: () => null, modal: true, onDismiss: () => {} });

  pressF6();
  assert.equal(document.activeElement, page.element);

  layer.release();
  page.release();
});

test("[§14.3] Shift+F6 from outside every region starts at the last one", () => {
  const first = makeRegion("one");
  const last = makeRegion("three");
  document.body.focus();

  pressF6(true);
  assert.equal(document.activeElement, last.element);

  last.release();
  first.release();
});

test("[§14.1] release prunes other disconnected regions", (t) => {
  const originalWarn = console.warn;
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  t.after(() => {
    console.warn = originalWarn;
  });

  const kept = makeRegion("kept");
  const gone = makeRegion("gone");
  gone.element.remove();

  kept.release();

  const state = store[stateKey("regions")] as { records: Map<string, unknown> };
  assert.equal(state.records.size, 0);
  assert.equal(warnings.length, 1);
});

test("[§14.3] a portaled child follows its parent in the F6 cycle", () => {
  const one = makeRegion("one");
  const two = makeRegion("two");
  const three = makeRegion("three");

  // `portal` is last in the DOM but declared as one's child.
  const portal = document.createElement("section");
  portal.tabIndex = 0;
  document.body.append(portal);
  const portalRegion = createRegion({ element: portal, parent: one.id });

  pressF6();
  assert.equal(document.activeElement, one.element);
  pressF6();
  assert.equal(document.activeElement, portal);
  pressF6();
  assert.equal(document.activeElement, two.element);
  pressF6();
  assert.equal(document.activeElement, three.element);

  portalRegion.release();
  three.release();
  two.release();
  one.release();
});

test("[§14.1] releasing the parent re-links the child to document order", () => {
  const one = makeRegion("one");
  const two = makeRegion("two");
  const portal = document.createElement("section");
  portal.tabIndex = 0;
  document.body.append(portal);
  const portalRegion = createRegion({ element: portal, parent: one.id });

  one.release();

  // Without a parent, the child is ordered by its own document position (last).
  pressF6();
  assert.equal(document.activeElement, two.element);
  pressF6();
  assert.equal(document.activeElement, portal);

  portalRegion.release();
  two.release();
});

test("[§14.1] update() follows a getter that points at a new element", () => {
  let element = document.createElement("section");
  element.tabIndex = 0;
  document.body.append(element);
  const region = createRegion({ element: () => element, label: "moving" });

  pressF6();
  assert.equal(document.activeElement, element);

  const replacement = document.createElement("section");
  replacement.id = "replacement";
  replacement.tabIndex = 0;
  document.body.append(replacement);
  element.remove();
  element = replacement;

  region.update();
  document.body.focus();
  pressF6();
  assert.equal(document.activeElement, replacement);

  region.release();
});

test("[§14.1] update() after release() does nothing", () => {
  const element = document.createElement("section");
  element.tabIndex = 0;
  document.body.append(element);
  const region = createRegion({ element, label: "released" });

  region.release();
  assert.doesNotThrow(() => region.update());
  assert.equal(getOwningRegion(element), null);
});

test("[E21] update() prunes a connected-then-removed region with one warning", (t) => {
  const originalWarn = console.warn;
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  t.after(() => {
    console.warn = originalWarn;
  });

  const element = document.createElement("section");
  element.tabIndex = 0;
  document.body.append(element);
  const region = createRegion({ element, label: "gone" });

  element.remove();
  region.update();
  region.update();

  assert.equal(warnings.length, 1);
  const state = store[stateKey("regions")] as { records: Map<string, unknown> };
  assert.equal(state.records.size, 0);
  assert.doesNotThrow(() => region.release());
});
