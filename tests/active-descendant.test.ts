import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createActiveDescendant } from "../dist/keyboard/index.js";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  document.body.innerHTML = "";
});

function buildList(count: number, disabled = new Set<number>()) {
  const container = document.createElement("div");
  container.tabIndex = 0;
  const items: HTMLElement[] = [];
  for (let i = 0; i < count; i += 1) {
    const item = document.createElement("div");
    item.id = `opt-${i}`;
    item.textContent = `Option ${i}`;
    if (disabled.has(i)) {
      item.setAttribute("aria-disabled", "true");
    }
    container.appendChild(item);
    items.push(item);
  }
  document.body.appendChild(container);
  container.focus();
  return { container, items };
}

test("[E43] ArrowDown/ArrowUp/Home/End update aria-activedescendant while focus stays on container", () => {
  const { container, items } = buildList(4, new Set([1]));
  const changes: Array<[number, string | null]> = [];
  const handle = createActiveDescendant({
    container,
    count: () => items.length,
    getIdAt: (i) => items[i]?.id ?? null,
    getItemAt: (i) => items[i] ?? null,
    isDisabledAt: (i) => i === 1,
    onActiveChange: (index, id) => changes.push([index, id]),
  });
  cleanups.push(() => handle.destroy());

  assert.equal(handle.getActiveIndex(), -1);
  assert.equal(handle.getActiveId(), null);
  assert.equal(container.hasAttribute("aria-activedescendant"), false);

  assert.equal(
    handle.handleKeyDown(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
    true,
  );
  assert.equal(handle.getActiveIndex(), 0);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-0");
  assert.equal(document.activeElement, container);

  // Skips disabled index 1 -> moves to 2.
  assert.equal(
    handle.handleKeyDown(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
    true,
  );
  assert.equal(handle.getActiveIndex(), 2);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-2");

  // End jumps to 3, Home jumps to 0.
  handle.handleKeyDown(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
  assert.equal(handle.getActiveIndex(), 3);
  handle.handleKeyDown(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  assert.equal(handle.getActiveIndex(), 0);
  handle.handleKeyDown(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  assert.equal(handle.getActiveIndex(), 0); // wrap defaults to false

  handle.clear();
  assert.equal(handle.getActiveIndex(), -1);
  assert.equal(handle.getActiveId(), null);
  assert.equal(container.hasAttribute("aria-activedescendant"), false);
  assert.equal(document.activeElement, container);
  assert.deepEqual(changes.at(-1), [-1, null]);
});

test("[E27] slow ensureRendered superseded by a second move resolves only the latest index", async () => {
  const { container } = buildList(5);
  const rendered = new Map<number, HTMLElement>();
  const resolvers: Array<() => void> = [];

  const handle = createActiveDescendant({
    container,
    count: () => 5,
    getIdAt: (i) => `opt-${i}`,
    getItemAt: (i) => rendered.get(i) ?? null,
    ensureRendered: (i) =>
      new Promise<void>((resolve) => {
        resolvers.push(() => {
          const el = document.createElement("div");
          el.id = `opt-${i}`;
          rendered.set(i, el);
          resolve();
        });
      }),
  });
  cleanups.push(() => handle.destroy());

  handle.setActive(1);
  handle.setActive(3);

  // Resolve the stale first move first, then the latest move.
  resolvers[0]?.();
  await Promise.resolve();
  assert.equal(handle.getActiveIndex(), 3);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-3");

  resolvers[1]?.();
  await Promise.resolve();
  assert.equal(handle.getActiveIndex(), 3);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-3");
});

test("[E28] refresh clamps to last enabled item when count shrinks and clears on 0", () => {
  let count = 4;
  const disabled = new Set([2]);
  const { container } = buildList(4);
  const handle = createActiveDescendant({
    container,
    count: () => count,
    getIdAt: (i) => `opt-${i}`,
    isDisabledAt: (i) => disabled.has(i),
    initialIndex: 3,
  });
  cleanups.push(() => handle.destroy());

  assert.equal(handle.getActiveIndex(), 3);
  count = 3; // index 2 is disabled, so should clamp to 1
  handle.refresh();
  assert.equal(handle.getActiveIndex(), 1);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-1");

  count = 0;
  handle.refresh();
  assert.equal(handle.getActiveIndex(), -1);
  assert.equal(container.hasAttribute("aria-activedescendant"), false);
});

test("[E44] getItemAt element scrolls into view without moving DOM focus and respects scrollIntoView: false", () => {
  const { container, items } = buildList(3);
  const scrollCalls: Array<ScrollIntoViewOptions | boolean | undefined> = [];
  for (const item of items) {
    item.scrollIntoView = (arg?: ScrollIntoViewOptions | boolean) => {
      scrollCalls.push(arg);
    };
  }

  const handle = createActiveDescendant({
    container,
    count: () => items.length,
    getIdAt: (i) => items[i]?.id ?? null,
    getItemAt: (i) => items[i] ?? null,
  });
  cleanups.push(() => handle.destroy());

  handle.setActive(2);
  assert.equal(scrollCalls.length, 1);
  assert.deepEqual(scrollCalls[0], { block: "nearest", inline: "nearest" });
  assert.equal(document.activeElement, container);

  const noScroll = createActiveDescendant({
    container,
    count: () => items.length,
    getIdAt: (i) => items[i]?.id ?? null,
    getItemAt: (i) => items[i] ?? null,
    scrollIntoView: false,
  });
  cleanups.push(() => noScroll.destroy());
  noScroll.setActive(1);
  assert.equal(scrollCalls.length, 1);
});

test("[E45] [E2] [E31] IME composition keys are ignored without changing aria-activedescendant", () => {
  const { container, items } = buildList(3);
  const handle = createActiveDescendant({
    container,
    count: () => items.length,
    getIdAt: (i) => items[i]?.id ?? null,
    initialIndex: 0,
  });
  cleanups.push(() => handle.destroy());

  const composing = new KeyboardEvent("keydown", {
    key: "ArrowDown",
    isComposing: true,
    bubbles: true,
  });
  assert.equal(handle.handleKeyDown(composing), false);
  assert.equal(handle.getActiveIndex(), 0);

  const safari229 = new KeyboardEvent("keydown", {
    key: "ArrowDown",
    bubbles: true,
  });
  Object.defineProperty(safari229, "keyCode", { value: 229 });
  assert.equal(handle.handleKeyDown(safari229), false);
  assert.equal(handle.getActiveIndex(), 0);
  assert.equal(container.getAttribute("aria-activedescendant"), "opt-0");
});
