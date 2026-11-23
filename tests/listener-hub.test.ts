import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  addKeydownListener,
  addPointerdownListener,
  stateKey,
} from "../dist/internal/index.js";

const store = globalThis as unknown as Record<symbol, unknown>;

type AddCall = {
  type: string;
  capture: boolean;
  passive: boolean | undefined;
};

type ListenerSpy = {
  added: AddCall[];
  removed: AddCall[];
  restore: () => void;
};

type AddEventListenerLike = (
  type: string,
  listener: EventListenerOrEventListenerObject,
  options?: AddEventListenerOptions | boolean,
) => void;

function toCall(type: string, options?: AddEventListenerOptions | boolean): AddCall {
  if (typeof options === "boolean") {
    return { type, capture: options, passive: undefined };
  }
  return { type, capture: options?.capture === true, passive: options?.passive };
}

function watchDocumentListeners(): ListenerSpy {
  const documentRef = document;
  const originalAdd = documentRef.addEventListener;
  const originalRemove = documentRef.removeEventListener;
  const added: AddCall[] = [];
  const removed: AddCall[] = [];

  const track =
    (calls: AddCall[]): AddEventListenerLike =>
    (type, _listener, options) => {
      calls.push(toCall(type, options));
    };

  const add = track(added);
  const remove = track(removed);

  Object.defineProperty(documentRef, "addEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      add(type, listener, options as AddEventListenerOptions | boolean | undefined);
      originalAdd.call(documentRef, type, listener, options as AddEventListenerOptions | boolean);
    },
  });
  Object.defineProperty(documentRef, "removeEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      remove(type, listener, options as AddEventListenerOptions | boolean | undefined);
      originalRemove.call(
        documentRef,
        type,
        listener,
        options as AddEventListenerOptions | boolean,
      );
    },
  });

  return {
    added,
    removed,
    restore: () => {
      Reflect.deleteProperty(documentRef, "addEventListener");
      Reflect.deleteProperty(documentRef, "removeEventListener");
    },
  };
}

const noop = (): void => {};

test("[P1] the hub detaches after the last unsubscribe", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  let calls = 0;
  const cleanup = addKeydownListener(() => {
    calls += 1;
  });

  assert.equal(spy.added.length, 1);
  document.dispatchEvent(new window.KeyboardEvent("keydown"));
  assert.equal(calls, 1);

  cleanup();
  cleanup();
  assert.equal(spy.removed.length, 1);

  document.dispatchEvent(new window.KeyboardEvent("keydown"));
  assert.equal(calls, 1);
});

test("[P2] one keydown and one pointerdown listener serve every subscriber", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const cleanups = [
    addKeydownListener(noop),
    addKeydownListener(noop),
    addKeydownListener(noop),
    addPointerdownListener(noop),
    addPointerdownListener(noop),
    addPointerdownListener(noop),
  ];

  assert.deepEqual(
    spy.added.map((call) => call.type),
    ["keydown", "pointerdown"],
  );
  assert.equal(spy.added[0]?.capture, false);
  assert.equal(spy.added[1]?.capture, true);

  for (const cleanup of cleanups) {
    cleanup();
  }
  assert.equal(spy.removed.length, 2);
});

test("[P2] handlers that never preventDefault get a passive listener", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const cleanupKeydown = addKeydownListener(noop);
  const cleanupPointerdown = addPointerdownListener(noop);

  assert.equal(spy.added[0]?.passive, true);
  assert.equal(spy.added[1]?.passive, true);

  cleanupKeydown();
  cleanupPointerdown();
});

test("[P2] a handler that may preventDefault reattaches the shared listener", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const cleanupPassive = addKeydownListener(noop);
  const cleanupActive = addKeydownListener(noop, { passive: false });

  assert.deepEqual(
    spy.added.map((call) => call.passive),
    [true, false],
  );
  assert.equal(spy.removed.length, 1);

  cleanupActive();
  assert.equal(spy.added.at(-1)?.passive, true);

  cleanupPassive();
  assert.equal(spy.removed.length, 3);
});

test("[P1] pointerdown subscribers receive events in capture order", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const order: string[] = [];
  const cleanup = addPointerdownListener(() => {
    order.push("hub");
  });

  document.body.addEventListener("pointerdown", () => {
    order.push("body");
  });

  document.body.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true }));
  assert.deepEqual(order, ["hub", "body"]);

  cleanup();
});

test("[S3] a same-protocol listeners state with the wrong shape is replaced", () => {
  const key = stateKey("listeners");
  delete store[key];

  const foreign = { hubs: "not a WeakMap" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  let calls = 0;
  const cleanup = addKeydownListener(() => {
    calls += 1;
  });
  document.dispatchEvent(new window.KeyboardEvent("keydown"));
  assert.equal(calls, 1);

  cleanup();
  assert.notEqual(store[key], foreign);
});

test("[S3] a spoofed WeakMap tag without methods is replaced", (t) => {
  const key = stateKey("listeners");
  delete store[key];

  const foreign = { [Symbol.toStringTag]: "WeakMap" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  const spy = watchDocumentListeners();
  t.after(spy.restore);

  let calls = 0;
  let cleanup = (): void => {};
  assert.doesNotThrow(() => {
    cleanup = addKeydownListener(() => {
      calls += 1;
    });
  });

  assert.deepEqual(
    spy.added.map((call) => call.type),
    ["keydown"],
  );
  document.dispatchEvent(new window.KeyboardEvent("keydown"));
  assert.equal(calls, 1);

  cleanup();
  assert.ok(store[key] instanceof WeakMap);
  assert.notEqual(store[key], foreign);
});
