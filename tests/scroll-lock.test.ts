import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createScrollLock } from "../dist/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { getScrollLockState } from "../dist/internal/scroll-lock.js";
import { resetGlobalState } from "./support/reset.ts";
import { watchDocumentListeners } from "./support/dom.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const store = globalThis as unknown as Record<symbol, unknown>;

const secondarySpecifier = "../dist/scroll-lock/create-scroll-lock.js?copy=2";
const secondary = (await import(secondarySpecifier)) as {
  createScrollLock: typeof createScrollLock;
};

beforeEach(() => {
  resetGlobalState();
  document.documentElement.removeAttribute("style");
});

/**
 * happy-dom reports `innerWidth = 1024` and `clientWidth = 0`, so tests pin the
 * layout: the engine derives the scrollbar width from their difference.
 */
function stubLayout(options: { scrollbarWidth?: number; clientWidth?: number } = {}): () => void {
  const root = document.documentElement;
  const view = window as unknown as { innerWidth: number };
  const clientWidth = options.clientWidth ?? 100;
  const scrollbarWidth = options.scrollbarWidth ?? 0;

  Object.defineProperty(root, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(view, "innerWidth", {
    configurable: true,
    value: clientWidth + scrollbarWidth,
  });

  return () => {
    Reflect.deleteProperty(root, "clientWidth");
    Reflect.deleteProperty(view, "innerWidth");
  };
}

function overflow(): string {
  return document.documentElement.style.getPropertyValue("overflow");
}

function paddingRight(): string {
  return document.documentElement.style.getPropertyValue("padding-right");
}

test("[§6.1] first lock hides overflow; nesting keeps it; the last unlock restores", (t) => {
  t.after(stubLayout());

  const first = createScrollLock();
  assert.equal(overflow(), "hidden");
  assert.equal(getScrollLockState().count, 1);

  const second = createScrollLock();
  assert.equal(overflow(), "hidden");
  assert.equal(getScrollLockState().count, 2);

  first();
  assert.equal(overflow(), "hidden");
  assert.equal(getScrollLockState().count, 1);

  second();
  assert.equal(overflow(), "");
  assert.equal(getScrollLockState().count, 0);
});

test("[§6.1] scenario 3 scroll half: closing the inner dialog keeps the page locked", (t) => {
  t.after(stubLayout());

  const outerDialog = createScrollLock();
  const innerDialog = createScrollLock();

  innerDialog();
  assert.equal(overflow(), "hidden");

  outerDialog();
  assert.equal(overflow(), "");
});

test("[§6.1] releasing one lock twice does not decrement twice", (t) => {
  t.after(stubLayout());

  const first = createScrollLock();
  const second = createScrollLock();

  first();
  first();

  assert.equal(getScrollLockState().count, 1);
  assert.equal(overflow(), "hidden");

  second();
  assert.equal(getScrollLockState().count, 0);
  assert.equal(overflow(), "");
});

test("[§6.2] previous overflow and !important padding are restored exactly", (t) => {
  t.after(stubLayout({ scrollbarWidth: 15 }));

  const root = document.documentElement;
  root.style.setProperty("overflow", "scroll");
  root.style.setProperty("padding-right", "4px", "important");

  const unlock = createScrollLock();
  assert.equal(overflow(), "hidden");
  assert.equal(paddingRight(), "19px");

  unlock();

  assert.equal(overflow(), "scroll");
  assert.equal(paddingRight(), "4px");
  assert.equal(root.style.getPropertyPriority("padding-right"), "important");
});

test("[§6.2] no previous inline values are removed again", (t) => {
  t.after(stubLayout({ scrollbarWidth: 15 }));

  const unlock = createScrollLock();
  unlock();

  assert.equal(overflow(), "");
  assert.equal(paddingRight(), "");

  const style = document.documentElement.getAttribute("style") ?? "";
  assert.equal(/overflow|padding-right/.test(style), false);
});

test("[§6.2] scrollbar width 15 plus computed padding 10 becomes 25px", (t) => {
  t.after(stubLayout({ scrollbarWidth: 15 }));

  const root = document.documentElement;
  root.style.paddingRight = "10px";

  const unlock = createScrollLock();
  assert.equal(paddingRight(), "25px");

  unlock();
  assert.equal(paddingRight(), "10px");
});

test("[§6.2] scrollbar-gutter: stable already reserves space, so no padding is added", (t) => {
  t.after(stubLayout({ scrollbarWidth: 15 }));

  const root = document.documentElement;
  root.style.paddingRight = "10px";
  root.style.setProperty("scrollbar-gutter", "stable");

  const unlock = createScrollLock();
  assert.equal(paddingRight(), "10px");

  unlock();
  assert.equal(paddingRight(), "10px");
});

test("[§6.2] overlay scrollbars (width 0) leave padding untouched", (t) => {
  t.after(stubLayout({ scrollbarWidth: 0 }));

  const root = document.documentElement;
  root.style.paddingRight = "7px";

  const unlock = createScrollLock();
  assert.equal(paddingRight(), "7px");

  unlock();
  assert.equal(paddingRight(), "7px");
});

test("[S2] the lock writes through CSSOM, never a style attribute string", (t) => {
  t.after(stubLayout({ scrollbarWidth: 15 }));

  const root = document.documentElement;
  const style = root.style;
  const originalSetProperty = style.setProperty.bind(style);
  const names: string[] = [];

  style.setProperty = (name: string, value: string | null, priority?: string): void => {
    names.push(name);
    originalSetProperty(name, value, priority);
  };
  t.after(() => {
    Reflect.deleteProperty(style, "setProperty");
  });

  const unlock = createScrollLock();
  unlock();

  assert.ok(names.includes("overflow"));
  assert.ok(names.includes("padding-right"));

  // happy-dom mirrors CSSOM writes into the `style` attribute through the DOM
  // implementation itself, so a `setAttribute` spy cannot distinguish engine
  // writes from the shim's own sync. S2 is enforced at source level by
  // `scripts/check-source.mjs`; assert the built module has no such write.
  const moduleSource = readFileSync(
    fileURLToPath(new URL("../dist/scroll-lock/create-scroll-lock.js", import.meta.url)),
    "utf8",
  );
  assert.equal(moduleSource.includes("setAttribute"), false);
});

test("[P1] locking adds no listeners and no timers", (t) => {
  t.after(stubLayout());

  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const host = globalThis as unknown as { setTimeout: typeof setTimeout };
  const originalSetTimeout = host.setTimeout;
  let timers = 0;
  host.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    timers += 1;
    return originalSetTimeout(...args);
  }) as unknown as typeof setTimeout;
  t.after(() => {
    host.setTimeout = originalSetTimeout;
  });

  const unlock = createScrollLock();
  unlock();

  assert.equal(spy.added.length, 0);
  assert.equal(timers, 0);
});

test("[S3] a wrong-shaped scroll-lock global is replaced", (t) => {
  t.after(stubLayout());

  const key = stateKey("scroll-lock");
  const foreign = { count: "not a number" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  const unlock = createScrollLock();

  assert.notEqual(store[key], foreign);
  assert.equal(getScrollLockState().count, 1);
  assert.equal(overflow(), "hidden");

  unlock();
  assert.equal(getScrollLockState().count, 0);
});

test("[§3.1] locks from two module copies share one count and one restore", (t) => {
  t.after(stubLayout());

  assert.notEqual(secondary.createScrollLock, createScrollLock);

  const copyUnlock = secondary.createScrollLock();
  const primaryUnlock = createScrollLock();

  assert.equal(getScrollLockState().count, 2);
  assert.equal(overflow(), "hidden");

  copyUnlock();
  assert.equal(getScrollLockState().count, 1);
  assert.equal(overflow(), "hidden");

  primaryUnlock();
  assert.equal(getScrollLockState().count, 0);
  assert.equal(overflow(), "");
});

test("[SSR] createScrollLock is inert without a document", () => {
  const script = `
    const before = Object.getOwnPropertySymbols(globalThis);
    const { createScrollLock } = await import("./dist/index.js");
    const unlock = createScrollLock();
    unlock();
    unlock();
    const added = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !before.includes(key))
      .map(String);
    console.log(JSON.stringify({ documentType: typeof document, added }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as { documentType: string; added: string[] };
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.added, []);
});

test("[P1] a throwing lock does not leak the count", () => {
  const view = window as unknown as {
    getComputedStyle: typeof getComputedStyle;
  };
  const original = view.getComputedStyle;
  Object.defineProperty(view, "getComputedStyle", {
    configurable: true,
    value: () => {
      throw new Error("computed style failed");
    },
  });

  assert.throws(() => createScrollLock(), /computed style failed/);
  assert.equal(getScrollLockState().count, 0);

  Object.defineProperty(view, "getComputedStyle", { configurable: true, value: original });
  const unlock = createScrollLock();
  assert.equal(getScrollLockState().count, 1);
  unlock();
  assert.equal(getScrollLockState().count, 0);
});
