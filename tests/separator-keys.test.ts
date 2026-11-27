import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createSeparatorKeys } from "../dist/keyboard/index.js";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  document.body.innerHTML = "";
});

test("[E47] horizontal splitter responds to ArrowUp/ArrowDown/Shift+Arrow/Home/End and updates ARIA", () => {
  const el = document.createElement("div");
  el.setAttribute("role", "separator");
  document.body.appendChild(el);

  let value = 50;
  let toggled = 0;
  const cleanup = createSeparatorKeys(el, {
    orientation: "horizontal",
    getValue: () => value,
    min: 10,
    max: 90,
    step: 2,
    largeStep: 10,
    onChange: (next) => {
      value = next;
    },
    onToggle: () => {
      toggled += 1;
    },
  });
  cleanups.push(cleanup);

  assert.equal(el.getAttribute("aria-valuemin"), "10");
  assert.equal(el.getAttribute("aria-valuemax"), "90");
  assert.equal(el.getAttribute("aria-valuenow"), "50");

  const up = new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true });
  el.dispatchEvent(up);
  assert.equal(value, 52);
  assert.equal(up.defaultPrevented, true);
  assert.equal(el.getAttribute("aria-valuenow"), "52");

  el.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "ArrowDown",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  assert.equal(value, 42);

  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
  assert.equal(value, 10);

  el.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
  assert.equal(value, 90);

  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  assert.equal(toggled, 1);

  // Unhandled key must not preventDefault
  const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  el.dispatchEvent(tab);
  assert.equal(tab.defaultPrevented, false);

  // IME composition ignored
  const ime = new KeyboardEvent("keydown", {
    key: "ArrowUp",
    isComposing: true,
    bubbles: true,
    cancelable: true,
  });
  el.dispatchEvent(ime);
  assert.equal(value, 90);
  assert.equal(ime.defaultPrevented, false);
});

test("[E47] [NP1] vertical splitter swaps ArrowLeft/ArrowRight in RTL and cleans up on destroy", () => {
  const el = document.createElement("div");
  el.dir = "rtl";
  document.body.appendChild(el);

  let value = 50;
  const cleanup = createSeparatorKeys(el, {
    orientation: "vertical",
    direction: "rtl",
    getValue: () => value,
    min: 0,
    max: 100,
    step: 5,
    onChange: (next) => {
      value = next;
    },
  });

  el.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }),
  );
  assert.equal(value, 55);

  el.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  assert.equal(value, 50);

  cleanup();
  el.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }),
  );
  assert.equal(value, 50);
});
