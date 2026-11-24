import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  acquireInteractionLock,
  releaseInteractionLocksFor,
} from "../dist/internal/interaction-lock.js";
import { cancelActiveGesture, claimGesture, getActiveGesture } from "../dist/internal/gestures.js";
import { stateKey } from "../dist/internal/global-state.js";
import { resetGlobalState } from "./support/reset.ts";
import { runIsolatedModule } from "./support/child.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

beforeEach(() => {
  resetGlobalState();
  delete store[stateKey("interaction-lock")];
  delete store[stateKey("gestures")];
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
});

function styleOf(element: Element, property: string): string {
  return (element as HTMLElement).style.getPropertyValue(property);
}

test("[§13.7] the first acquire saves the page and the last release restores it", () => {
  document.documentElement.style.setProperty("cursor", "default");
  document.body.style.setProperty("user-select", "text");

  const lock = acquireInteractionLock({ cursor: "grabbing" });
  assert.match(lock.id, /^zealakit-lock-\d+$/);
  assert.equal(styleOf(document.documentElement, "cursor"), "grabbing");
  assert.equal(document.documentElement.style.getPropertyPriority("cursor"), "important");
  assert.equal(styleOf(document.body, "user-select"), "none");
  // `-webkit-user-select` is written for older WebKit, but happy-dom drops
  // vendor-prefixed properties from `style`, so the prefix is asserted in the
  // Playwright suite (`e2e/lock.spec.ts`) instead.

  lock.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "default");
  assert.equal(styleOf(document.body, "user-select"), "text");
});

test("[§13.7] nested locks restore exactly once, on the last release", () => {
  document.documentElement.style.setProperty("cursor", "default");
  const outer = acquireInteractionLock({ cursor: "grabbing" });
  const inner = acquireInteractionLock({ cursor: "col-resize" });

  assert.equal(styleOf(document.documentElement, "cursor"), "col-resize");

  outer.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "col-resize", "still locked");

  inner.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "default", "restored once");

  // Idempotent: a second release must not unlock a page that is already back.
  acquireInteractionLock({ cursor: "grabbing" });
  inner.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "grabbing");
});

test("[§13.7] restores a page value that had an important priority", () => {
  document.documentElement.style.setProperty("cursor", "wait", "important");
  const lock = acquireInteractionLock({ cursor: "grabbing" });
  lock.release();

  assert.equal(styleOf(document.documentElement, "cursor"), "wait");
  assert.equal(document.documentElement.style.getPropertyPriority("cursor"), "important");
});

test("[§13.7] update changes the winning request without changing the count", () => {
  const first = acquireInteractionLock({ cursor: "grabbing" });
  const second = acquireInteractionLock({ cursor: "col-resize" });
  first.update({ cursor: "move" });

  assert.equal(styleOf(document.documentElement, "cursor"), "move");

  first.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "col-resize");
  second.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "");
});

test("[§13.7] cancelling the owning gesture releases its lock", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const claim = claimGesture({ element, kind: "drag" });
  assert.ok(claim);

  acquireInteractionLock({ cursor: "grabbing", gestureId: claim.id });
  assert.equal(styleOf(document.documentElement, "cursor"), "grabbing");

  assert.equal(cancelActiveGesture("escape-key"), true);
  assert.equal(styleOf(document.documentElement, "cursor"), "", "cancel unlocks the page");
});

test("[§13.7] pruning the owning gesture releases its lock", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const claim = claimGesture({ element, kind: "drag" });
  assert.ok(claim);
  acquireInteractionLock({ cursor: "grabbing", gestureId: claim.id });

  element.remove();
  assert.equal(getActiveGesture(), null, "E19 prunes the disconnected owner");
  assert.equal(styleOf(document.documentElement, "cursor"), "", "prune unlocks the page");
});

test("[§13.7] releasing another gesture's lock leaves the page alone", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const claim = claimGesture({ element, kind: "drag" });
  assert.ok(claim);
  const lock = acquireInteractionLock({ cursor: "grabbing", gestureId: claim.id });

  releaseInteractionLocksFor("zealakit-gesture-nope");
  assert.equal(styleOf(document.documentElement, "cursor"), "grabbing", "still locked");

  lock.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "");
});

test("[§13.7] a malformed global state is replaced, not trusted", () => {
  store[stateKey("interaction-lock")] = {
    count: "many",
    cursor: 7,
    saved: { cursor: "nope" },
    owners: ["not-a-map"],
  };

  const lock = acquireInteractionLock({ cursor: "grabbing" });
  assert.equal(styleOf(document.documentElement, "cursor"), "grabbing");
  lock.release();
  assert.equal(styleOf(document.documentElement, "cursor"), "");
});

test("[§13.7] acquiring and releasing adds no document listener and no timer", (t) => {
  const added: string[] = [];
  const originalAdd = document.addEventListener.bind(document);
  const originalSetTimeout = globalThis.setTimeout;
  let timers = 0;

  document.addEventListener = ((type: string, ...rest: unknown[]) => {
    added.push(type);
    return (originalAdd as unknown as (...args: unknown[]) => void)(type, ...rest);
  }) as typeof document.addEventListener;
  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    timers += 1;
    return originalSetTimeout(...args);
  }) as typeof setTimeout;

  t.after(() => {
    document.addEventListener = originalAdd as typeof document.addEventListener;
    globalThis.setTimeout = originalSetTimeout;
    document.body.replaceChildren();
  });

  const element = document.createElement("div");
  document.body.append(element);
  const claim = claimGesture({ element, kind: "drag" });
  assert.ok(claim);
  const lock = acquireInteractionLock({ cursor: "grabbing", gestureId: claim.id });
  lock.update({ cursor: "move" });
  cancelActiveGesture("test");
  lock.release();

  assert.deepEqual(added, []);
  assert.equal(timers, 0);
});

test("[§13.7] two engine copies share one reference count", () => {
  const script = `
    const { Window } = await import("happy-dom");
    const window = new Window({ url: "https://example.test/" });
    globalThis.window = window;
    globalThis.document = window.document;

    const a = await import("./dist/internal/interaction-lock.js");
    const b = await import("./dist/internal/interaction-lock.js?copy=2");

    document.documentElement.style.setProperty("cursor", "default");
    const first = a.acquireInteractionLock({ cursor: "grabbing" });
    const second = b.acquireInteractionLock({ cursor: "col-resize" });

    first.release();
    const stillLocked = document.documentElement.style.getPropertyValue("cursor");
    const priority = document.documentElement.style.getPropertyPriority("cursor");
    second.release();
    const restored = document.documentElement.style.getPropertyValue("cursor");

    console.log(JSON.stringify({
      distinct: a.acquireInteractionLock !== b.acquireInteractionLock,
      stillLocked,
      priority,
      restored,
    }));
  `;
  const result = runIsolatedModule<{
    distinct: boolean;
    stillLocked: string;
    priority: string;
    restored: string;
  }>(script);

  assert.equal(result.distinct, true);
  assert.equal(result.stillLocked, "col-resize");
  assert.equal(result.priority, "important");
  assert.equal(result.restored, "default");
});
