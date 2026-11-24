import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createTypeahead } from "../dist/keyboard/index.js";
import { resetGlobalState } from "./support/reset.ts";

type TimerEntry = { at: number; run: () => void };

type FakeClock = {
  tick: (ms: number) => void;
  pendingTimers: () => number;
};

let clock: FakeClock;
let restoreClock: () => void;

function installFakeClock(): { clock: FakeClock; restore: () => void } {
  const host = globalThis as unknown as {
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
  };
  const originalSetTimeout = host.setTimeout;
  const originalClearTimeout = host.clearTimeout;
  let nextId = 1;
  let now = 0;
  const timers = new Map<number, TimerEntry>();

  host.setTimeout = ((run: () => void, ms = 0) => {
    const id = nextId;
    nextId += 1;
    timers.set(id, { at: now + ms, run });
    return id;
  }) as unknown as typeof setTimeout;

  host.clearTimeout = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  return {
    clock: {
      tick: (ms: number) => {
        now += ms;
        for (;;) {
          const due = [...timers.entries()]
            .filter(([, entry]) => entry.at <= now)
            .sort((left, right) => left[1].at - right[1].at)[0];
          if (due === undefined) {
            return;
          }
          timers.delete(due[0]);
          due[1].run();
        }
      },
      pendingTimers: () => timers.size,
    },
    restore: () => {
      host.setTimeout = originalSetTimeout;
      host.clearTimeout = originalClearTimeout;
    },
  };
}

beforeEach(() => {
  const fake = installFakeClock();
  clock = fake.clock;
  restoreClock = fake.restore;
  resetGlobalState();
});

afterEach(() => {
  restoreClock();
});

function makeItems(names: readonly string[]): HTMLElement[] {
  const list = document.createElement("ul");
  const items: HTMLElement[] = [];
  for (const name of names) {
    const item = document.createElement("li");
    item.textContent = name;
    list.append(item);
    items.push(item);
  }
  document.body.append(list);
  return items;
}

function press(
  key: string,
  init: KeyboardEventInit & { keyCode?: number; composing?: boolean } = {},
): KeyboardEvent {
  const { keyCode, composing, ...eventInit } = init;
  const event = new window.KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...eventInit,
  });
  if (keyCode !== undefined) {
    Object.defineProperty(event, "keyCode", { configurable: true, value: keyCode });
  }
  if (composing !== undefined) {
    Object.defineProperty(event, "isComposing", { configurable: true, value: composing });
  }
  return event;
}

type Harness = {
  items: HTMLElement[];
  matches: string[];
  type: (
    key: string,
    init?: KeyboardEventInit & { keyCode?: number; composing?: boolean },
  ) => boolean;
  reset: () => void;
  destroy: () => void;
  activeIndex: () => number;
};

function setup(names: readonly string[], start = -1): Harness {
  const items = makeItems(names);
  let activeIndex = start;
  const matches: string[] = [];

  const handle = createTypeahead({
    items: () => items,
    getActiveIndex: () => activeIndex,
    onMatch: (item, index) => {
      matches.push(item.textContent ?? "");
      activeIndex = index;
    },
  });

  return {
    items,
    matches,
    type: (key, init = {}) => handle.handleKeyDown(press(key, init)),
    reset: () => handle.reset(),
    destroy: () => handle.destroy(),
    activeIndex: () => activeIndex,
  };
}

test("[§7] a growing query finds a later match and resets after the timeout", () => {
  const harness = setup(["Apple", "Banana"], 0);

  assert.equal(harness.type("b"), true);
  assert.deepEqual(harness.matches, ["Banana"]);
  assert.equal(harness.activeIndex(), 1);

  assert.equal(harness.type("a"), true);
  assert.deepEqual(harness.matches, ["Banana", "Banana"]);

  clock.tick(500);
  assert.equal(clock.pendingTimers(), 0);

  assert.equal(harness.type("a"), true);
  assert.deepEqual(harness.matches, ["Banana", "Banana", "Apple"]);
});

test("[§7] a repeated character cycles through matching items", () => {
  const harness = setup(["Apple", "Apricot", "Banana"], 0);

  harness.type("a");
  harness.type("a");
  harness.type("a");

  assert.deepEqual(harness.matches, ["Apricot", "Apple", "Apricot"]);
});

test("[§7] search starts after the active item and wraps", () => {
  const fromLast = setup(["Apple", "Banana", "Cherry"], 2);
  fromLast.type("a");
  assert.deepEqual(fromLast.matches, ["Apple"]);

  const fromFirst = setup(["Apple", "Banana", "Cherry"], 0);
  fromFirst.type("c");
  assert.deepEqual(fromFirst.matches, ["Cherry"]);
});

test("[§7] Vietnamese diacritics match without accents", () => {
  const harness = setup(["Đậu", "Việt Nam"]);

  for (const key of ["v", "i", "e", "t"]) {
    harness.type(key);
  }
  // Each keystroke matches as the query grows; no wrong item ever matches.
  const lastViet = harness.matches[harness.matches.length - 1];
  assert.equal(lastViet, "Việt Nam");
  assert.ok(harness.matches.every((match) => match === lastViet));

  harness.reset();
  for (const key of ["d", "a", "u"]) {
    harness.type(key);
  }
  const lastDau = harness.matches[harness.matches.length - 1];
  assert.equal(lastDau, "Đậu");
  assert.ok(harness.matches.slice(4).every((match) => match === lastDau));
});

test("[E2] IME composition and keyCode 229 are not consumed", () => {
  const harness = setup(["Apple"]);

  assert.equal(harness.type("a", { composing: true }), false);
  assert.equal(harness.type("a", { keyCode: 229 }), false);
  assert.deepEqual(harness.matches, []);
  assert.equal(clock.pendingTimers(), 0);

  assert.equal(harness.type("a"), true);
  assert.deepEqual(harness.matches, ["Apple"]);
});

test("[§7] modifiers and non-printable keys are not consumed; Space only continues a query", () => {
  const harness = setup(["Apple"]);

  assert.equal(harness.type("a", { ctrlKey: true }), false);
  assert.equal(harness.type("a", { metaKey: true }), false);
  assert.equal(harness.type("a", { altKey: true }), false);
  assert.equal(harness.type("Enter"), false);
  assert.equal(harness.type("ArrowDown"), false);
  assert.equal(harness.type(" "), false);
  assert.equal(clock.pendingTimers(), 0);

  assert.equal(harness.type("a"), true);
  assert.equal(harness.type(" "), true);
});

test("[§7] disabled items never match", () => {
  const items = makeItems(["Apple", "Apricot", "Banana"]);
  const apricot = items[1];
  assert.ok(apricot);
  apricot.setAttribute("aria-disabled", "true");

  let activeIndex = 0;
  const matches: string[] = [];
  const handle = createTypeahead({
    items: () => items,
    getActiveIndex: () => activeIndex,
    onMatch: (item, index) => {
      matches.push(item.textContent ?? "");
      activeIndex = index;
    },
  });

  assert.equal(handle.handleKeyDown(press("a")), true);
  assert.deepEqual(matches, ["Apple"]);
  assert.equal(activeIndex, 0);
});

test("[P1] reset and destroy leave no timer, and destroy stops handling keys", () => {
  const harness = setup(["Apple"]);

  harness.type("a");
  assert.equal(clock.pendingTimers(), 1);
  harness.reset();
  assert.equal(clock.pendingTimers(), 0);

  harness.type("a");
  assert.equal(clock.pendingTimers(), 1);
  harness.destroy();
  assert.equal(clock.pendingTimers(), 0);
  assert.equal(harness.type("a"), false);
  assert.deepEqual(harness.matches, ["Apple", "Apple"]);
});

test("[§7] normalized text is computed at most once per item per key press", () => {
  const items = makeItems(["Apple", "Banana", "Cherry"]);
  const calls = new Map<HTMLElement, number>();
  const handle = createTypeahead({
    items: () => items,
    getText: (item) => {
      calls.set(item, (calls.get(item) ?? 0) + 1);
      return item.textContent ?? "";
    },
    getActiveIndex: () => 0,
    onMatch: () => {},
  });

  handle.handleKeyDown(press("b"));
  for (const count of calls.values()) {
    assert.ok(count <= 1);
  }
});
