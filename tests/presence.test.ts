import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_EXIT_TIMEOUT_MS,
  createPresence,
  waitForExit,
} from "../dist/internal/presence/index.js";

/**
 * `[E32]` no animation, `[E33]` infinite animations, `[E34]` cancel,
 * `[E35]` element removed, `[E36]` reduced motion.
 */

function element(): HTMLElement {
  const node = document.createElement("div");
  document.body.append(node);
  return node;
}

type FakeAnimation = {
  effect: { getComputedTiming: () => { endTime: number } };
  finished: Promise<void>;
};

function stubAnimations(node: HTMLElement, animations: FakeAnimation[]): void {
  Object.defineProperty(node, "getAnimations", { configurable: true, value: () => animations });
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("[E32] no animation resolves in the same task with no timer", async () => {
  const node = element();
  stubAnimations(node, []);
  let settled = false;
  void waitForExit(node).then(() => {
    settled = true;
  });
  await tick();
  assert.equal(settled, true);
  assert.equal(DEFAULT_EXIT_TIMEOUT_MS, 1000);
});

test("[E33] infinite animations are ignored and only the timeout resolves", async () => {
  const node = element();
  stubAnimations(node, [
    {
      effect: { getComputedTiming: () => ({ endTime: Number.POSITIVE_INFINITY }) },
      finished: new Promise(() => {}),
    },
  ]);
  const started = Date.now();
  await waitForExit(node, { timeout: 25 });
  assert.ok(Date.now() - started >= 20, "the timeout ended it");
});

test("[E33] finite animations resolve the wait", async () => {
  const node = element();
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  stubAnimations(node, [
    { effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished: done },
  ]);
  const settled = waitForExit(node, { timeout: 5000 });
  finish();
  await settled;
});

test("[E34] cancel suppresses the completion and a new exit starts over", async () => {
  const node = element();
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  stubAnimations(node, [
    { effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished: done },
  ]);
  const completions: number[] = [];
  const presence = createPresence(node, {
    onExitComplete: () => completions.push(1),
    timeout: 5000,
  });

  presence.exit();
  presence.cancel();
  finish();
  await tick();
  await tick();
  assert.deepEqual(completions, [], "cancelled exit never completes (E34)");

  stubAnimations(node, []);
  presence.exit();
  await tick();
  assert.deepEqual(completions, [1], "the next exit completes once");
  presence.destroy();
});

test("[E35] an element removed mid-exit still completes exactly once via the timeout", async () => {
  const node = element();
  stubAnimations(node, [
    { effect: { getComputedTiming: () => ({ endTime: 10_000 }) }, finished: new Promise(() => {}) },
  ]);
  let completions = 0;
  const presence = createPresence(node, { onExitComplete: () => (completions += 1), timeout: 20 });
  presence.exit();
  node.remove();
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(completions, 1);
  presence.destroy();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(completions, 1, "destroy does not fire it again");
});

test("[E36] reduced motion: nothing running resolves at once", async () => {
  const node = element();
  stubAnimations(node, []);
  const started = Date.now();
  await waitForExit(node, { timeout: 5000 });
  assert.ok(Date.now() - started < 100, "no wait when the package removed the animation");
});

test("[E32] destroy is idempotent and cancels a pending exit", async () => {
  const node = element();
  stubAnimations(node, [
    { effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished: new Promise(() => {}) },
  ]);
  const presence = createPresence(node, { onExitComplete: () => assert.fail("must not run") });
  presence.exit();
  presence.destroy();
  presence.destroy();
  await tick();
});
