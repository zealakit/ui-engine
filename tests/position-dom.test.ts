import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { computePosition } from "../dist/internal/position/compute-position.js";
import { getClippingRect, getViewportRect } from "../dist/internal/position/dom.js";
import type { PositionReference, Rect, VirtualReference } from "../dist/internal/position/types.js";

const restores: Array<() => void> = [];

function stubRect(element: Element, rect: Rect): void {
  Object.defineProperty(element, "getBoundingClientRect", {
    configurable: true,
    value: () => ({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      top: rect.y,
      left: rect.x,
      right: rect.x + rect.width,
      bottom: rect.y + rect.height,
      toJSON: () => rect,
    }),
  });
}

function stubNumber(element: Element, property: string, value: number): void {
  Object.defineProperty(element, property, { configurable: true, value });
}

type StyleMap = Map<Element, Record<string, string>>;

function stubComputedStyle(styles: StyleMap): void {
  const original = window.getComputedStyle.bind(window);
  const base: Record<string, string> = {
    transform: "none",
    perspective: "none",
    filter: "none",
    backdropFilter: "none",
    containerType: "normal",
    contain: "",
    willChange: "",
    direction: "ltr",
    overflow: "visible",
  };

  Object.defineProperty(window, "getComputedStyle", {
    configurable: true,
    value: (element: Element) =>
      ({ ...base, ...styles.get(element) }) as unknown as CSSStyleDeclaration,
  });

  restores.push(() => {
    Object.defineProperty(window, "getComputedStyle", { configurable: true, value: original });
  });
}

function floatingElement(): HTMLElement {
  const floating = document.createElement("div");
  document.body.append(floating);
  return floating;
}

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()?.();
  }
});

test("[§7] absolute coordinates are converted into the offset parent's space", () => {
  const parent = document.createElement("div");
  const revealWindow = document.createElement("div");
  const reference = document.createElement("button");
  const floating = floatingElement();
  revealWindow.append(floating);
  parent.append(revealWindow);
  document.body.append(parent, reference);

  stubRect(floating, { x: 500, y: 300, width: 120, height: 60 });
  stubRect(parent, { x: 40, y: 20, width: 800, height: 600 });
  stubRect(reference, { x: 200, y: 120, width: 100, height: 40 });
  stubNumber(parent, "scrollLeft", 10);
  stubNumber(parent, "scrollTop", 5);
  stubNumber(parent, "clientLeft", 2);
  stubNumber(parent, "clientTop", 3);
  Object.defineProperty(floating, "offsetParent", { configurable: true, value: parent });
  stubComputedStyle(new Map());

  const result = computePosition(reference, floating, {
    placement: "bottom-start",
    strategy: "absolute",
  });

  // reference: 200 - 40 - 2 + 10 = 168, 120 - 20 - 3 + 5 = 102
  assert.equal(result.x, 168);
  assert.equal(result.y, 142);
  assert.equal(result.placement, "bottom-start");
  assert.equal(result.strategy, "absolute");
  assert.deepEqual(result.rects.reference, { x: 200, y: 120, width: 100, height: 40 });
  assert.deepEqual(result.rects.floating, { x: 500, y: 300, width: 120, height: 60 });
  assert.deepEqual(result.shift, { x: 0, y: 0 });
});

test("[§7] RTL flips the aligned side of a vertical placement", () => {
  const parent = document.createElement("div");
  const reference = document.createElement("button");
  const floating = floatingElement();
  parent.append(floating);
  document.body.append(parent, reference);

  stubRect(floating, { x: 0, y: 0, width: 120, height: 60 });
  stubRect(parent, { x: 0, y: 0, width: 1000, height: 800 });
  stubRect(reference, { x: 100, y: 100, width: 200, height: 40 });
  Object.defineProperty(floating, "offsetParent", { configurable: true, value: parent });
  stubComputedStyle(new Map([[floating, { direction: "rtl" }]]));

  const result = computePosition(reference, floating, { placement: "bottom-start" });
  // LTR would be x = 100; RTL aligns to the reference's right edge: 100 + 200 - 120.
  assert.equal(result.x, 180);
});

test("[§7] fixed strategy uses a transformed ancestor as the containing block", () => {
  const block = document.createElement("div");
  const reference = document.createElement("button");
  const floating = floatingElement();
  block.append(floating);
  document.body.append(block, reference);

  stubRect(floating, { x: 0, y: 0, width: 100, height: 50 });
  stubRect(block, { x: 10, y: 5, width: 400, height: 400 });
  stubRect(reference, { x: 50, y: 50, width: 200, height: 20 });
  stubComputedStyle(new Map([[block, { transform: "translate(1px, 2px)" }]]));

  const result = computePosition(reference, floating, {
    placement: "bottom",
    strategy: "fixed",
  });

  // reference in block space: (40, 45); bottom-center: x = 40 + (200 - 100) / 2, y = 45 + 20.
  assert.equal(result.x, 90);
  assert.equal(result.y, 65);
  assert.equal(result.strategy, "fixed");
});

test("[§7] a virtual reference is measured like an element", () => {
  const floating = floatingElement();
  stubRect(floating, { x: 0, y: 0, width: 80, height: 40 });
  stubComputedStyle(new Map());

  const virtual: VirtualReference = {
    getBoundingClientRect: () => ({ x: 300, y: 200, width: 20, height: 20 }),
  };

  const result = computePosition(virtual as PositionReference, floating, {
    placement: "bottom-end",
  });

  // documentElement is the offset parent and has a zero rect in happy-dom.
  assert.equal(result.x, 240);
  assert.equal(result.y, 220);
});

test("[§7] the clipping boundary intersects the viewport and overflow ancestors", () => {
  const container = document.createElement("div");
  const floating = floatingElement();
  container.append(floating);
  document.body.append(container);

  stubRect(container, { x: 100, y: 50, width: 300, height: 200 });
  stubComputedStyle(new Map([[container, { overflow: "hidden" }]]));

  const viewport = getViewportRect(window);
  assert.deepEqual(getClippingRect(floating), { x: 100, y: 50, width: 300, height: 200 });

  const clipped = document.createElement("div");
  const inner = floatingElement();
  clipped.append(inner);
  document.body.append(clipped);
  stubRect(clipped, { x: -50, y: -20, width: 200, height: 100 });
  stubComputedStyle(new Map([[clipped, { overflow: "auto" }]]));

  assert.deepEqual(getClippingRect(inner), { x: 0, y: 0, width: 150, height: 80 });
  assert.deepEqual(getClippingRect(inner, "viewport"), viewport);

  const explicit = document.createElement("div");
  stubRect(explicit, { x: 60, y: 40, width: 100, height: 100 });
  assert.deepEqual(getClippingRect(inner, explicit), { x: 60, y: 40, width: 100, height: 100 });
});

test("[§7] computePosition keeps zero-size elements finite", () => {
  const reference = document.createElement("button");
  const floating = floatingElement();
  stubRect(reference, { x: 0, y: 0, width: 0, height: 0 });
  stubRect(floating, { x: 0, y: 0, width: 0, height: 0 });
  stubComputedStyle(new Map());

  const result = computePosition(reference, floating, { placement: "top-start" });
  assert.ok(Number.isFinite(result.x));
  assert.ok(Number.isFinite(result.y));
});

test("[TEST-UE-05] computePosition handles cross-realm elements without instanceof HTMLElement", () => {
  const foreignDoc = {
    body: document.body,
    documentElement: document.documentElement,
    defaultView: {
      innerWidth: 1024,
      innerHeight: 768,
      getComputedStyle: () => ({
        direction: "ltr",
        overflowX: "visible",
        overflowY: "visible",
        position: "static",
        transform: "none",
        borderLeftWidth: "0px",
        borderTopWidth: "0px",
        borderRightWidth: "0px",
        borderBottomWidth: "0px",
      }),
    },
  };

  const makeForeignRectEl = (rect: Rect, offsetParent: Element | null = null) =>
    ({
      nodeType: 1,
      tagName: "DIV",
      style: {},
      isConnected: true,
      ownerDocument: foreignDoc,
      parentElement: document.body,
      offsetParent,
      offsetWidth: rect.width,
      offsetHeight: rect.height,
      clientLeft: 0,
      clientTop: 0,
      clientWidth: rect.width,
      clientHeight: rect.height,
      scrollLeft: 0,
      scrollTop: 0,
      getBoundingClientRect: () => ({
        ...rect,
        top: rect.y,
        left: rect.x,
        right: rect.x + rect.width,
        bottom: rect.y + rect.height,
        toJSON: () => ({}),
      }),
    }) as unknown as HTMLElement;

  const foreignOffsetParent = makeForeignRectEl({ x: 0, y: 0, width: 200, height: 200 });
  const reference = makeForeignRectEl({ x: 20, y: 20, width: 80, height: 30 });
  const floating = makeForeignRectEl({ x: 0, y: 0, width: 100, height: 40 }, foreignOffsetParent);
  assert.equal(reference instanceof HTMLElement, false);
  assert.equal(floating instanceof HTMLElement, false);
  assert.equal(foreignOffsetParent instanceof HTMLElement, false);

  const result = computePosition(reference, floating, { placement: "bottom-start" });
  assert.ok(Number.isFinite(result.x));
  assert.ok(Number.isFinite(result.y));
});
