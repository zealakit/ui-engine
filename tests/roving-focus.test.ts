import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createRovingFocus } from "../dist/keyboard/index.js";
import type { RovingFocusItemOptions } from "../dist/keyboard/index.js";
import * as support from "./support/reset.ts";

const { resetGlobalState } = support;

beforeEach(() => {
  resetGlobalState();
});

type List = {
  container: HTMLElement;
  items: HTMLElement[];
};

function makeList(count: number): List {
  const container = document.createElement("div");
  const items: HTMLElement[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = `item ${index + 1}`;
    container.append(item);
    items.push(item);
  }
  document.body.append(container);
  return { container, items };
}

function keydown(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new window.KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function create(list: List, overrides: Partial<RovingFocusItemOptions> = {}) {
  return createRovingFocus({
    container: list.container,
    items: () => list.items,
    ...overrides,
  });
}

function tabbables(items: readonly HTMLElement[]): HTMLElement[] {
  return items.filter((item) => item.tabIndex === 0);
}

test("[§7] exactly one item is tabbable after create and after refresh", () => {
  const list = makeList(3);
  const handle = create(list);

  assert.deepEqual(
    list.items.map((item) => item.tabIndex),
    [0, -1, -1],
  );

  const fourth = document.createElement("button");
  fourth.type = "button";
  list.container.append(fourth);
  list.items.push(fourth);
  handle.refresh();

  assert.equal(tabbables(list.items).length, 1);
  assert.equal(list.items[0]?.tabIndex, 0);
  assert.equal(fourth.tabIndex, -1);

  list.items[0]?.remove();
  list.items.shift();
  handle.refresh();

  assert.equal(tabbables(list.items).length, 1);
  assert.equal(list.items[0]?.tabIndex, 0);

  handle.destroy();
});

test("[§7] vertical arrows move; horizontal arrows are ignored in vertical mode", () => {
  const list = makeList(3);
  const handle = create(list);

  const down = keydown(list.container, "ArrowDown");
  assert.equal(down.defaultPrevented, true);
  assert.equal(handle.getActive(), list.items[1]);
  assert.equal(document.activeElement, list.items[1]);
  assert.deepEqual(
    list.items.map((item) => item.tabIndex),
    [-1, 0, -1],
  );

  const right = keydown(list.container, "ArrowRight");
  assert.equal(right.defaultPrevented, false);
  assert.equal(handle.getActive(), list.items[1]);

  keydown(list.container, "ArrowUp");
  assert.equal(handle.getActive(), list.items[0]);

  handle.destroy();
});

test("[§7] RTL reverses horizontal arrows for dir rtl and auto", () => {
  const rtl = makeList(3);
  const rtlHandle = create(rtl, { orientation: "horizontal", dir: "rtl" });

  keydown(rtl.container, "ArrowRight");
  assert.equal(rtlHandle.getActive(), rtl.items[2]);

  keydown(rtl.container, "ArrowLeft");
  assert.equal(rtlHandle.getActive(), rtl.items[0]);
  rtlHandle.destroy();

  const auto = makeList(3);
  auto.container.style.direction = "rtl";
  const autoHandle = create(auto, { orientation: "horizontal" });

  keydown(auto.container, "ArrowRight");
  assert.equal(autoHandle.getActive(), auto.items[2]);
  autoHandle.destroy();
});

test("[§7] wrap, Home, and End", () => {
  const list = makeList(3);
  const handle = create(list, { wrap: false });

  keydown(list.container, "ArrowUp");
  assert.equal(handle.getActive(), list.items[0]);

  handle.setActive(2, { focus: false });
  keydown(list.container, "ArrowDown");
  assert.equal(handle.getActive(), list.items[2]);

  keydown(list.container, "Home");
  assert.equal(handle.getActive(), list.items[0]);

  keydown(list.container, "End");
  assert.equal(handle.getActive(), list.items[2]);

  handle.destroy();

  const wrapping = makeList(3);
  const wrappingHandle = create(wrapping);
  keydown(wrapping.container, "ArrowUp");
  assert.equal(wrappingHandle.getActive(), wrapping.items[2]);
  keydown(wrapping.container, "ArrowDown");
  assert.equal(wrappingHandle.getActive(), wrapping.items[0]);
  wrappingHandle.destroy();
});

test("[§7] disabled items are skipped and an all-disabled list does nothing", () => {
  const list = makeList(3);
  list.items[1]?.setAttribute("aria-disabled", "true");
  const handle = create(list);

  assert.equal(handle.getActive(), list.items[0]);
  keydown(list.container, "ArrowDown");
  assert.equal(handle.getActive(), list.items[2]);
  keydown(list.container, "ArrowUp");
  assert.equal(handle.getActive(), list.items[0]);
  handle.destroy();

  const all = makeList(3);
  for (const item of all.items) {
    item.setAttribute("aria-disabled", "true");
  }
  const allHandle = create(all);
  assert.equal(allHandle.getActive(), null);
  keydown(all.container, "ArrowDown");
  assert.equal(allHandle.getActive(), null);
  assert.equal(tabbables(all.items).length, 0);
  allHandle.destroy();
});

test("[E2] roving focus ignores keyCode 229 arrows (Safari IME)", () => {
  const list = makeList(3);
  const handle = create(list);
  keydown(list.container, "ArrowDown");
  const active = handle.getActive();

  // Safari reports `keyCode === 229` while a composition is open, even though
  // `isComposing` is false. The engine's shared IME check must cover it here too.
  const composing = new window.KeyboardEvent("keydown", {
    key: "ArrowDown",
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(composing, "keyCode", { configurable: true, value: 229 });
  list.container.dispatchEvent(composing);

  assert.equal(composing.defaultPrevented, false);
  assert.equal(handle.getActive(), active, "the roving item did not move");

  handle.destroy();
});

test("[§7] IME composition and modifier combinations are ignored", () => {
  const list = makeList(3);
  const handle = create(list);
  keydown(list.container, "ArrowDown");
  const active = handle.getActive();

  const composing = new window.KeyboardEvent("keydown", {
    key: "ArrowDown",
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(composing, "isComposing", { configurable: true, value: true });
  list.container.dispatchEvent(composing);
  assert.equal(composing.defaultPrevented, false);
  assert.equal(handle.getActive(), active);

  for (const modifier of ["ctrlKey", "metaKey", "altKey"] as const) {
    const event = keydown(list.container, "ArrowDown", { [modifier]: true });
    assert.equal(event.defaultPrevented, false, modifier);
    assert.equal(handle.getActive(), active, modifier);
  }

  handle.destroy();
});

test("[§7] focusin makes a pointer-focused item active", () => {
  const list = makeList(3);
  const changes: number[] = [];
  const handle = create(list, {
    onActiveChange: (_item, index) => changes.push(index),
  });

  list.items[2]?.focus();

  assert.equal(handle.getActive(), list.items[2]);
  assert.deepEqual(
    list.items.map((item) => item.tabIndex),
    [-1, -1, 0],
  );
  assert.deepEqual(changes, [2]);

  handle.destroy();
});

test("[§7] setActive controls tabindex and focus, and ignores disabled items", () => {
  const list = makeList(3);
  list.items[1]?.setAttribute("aria-disabled", "true");
  const handle = create(list);

  handle.setActive(2, { focus: false });
  assert.equal(handle.getActive(), list.items[2]);
  assert.equal(document.activeElement, document.body);

  handle.setActive(list.items[0]);
  assert.equal(document.activeElement, list.items[0]);

  handle.setActive(1, { focus: false });
  assert.equal(handle.getActive(), list.items[0]);

  handle.destroy();
});

test("[§7] destroy removes the keydown and focusin listeners", () => {
  const list = makeList(3);
  const handle = create(list);

  handle.destroy();
  keydown(list.container, "ArrowDown");
  assert.equal(handle.getActive(), list.items[0]);

  list.items[2]?.focus();
  assert.equal(handle.getActive(), list.items[0]);

  handle.destroy();
});

test("[§7] a missing container warns once and attaches after refresh", (t) => {
  const { captureWarnings } = support;
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const list = makeList(3);
  let container: HTMLElement | null = null;
  const handle = createRovingFocus({
    container: () => container,
    items: () => list.items,
  });

  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /container resolved to null/);

  container = list.container;
  document.body.append(list.container);
  handle.refresh();

  keydown(list.container, "ArrowDown");
  assert.equal(handle.getActive(), list.items[1]);

  keydown(list.container, "ArrowDown");
  assert.equal(handle.getActive(), list.items[2]);

  handle.destroy();
  keydown(list.container, "ArrowUp");
  assert.equal(handle.getActive(), list.items[2]);
});

test("[E14] direction alias works identically to dir for horizontal RTL roving focus", () => {
  const list = makeList(3);
  document.body.append(list.container);
  const handle = createRovingFocus({
    container: list.container,
    items: () => list.items,
    orientation: "horizontal",
    direction: "rtl",
  });

  // In RTL, ArrowLeft advances forward (0 -> 1) and ArrowRight moves backward (1 -> 0).
  keydown(list.container, "ArrowLeft");
  assert.equal(handle.getActive(), list.items[1]);
  keydown(list.container, "ArrowRight");
  assert.equal(handle.getActive(), list.items[0]);

  handle.destroy();
});
