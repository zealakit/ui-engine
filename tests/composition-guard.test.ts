import assert from "node:assert/strict";
import { test } from "node:test";
import { createCompositionGuard, isImeComposing } from "../dist/keyboard/index.js";

/**
 * `[E30]` just-ended window and `[E31]` the one shared IME definition.
 */

function input(): HTMLInputElement {
  const element = document.createElement("input");
  document.body.append(element);
  return element;
}

function composition(type: string, data = ""): CompositionEvent {
  const event = new window.CompositionEvent(type, { bubbles: true });
  Object.defineProperty(event, "data", { configurable: true, value: data });
  return event;
}

function keydown(): KeyboardEvent {
  return new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("[E31] isImeComposing covers both isComposing and keyCode 229", () => {
  const composing = keydown();
  Object.defineProperty(composing, "isComposing", { configurable: true, value: true });
  assert.equal(isImeComposing(composing), true);

  const safari = keydown();
  Object.defineProperty(safari, "keyCode", { configurable: true, value: 229 });
  assert.equal(isImeComposing(safari), true);

  assert.equal(isImeComposing(keydown()), false);
});

test("[E30] the guard tracks composition, data and the end callback", () => {
  const element = input();
  const ended: string[] = [];
  const guard = createCompositionGuard(element, { onEnd: (text) => ended.push(text) });

  assert.equal(guard.composing, false);
  element.dispatchEvent(composition("compositionstart"));
  assert.equal(guard.composing, true);

  element.dispatchEvent(composition("compositionupdate", "12"));
  assert.equal(guard.data, "12");

  element.dispatchEvent(composition("compositionend", "12.5"));
  assert.equal(guard.composing, false);
  assert.equal(guard.data, "12.5");
  assert.deepEqual(ended, ["12.5"]);

  guard.destroy();
});

test("[E30] a keydown in the same task as compositionend is just-ended", async () => {
  const element = input();
  const guard = createCompositionGuard(element);

  element.dispatchEvent(composition("compositionstart"));
  element.dispatchEvent(composition("compositionend", "a"));

  assert.equal(guard.justEnded(keydown()), true, "the committing Enter is swallowed");

  await tick();
  assert.equal(guard.justEnded(keydown()), false, "the next task is a normal key");

  guard.destroy();
});

test("[E30] blur during a composition commits once and marks it ended", () => {
  const element = input();
  const ended: string[] = [];
  const guard = createCompositionGuard(element, { onEnd: (text) => ended.push(text) });

  element.dispatchEvent(composition("compositionstart"));
  element.dispatchEvent(composition("compositionupdate", "abc"));
  element.dispatchEvent(new window.Event("blur"));

  assert.equal(guard.composing, false);
  assert.deepEqual(ended, ["abc"]);
  assert.equal(guard.justEnded(keydown()), true);

  element.dispatchEvent(new window.Event("blur"));
  assert.deepEqual(ended, ["abc"], "a second blur does not commit again");

  guard.destroy();
});

test("[E30] destroy removes the listeners and is idempotent", () => {
  const element = input();
  const ended: string[] = [];
  const guard = createCompositionGuard(element, { onEnd: (text) => ended.push(text) });

  guard.destroy();
  guard.destroy();
  element.dispatchEvent(composition("compositionstart"));
  element.dispatchEvent(composition("compositionend", "x"));
  assert.deepEqual(ended, []);
  assert.equal(guard.composing, false);
  assert.equal(guard.justEnded(keydown()), false);
});
