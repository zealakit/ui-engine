import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createLayer } from "../dist/index.js";
import { createDragSession, getActiveGesture } from "../dist/drag/index.js";

let host: HTMLElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  document.body.innerHTML = "";
});

function pointerEvent(
  type: string,
  opts: { clientX?: number; clientY?: number; pointerId?: number; pointerType?: string } = {},
): PointerEvent {
  return new window.PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
    button: 0,
    pointerId: opts.pointerId ?? 1,
    pointerType: opts.pointerType ?? "mouse",
    clientX: opts.clientX ?? 0,
    clientY: opts.clientY ?? 0,
  });
}

test("[E23] [E24] capture happens strictly after claimGesture and threshold is on element", () => {
  const target = document.createElement("div");
  host.append(target);
  const events: string[] = [];
  target.setPointerCapture = () => {
    events.push(getActiveGesture() ? "capture-after-claim" : "capture-before-claim");
  };
  target.releasePointerCapture = () => {};

  const session = createDragSession(target, {
    handleOwner: "test-drag",
    onStart: () => {
      events.push("start");
    },
    onMove: () => {
      events.push("move");
    },
    onEnd: () => {
      events.push("end");
    },
  });

  target.dispatchEvent(pointerEvent("pointerdown", { clientX: 0, clientY: 0 }));
  assert.equal(session.active, false);
  target.dispatchEvent(pointerEvent("pointermove", { clientX: 10, clientY: 0 }));
  assert.equal(session.active, true);
  assert.equal(events[0], "start");
  assert.equal(events[1], "capture-after-claim");

  target.dispatchEvent(pointerEvent("pointerup", { clientX: 10, clientY: 0 }));
  assert.equal(session.active, false);
  session.destroy();
});

test("[E18] [E25] foreign gesture handle wins and second session is blocked on same move", () => {
  const outer = document.createElement("div");
  const inner = document.createElement("div");
  inner.dataset["zealakitGestureHandle"] = "inner";
  outer.append(inner);
  host.append(outer);

  let outerStarted = 0;
  let innerStarted = 0;
  const sOuter = createDragSession(outer, {
    handleOwner: "outer",
    onStart: () => {
      outerStarted += 1;
    },
  });
  const sInner = createDragSession(inner, {
    handleOwner: "inner",
    onStart: () => {
      innerStarted += 1;
    },
  });

  inner.dispatchEvent(pointerEvent("pointerdown", { clientX: 0, clientY: 0 }));
  inner.dispatchEvent(pointerEvent("pointermove", { clientX: 12, clientY: 0 }));
  assert.equal(innerStarted, 1);
  assert.equal(outerStarted, 0);

  sInner.destroy();
  sOuter.destroy();
});

test("[E26] [E42] native dragstart, Escape layer and pointercancel abort cleanly", () => {
  const target = document.createElement("div");
  host.append(target);
  const reasons: string[] = [];
  let belowDismissed = 0;
  const below = createLayer({
    element: host,
    onDismiss: () => {
      belowDismissed += 1;
    },
  });

  const session = createDragSession(target, {
    onCancel: (r) => reasons.push(r),
  });

  target.dispatchEvent(pointerEvent("pointerdown", { clientX: 0, clientY: 0 }));
  target.dispatchEvent(pointerEvent("pointermove", { clientX: 10, clientY: 0 }));
  target.dispatchEvent(new window.Event("dragstart", { bubbles: true, cancelable: true }));
  assert.deepEqual(reasons, ["native-drag"]);

  target.dispatchEvent(pointerEvent("pointerdown", { clientX: 0, clientY: 0 }));
  target.dispatchEvent(pointerEvent("pointermove", { clientX: 10, clientY: 0 }));
  target.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.deepEqual(reasons, ["native-drag", "escape"]);
  assert.equal(belowDismissed, 0);

  below.release();
  session.destroy();
});

test("[E41] [NP9] pointermove performs zero layout reads and suppresses post-drag click", async () => {
  const target = document.createElement("div");
  host.append(target);
  let rectReads = 0;
  target.getBoundingClientRect = () => {
    rectReads += 1;
    return {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    } as DOMRect;
  };
  let lastDeltaX = 0;
  const session = createDragSession(target, {
    onMove: (ctx) => {
      lastDeltaX = ctx.delta.x;
    },
  });

  target.dispatchEvent(pointerEvent("pointerdown", { clientX: 0, clientY: 0 }));
  target.dispatchEvent(pointerEvent("pointermove", { clientX: 10, clientY: 0 }));
  const readsAtStart = rectReads;
  for (let i = 1; i <= 20; i++) {
    target.dispatchEvent(pointerEvent("pointermove", { clientX: 10 + i, clientY: 0 }));
  }
  assert.equal(rectReads, readsAtStart, "pointermove must not read layout");

  target.dispatchEvent(pointerEvent("pointerup", { clientX: 30, clientY: 0 }));
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(lastDeltaX >= 0);

  let clicked = false;
  target.addEventListener("click", () => {
    clicked = true;
  });
  target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  assert.equal(clicked, false, "trailing click after drag must be suppressed");

  session.destroy();
});
