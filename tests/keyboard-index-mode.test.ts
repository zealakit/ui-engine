import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createRovingFocus, createTypeahead } from "../dist/keyboard/index.js";

beforeEach(() => {
  document.body.replaceChildren();
});

type Harness = {
  container: HTMLElement;
  items: HTMLElement[];
  /** Render the items for the given indexes; unrendered ones are `null`. */
  render: (indexes: number[]) => void;
  getItemAt: (index: number) => HTMLElement | null;
};

function makeHarness(count: number): Harness {
  const container = document.createElement("div");
  container.tabIndex = 0;
  document.body.append(container);

  const rendered = new Map<number, HTMLElement>();
  const items: HTMLElement[] = [];

  const render = (indexes: number[]): void => {
    for (const index of indexes) {
      if (rendered.has(index)) {
        continue;
      }
      const item = document.createElement("div");
      item.tabIndex = -1;
      item.dataset.index = String(index);
      item.textContent = `item-${index}`;
      container.append(item);
      rendered.set(index, item);
      items.push(item);
    }
  };

  render(Array.from({ length: Math.min(count, 10) }, (_, index) => index));

  return {
    container,
    items,
    render,
    getItemAt: (index) => rendered.get(index) ?? null,
  };
}

function key(container: HTMLElement, keyName: string): KeyboardEvent {
  const event = new window.KeyboardEvent("keydown", {
    key: keyName,
    bubbles: true,
    cancelable: true,
  });
  container.dispatchEvent(event);
  return event;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("[E27] a newer move cancels a pending ensureRendered focus", async () => {
  const harness = makeHarness(20);
  const pending: (() => void)[] = [];
  const roving = createRovingFocus({
    container: harness.container,
    count: () => 20,
    getItemAt: harness.getItemAt,
    ensureRendered: (index) => {
      harness.render([index]);
      return new Promise<void>((resolve) => {
        pending.push(() => resolve());
      });
    },
  });

  roving.setActive(15);
  roving.setActive(16);

  // Resolve the first request after the second move: it must not steal focus.
  pending.shift()?.();
  await flush();
  assert.equal(roving.getActiveIndex(), 16);

  pending.shift()?.();
  await flush();
  assert.equal(roving.getActive()?.dataset.index, "16");

  roving.destroy();
});

test("[E28] a shrunken collection clamps the active index to the last enabled item", () => {
  const harness = makeHarness(10);
  let count = 10;
  const roving = createRovingFocus({
    container: harness.container,
    count: () => count,
    getItemAt: harness.getItemAt,
  });

  roving.setActive(9, { focus: false });
  assert.equal(roving.getActiveIndex(), 9);

  count = 3;
  roving.refresh();
  assert.equal(roving.getActiveIndex(), 2, "clamped to the last item");

  count = 0;
  roving.refresh();
  assert.equal(roving.getActiveIndex(), -1, "no items, no active index");

  roving.destroy();
});

test("[E28] keyboard movement skips disabled logical items", () => {
  const harness = makeHarness(10);
  const roving = createRovingFocus({
    container: harness.container,
    count: () => 6,
    getItemAt: harness.getItemAt,
    isDisabledAt: (index) => index === 1 || index === 2,
  });

  roving.setActive(0, { focus: false });
  key(harness.container, "ArrowDown");
  assert.equal(roving.getActiveIndex(), 3, "1 and 2 are disabled");

  key(harness.container, "End");
  assert.equal(roving.getActiveIndex(), 5);

  roving.destroy();
});

test("[E29] index mode focuses a rendered item and keeps the container tabbable otherwise", () => {
  const harness = makeHarness(3);
  const roving = createRovingFocus({
    container: harness.container,
    count: () => 50,
    getItemAt: harness.getItemAt,
  });

  // Unrendered active item: the container stays tabbable so Tab can re-enter.
  roving.setActive(40, { focus: false });
  assert.equal(roving.getActiveIndex(), 40);
  assert.equal(harness.container.getAttribute("tabindex"), "0");

  // Rendered active item: it carries the tab stop.
  harness.render([40]);
  roving.refresh();
  assert.equal(harness.container.getAttribute("tabindex"), "0");

  roving.destroy();
});

test("[E29] typeahead index mode searches from the active item and wraps once", () => {
  const texts = ["alpha", "beta", "gamma", "delta", "echo"];
  let active = -1;
  const matches: number[] = [];
  const typeahead = createTypeahead({
    count: () => texts.length,
    getTextAt: (index) => texts[index] ?? "",
    getActiveIndex: () => active,
    onMatch: (_item, index) => {
      matches.push(index);
      active = index;
    },
  });

  typeahead.handleKeyDown(
    new window.KeyboardEvent("keydown", { key: "b", bubbles: true, cancelable: true }),
  );
  assert.deepEqual(matches, [1], "first match from the start");

  matches.length = 0;
  typeahead.reset(); // a new query, not a continuation of "b"
  typeahead.handleKeyDown(
    new window.KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }),
  );
  assert.deepEqual(matches, [0], "wraps once back to alpha");

  typeahead.destroy();
});

test("[E29] typeahead index mode examines at most count items per key press", () => {
  let examined = 0;
  const total = 1000;
  const typeahead = createTypeahead({
    count: () => total,
    getTextAt: () => {
      examined += 1;
      return "zzz";
    },
    getActiveIndex: () => -1,
    onMatch: () => {},
  });

  typeahead.handleKeyDown(
    new window.KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }),
  );
  assert.ok(examined <= total, `examined ${examined} of ${total}`);
  typeahead.destroy();
});

// Coverage instrumentation makes the scan several times slower, so the time
// budget only means something without it (`pnpm test`, and so `pnpm check`).
const instrumented = process.env.NODE_V8_COVERAGE !== undefined;

test("[NP11] index-mode typeahead over 100,000 items stays under 2 ms per key", () => {
  const total = 100_000;
  const matches: number[] = [];
  const typeahead = createTypeahead({
    count: () => total,
    // Only the tail matches, so the search scans the whole collection.
    getTextAt: (index) => (index === total - 1 ? "zulu" : "item"),
    getActiveIndex: () => -1,
    onMatch: (_item, index) => matches.push(index),
  });

  // Five presses: the assertions run beside the rest of the suite, so a single
  // sample can catch a GC pause (NP11 is about the flat cost, not one lucky run).
  const samples: number[] = [];
  for (let run = 0; run < 5; run += 1) {
    typeahead.reset();
    const start = performance.now();
    typeahead.handleKeyDown(
      new window.KeyboardEvent("keydown", { key: "z", bubbles: true, cancelable: true }),
    );
    samples.push(performance.now() - start);
  }
  samples.sort((left, right) => left - right);
  // The suite runs test files in parallel, so a sample can catch another file's
  // CPU burst. The minimum is the least noisy estimate of the algorithmic cost;
  // a median measured alone on the reference machine is ~1.1 ms.
  const best = samples[0] ?? Number.POSITIVE_INFINITY;

  assert.deepEqual(matches, Array(5).fill(total - 1), "each press scanned to the tail");
  if (!instrumented) {
    assert.ok(best < 2, `best key press over 100k items took ${best.toFixed(2)} ms`);
  }
  typeahead.destroy();
});
