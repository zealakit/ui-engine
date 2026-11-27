import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { autoScrollSpeed, autoScrollStep, createAutoScroll } from "../dist/drag/index.js";

let host: HTMLElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  document.body.innerHTML = "";
});

test("[E40] autoScrollSpeed scales linearly inside edge zone and is 0 outside", () => {
  assert.equal(autoScrollSpeed(0), 20);
  assert.equal(autoScrollSpeed(20), 10);
  assert.equal(autoScrollSpeed(40), 0);
  assert.equal(autoScrollSpeed(80), 0);
});

test("[E40] autoScrollStep computes deltas near edges and createAutoScroll owns no rAF loop", () => {
  const container = document.createElement("div");
  container.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 200,
      bottom: 200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    }) as DOMRect;
  host.append(container);

  assert.deepEqual(autoScrollStep(container, { x: 100, y: 100 }), { x: 0, y: 0 });
  const nearBottomRight = autoScrollStep(container, { x: 195, y: 195 });
  assert.ok(nearBottomRight.x > 0 && nearBottomRight.y > 0);

  let rafCalls = 0;
  const origRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    rafCalls += 1;
    return origRaf ? origRaf(cb) : 1;
  }) as typeof requestAnimationFrame;

  try {
    const scroller = createAutoScroll({ container });
    scroller.update({ x: 195, y: 195 });
    assert.ok(container.scrollTop > 0);
    assert.ok(container.scrollLeft > 0);
    assert.equal(rafCalls, 0);
    scroller.stop();
  } finally {
    globalThis.requestAnimationFrame = origRaf;
  }
});
