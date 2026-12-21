import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { createLayer } from "../dist/index.js";
import { getModality, subscribeModality } from "../dist/internal/focus/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { getFocusScopesState } from "../dist/internal/focus-scopes.js";
import { resetGlobalState } from "./support/reset.ts";
import { pressKey, pressPointer, watchDocumentListeners } from "./support/dom.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

beforeEach(() => {
  resetGlobalState();
});

function makeInput(): HTMLInputElement {
  const input = document.createElement("input");
  document.body.append(input);
  return input;
}

test("[D7] before any input the modality is keyboard", () => {
  assert.equal(getModality(), "keyboard");
});

test("[§5.5] keydown, pointerdown, and bare focus set the modality", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    mock.timers.reset();
  });

  const stop = subscribeModality(() => {});
  t.after(stop);

  pressKey(document.body, { key: "a" });
  assert.equal(getModality(), "keyboard");

  mock.timers.tick(0);
  makeInput().focus();
  assert.equal(getModality(), "virtual");

  mock.timers.tick(0);
  pressPointer(document.body);
  assert.equal(getModality(), "pointer");
});

test("[D17] focus in the same task as a press keeps pointer; later focus is virtual", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    mock.timers.reset();
  });

  const stop = subscribeModality(() => {});
  t.after(stop);

  const first = makeInput();
  pressPointer(document.body);
  first.focus();
  assert.equal(getModality(), "pointer");

  mock.timers.tick(0);

  const second = makeInput();
  second.focus();
  assert.equal(getModality(), "virtual");
});

test("[§5.5] modifier-only and shortcut keydowns do not switch to keyboard", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    mock.timers.reset();
  });

  const stop = subscribeModality(() => {});
  t.after(stop);

  pressPointer(document.body);
  assert.equal(getModality(), "pointer");

  pressKey(document.body, { key: "Shift" });
  assert.equal(getModality(), "pointer");

  pressKey(document.body, { key: "a", ctrlKey: true });
  assert.equal(getModality(), "pointer");

  pressKey(document.body, { key: "a", metaKey: true });
  assert.equal(getModality(), "pointer");
});

test("[§5.5] subscribers hear changes only, and cleanup is idempotent", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    mock.timers.reset();
  });

  const seen: string[] = [];
  const stopFirst = subscribeModality((modality) => {
    seen.push(`first:${modality}`);
  });
  const stopSecond = subscribeModality((modality) => {
    seen.push(`second:${modality}`);
  });
  t.after(stopSecond);

  pressPointer(document.body);
  assert.deepEqual(seen, ["first:pointer", "second:pointer"]);

  pressPointer(document.body);
  assert.equal(seen.length, 2);

  stopFirst();
  stopFirst();
  pressKey(document.body, { key: "a" });
  assert.deepEqual(seen.at(-1), "second:keyboard");
});

test("[P1] modality tracking runs only while a subscriber exists and leaves no timer", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const host = globalThis as unknown as {
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
  };
  const originalSetTimeout = host.setTimeout;
  const originalClearTimeout = host.clearTimeout;
  const timers = new Map<number, () => void>();
  let nextTimer = 1;

  host.setTimeout = ((callback: () => void) => {
    const id = nextTimer;
    nextTimer += 1;
    timers.set(id, callback);
    return id;
  }) as unknown as typeof setTimeout;
  host.clearTimeout = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  t.after(() => {
    host.setTimeout = originalSetTimeout;
    host.clearTimeout = originalClearTimeout;
  });

  assert.equal(spy.added.length, 0);

  const stop = subscribeModality(() => {});
  assert.deepEqual(spy.added.map((call) => call.type).sort(), [
    "focusin",
    "keydown",
    "pointerdown",
  ]);

  pressPointer(document.body);
  assert.equal(timers.size, 1);

  stop();

  assert.equal(spy.removed.length, 3);
  assert.equal(timers.size, 0);

  pressPointer(document.body);
  assert.equal(timers.size, 0);
});

test("[P2] modality tracking shares the hub listeners that layers already opened", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const layer = createLayer({ element: document.body, onDismiss: () => {} });
  const count = (type: string): number => spy.added.filter((call) => call.type === type).length;

  assert.equal(count("keydown"), 1);
  assert.equal(count("pointerdown"), 1);

  const stop = subscribeModality(() => {});

  assert.equal(count("keydown"), 1);
  assert.equal(count("pointerdown"), 1);
  assert.equal(count("focusin"), 1);

  stop();
  layer.release();
});

test("[S3] a wrong-shaped focus-scopes global is replaced", () => {
  const key = stateKey("focus-scopes");
  const foreign = { stack: "not a list" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  const stop = subscribeModality(() => {});

  assert.notEqual(store[key], foreign);
  assert.deepEqual(getFocusScopesState().stack, []);

  stop();
});

test("[§5.5] a throwing modality subscriber does not stop the next one", (t) => {
  const host = globalThis as unknown as { reportError?: (error: unknown) => void };
  const original = host.reportError;
  const errors: unknown[] = [];
  host.reportError = (error) => {
    errors.push(error);
  };
  t.after(() => {
    if (original === undefined) {
      Reflect.deleteProperty(host, "reportError");
    } else {
      host.reportError = original;
    }
  });

  const seen: string[] = [];
  const stopThrowing = subscribeModality(() => {
    throw new Error("subscriber failed");
  });
  const stopCounting = subscribeModality((modality) => {
    seen.push(modality);
  });

  pressPointer(document);
  assert.deepEqual(seen, ["pointer"]);
  assert.equal(errors.length, 1);

  stopThrowing();
  stopCounting();
});

test("[P1] several inputs in one task share one reset timer", (t) => {
  const host = globalThis as unknown as {
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
  };
  const originalSetTimeout = host.setTimeout;
  const originalClearTimeout = host.clearTimeout;
  let scheduled = 0;
  host.setTimeout = ((callback: () => void, ms?: number) => {
    scheduled += 1;
    return originalSetTimeout(callback, ms);
  }) as unknown as typeof setTimeout;
  t.after(() => {
    host.setTimeout = originalSetTimeout;
    host.clearTimeout = originalClearTimeout;
  });

  const stop = subscribeModality(() => {});
  pressKey(document.body, { key: "ArrowDown" });
  pressKey(document.body, { key: "ArrowDown" });

  assert.equal(scheduled, 1);
  stop();
});
