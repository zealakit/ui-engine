import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  createLongPress,
  isPointerInside,
  isPrimaryPointer,
  onContextMenu,
} from "../dist/pointer/index.js";
import type { ContextMenuEvent } from "../dist/pointer/index.js";
import { resetGlobalState } from "./support/reset.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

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

type PointerInit = {
  pointerType?: string;
  button?: number;
  isPrimary?: boolean;
  pointerId?: number;
  clientX?: number;
  clientY?: number;
};

function pointerEvent(type: string, init: PointerInit = {}): PointerEvent {
  const event = new window.PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
  });

  const fields: Record<string, unknown> = {
    pointerType: init.pointerType ?? "touch",
    button: init.button ?? 0,
    isPrimary: init.isPrimary ?? true,
    pointerId: init.pointerId ?? 1,
    clientX: init.clientX ?? 10,
    clientY: init.clientY ?? 10,
  };
  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(event, key, { configurable: true, value });
  }

  return event;
}

function fire(target: EventTarget, type: string, init: PointerInit = {}): PointerEvent {
  const event = pointerEvent(type, init);
  target.dispatchEvent(event);
  return event;
}

function contextMenuEvent(
  init: {
    detail?: number;
    button?: number;
    clientX?: number;
    clientY?: number;
  } = {},
): MouseEvent {
  const event = new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  const fields: Record<string, unknown> = {
    detail: init.detail ?? 0,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  };
  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(event, key, { configurable: true, value });
  }
  return event;
}

function makeElement(tag = "div"): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

test("[E5] isPrimaryPointer matches the kernel's primary rule", () => {
  const cases: Array<[PointerInit, boolean]> = [
    [{ pointerType: "mouse", button: 0 }, true],
    [{ pointerType: "mouse", button: 1 }, false],
    [{ pointerType: "mouse", button: 2 }, false],
    [{ pointerType: "mouse", button: 0, isPrimary: false }, false],
    [{ pointerType: "touch", button: 0 }, true],
    [{ pointerType: "pen", button: 0 }, true],
  ];

  for (const [init, expected] of cases) {
    assert.equal(
      isPrimaryPointer(pointerEvent("pointerdown", init)),
      expected,
      JSON.stringify(init),
    );
  }

  // Synthetic/legacy events without a pointerType follow the button rule.
  const raw = new window.PointerEvent("pointerdown");
  Object.defineProperty(raw, "button", { configurable: true, value: 2 });
  assert.equal(isPrimaryPointer(raw), false);
});

test("[§7] isPointerInside resolves elements, getters, null, and shadow paths", () => {
  const panel = makeElement();
  const child = document.createElement("span");
  panel.append(child);
  const other = makeElement();

  const inside = fire(child, "pointerdown");
  assert.equal(isPointerInside(inside, [panel]), true);
  assert.equal(isPointerInside(inside, [() => panel]), true);
  assert.equal(isPointerInside(inside, [other]), false);
  assert.equal(isPointerInside(inside, [null]), false);
  assert.equal(isPointerInside(inside, []), false);

  const host = makeElement();
  const shadow = host.attachShadow({ mode: "open" });
  const shadowButton = document.createElement("button");
  shadow.append(shadowButton);
  const shadowEvent = fire(shadowButton, "pointerdown");
  assert.equal(isPointerInside(shadowEvent, [host]), true);
});

test("[§7] long press fires after the delay and exposes the pointerdown event", () => {
  const element = makeElement();
  const calls: PointerEvent[] = [];
  const stop = createLongPress(element, { onLongPress: (event) => calls.push(event) });

  const down = fire(element, "pointerdown", { pointerType: "touch", clientX: 4, clientY: 5 });
  clock.tick(499);
  assert.equal(calls.length, 0);

  clock.tick(1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0], down);

  stop();
});

test("[§7] long press is cancelled by release, cancel, movement, or scroll", () => {
  const element = makeElement();
  let calls = 0;
  const stop = createLongPress(element, { onLongPress: () => (calls += 1) });

  // Early release.
  fire(element, "pointerdown");
  clock.tick(300);
  fire(element, "pointerup");
  clock.tick(700);
  assert.equal(calls, 0);

  // Pointer cancel.
  fire(element, "pointerdown");
  fire(element, "pointercancel");
  clock.tick(700);
  assert.equal(calls, 0);

  // Movement beyond tolerance.
  fire(element, "pointerdown", { clientX: 10, clientY: 10 });
  fire(element, "pointermove", { clientX: 21, clientY: 10 });
  clock.tick(700);
  assert.equal(calls, 0);

  // Movement within tolerance still fires.
  fire(element, "pointerdown", { clientX: 10, clientY: 10 });
  fire(element, "pointermove", { clientX: 18, clientY: 14 });
  clock.tick(500);
  assert.equal(calls, 1);

  // Page scroll cancels.
  fire(element, "pointerdown");
  element.ownerDocument.defaultView?.dispatchEvent(new window.Event("scroll"));
  clock.tick(700);
  assert.equal(calls, 1);

  stop();
});

test("[§7] long press ignores mouse by default and honours pointerTypes", () => {
  const element = makeElement();
  let calls = 0;
  const stop = createLongPress(element, { onLongPress: () => (calls += 1) });

  fire(element, "pointerdown", { pointerType: "mouse", button: 0 });
  clock.tick(600);
  assert.equal(calls, 0);

  fire(element, "pointerdown", { pointerType: "pen" });
  clock.tick(600);
  assert.equal(calls, 1);

  stop();

  let mouseCalls = 0;
  const mouseStop = createLongPress(element, {
    onLongPress: () => (mouseCalls += 1),
    pointerTypes: ["mouse"],
  });
  fire(element, "pointerdown", { pointerType: "mouse", button: 0 });
  clock.tick(600);
  assert.equal(mouseCalls, 1);
  mouseStop();
});

test("[§7] long press suppresses the following click once", () => {
  const element = makeElement();
  const stop = createLongPress(element, { onLongPress: () => {} });

  fire(element, "pointerdown");
  clock.tick(500);

  const first = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  element.dispatchEvent(first);
  assert.equal(first.defaultPrevented, true);

  const second = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  element.dispatchEvent(second);
  assert.equal(second.defaultPrevented, false);

  stop();
});

test("[P1] cleanup cancels a pending long press and removes listeners", () => {
  const element = makeElement();
  let calls = 0;
  const stop = createLongPress(element, { onLongPress: () => (calls += 1) });

  fire(element, "pointerdown");
  assert.equal(clock.pendingTimers(), 1);
  stop();
  assert.equal(clock.pendingTimers(), 0);

  clock.tick(1000);
  fire(element, "pointerdown");
  clock.tick(1000);
  assert.equal(calls, 0);
});

test("[§7] onContextMenu normalizes right-click and prevents the native menu", () => {
  const element = makeElement();
  const calls: ContextMenuEvent[] = [];
  const stop = onContextMenu(element, (event) => calls.push(event));

  const native = contextMenuEvent({ detail: 1, button: 2, clientX: 12, clientY: 34 });
  element.dispatchEvent(native);

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.pointerType, "mouse");
  assert.equal(calls[0]?.clientX, 12);
  assert.equal(calls[0]?.clientY, 34);
  assert.equal(native.defaultPrevented, true);

  stop();
});

test("[§7] onContextMenu handles a touch long press once, absorbing Android's contextmenu", () => {
  const element = makeElement();
  const calls: ContextMenuEvent[] = [];
  const stop = onContextMenu(element, (event) => calls.push(event));

  fire(element, "pointerdown", { pointerType: "touch", clientX: 5, clientY: 6 });
  clock.tick(500);

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.pointerType, "touch");
  assert.equal(calls[0]?.clientX, 5);
  assert.equal(calls[0]?.clientY, 6);

  // Android may still fire the native event in the same gesture.
  element.dispatchEvent(contextMenuEvent({ detail: 1, button: 0, clientX: 5, clientY: 6 }));
  assert.equal(calls.length, 1);

  fire(element, "pointerup", { pointerType: "touch" });
  stop();
});

test("[§7] onContextMenu handles Android's native contextmenu first, then the long press", () => {
  const element = makeElement();
  const calls: ContextMenuEvent[] = [];
  const stop = onContextMenu(element, (event) => calls.push(event));

  fire(element, "pointerdown", { pointerType: "touch" });
  element.dispatchEvent(contextMenuEvent({ detail: 1, button: 0, clientX: 8, clientY: 9 }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.pointerType, "touch");

  clock.tick(600);
  assert.equal(calls.length, 1);

  fire(element, "pointerup", { pointerType: "touch" });
  stop();
});

test("[§7] onContextMenu maps keyboard requests to the element center", () => {
  const element = makeElement();
  element.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 50 }) as DOMRect;

  const calls: ContextMenuEvent[] = [];
  const stop = onContextMenu(element, (event) => calls.push(event));

  element.dispatchEvent(contextMenuEvent({ detail: 0, button: 0, clientX: 0, clientY: 0 }));

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.pointerType, "keyboard");
  assert.equal(calls[0]?.clientX, 60);
  assert.equal(calls[0]?.clientY, 45);

  stop();
});

test("[P1] onContextMenu cleanup removes listeners and the long-press timer", () => {
  const element = makeElement();
  let calls = 0;
  const stop = onContextMenu(element, () => (calls += 1));

  fire(element, "pointerdown", { pointerType: "touch" });
  assert.equal(clock.pendingTimers(), 1);
  stop();
  assert.equal(clock.pendingTimers(), 0);

  clock.tick(1000);
  element.dispatchEvent(contextMenuEvent({ detail: 1, button: 2 }));
  fire(element, "pointerdown", { pointerType: "touch" });
  clock.tick(1000);
  assert.equal(calls, 0);
});

test("[SSR] importing the /pointer subpath without a DOM is inert", () => {
  const script = `
    const before = Object.getOwnPropertySymbols(globalThis);
    const pointer = await import("./dist/pointer/index.js");
    const added = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !before.includes(key))
      .map(String);
    console.log(JSON.stringify({
      documentType: typeof document,
      added,
      exports: Object.keys(pointer).sort(),
    }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as {
    documentType: string;
    added: string[];
    exports: string[];
  };
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.added, []);
  assert.deepEqual(result.exports, [
    "createLongPress",
    "isPointerInside",
    "isPrimaryPointer",
    "onContextMenu",
  ]);
});

test("[§7] the click suppressor expires so a later click is not swallowed", () => {
  const element = makeElement();
  const stop = createLongPress(element, { onLongPress: () => {} });

  fire(element, "pointerdown");
  clock.tick(500);
  clock.tick(1000);

  const late = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  element.dispatchEvent(late);
  assert.equal(late.defaultPrevented, false);

  stop();
});

test("[P1] the window scroll listener exists only while a press is pending", (t) => {
  const element = makeElement();
  const view = window as unknown as {
    addEventListener: typeof addEventListener;
    removeEventListener: typeof removeEventListener;
  };
  const originalAdd = view.addEventListener;
  const originalRemove = view.removeEventListener;
  let added = 0;
  let removed = 0;

  Object.defineProperty(view, "addEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      if (type === "scroll") {
        added += 1;
      }
      originalAdd.call(view, type, listener, options as AddEventListenerOptions);
    },
  });
  Object.defineProperty(view, "removeEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      if (type === "scroll") {
        removed += 1;
      }
      originalRemove.call(view, type, listener, options as EventListenerOptions);
    },
  });
  t.after(() => {
    Object.defineProperty(view, "addEventListener", { configurable: true, value: originalAdd });
    Object.defineProperty(view, "removeEventListener", {
      configurable: true,
      value: originalRemove,
    });
  });

  const stop = createLongPress(element, { onLongPress: () => {} });
  assert.equal(added, 0);

  fire(element, "pointerdown");
  assert.equal(added, 1);

  fire(element, "pointerup");
  assert.equal(removed, 1);

  stop();
});
