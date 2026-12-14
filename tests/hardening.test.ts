import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { announce, clearAnnouncements } from "../dist/announcer/index.js";
import { isSafeUrlScheme, readDataTransfer } from "../dist/clipboard/index.js";
import { createAutoScroll, createDragSession } from "../dist/drag/index.js";
import { createFloating } from "../dist/floating/index.js";
import { createRovingFocus } from "../dist/keyboard/index.js";
import { autoUpdate } from "../dist/position/index.js";
import { createPresence, waitForExit } from "../dist/presence/index.js";
import { createModalBackground } from "../dist/internal/modal-background.js";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

test("[Plan10-P0.1] announcer and autoUpdate rAF cancellation never invokes clearTimeout", () => {
  const origClearTimeout = globalThis.clearTimeout;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;

  const clearedIds: unknown[] = [];
  const cancelledRafIds: number[] = [];
  let nextRaf = 100;

  globalThis.requestAnimationFrame = () => {
    nextRaf += 1;
    return nextRaf;
  };
  globalThis.cancelAnimationFrame = (id: number) => {
    cancelledRafIds.push(id);
  };
  globalThis.clearTimeout = ((id: unknown) => {
    clearedIds.push(id);
    return origClearTimeout(id as ReturnType<typeof setTimeout>);
  }) as typeof clearTimeout;

  try {
    announce("hello", { politeness: "polite" });
    clearAnnouncements("polite");
    assert.equal(cancelledRafIds.length, 1);
    assert.equal(clearedIds.length, 0);

    const ref = document.createElement("button");
    const floating = document.createElement("div");
    document.body.append(ref, floating);

    const stop = autoUpdate(ref, floating, () => {}, {
      ancestorScroll: false,
      ancestorResize: false,
      elementResize: false,
      layoutShift: false,
      animationFrame: true,
    });
    stop();
    assert.equal(cancelledRafIds.length, 2);
    assert.equal(clearedIds.length, 0);

    ref.remove();
    floating.remove();
  } finally {
    globalThis.clearTimeout = origClearTimeout;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
  }
});

test("[Plan10-P0.3] isSafeUrlScheme blocks backslash protocol-relative bypasses", () => {
  for (const payload of [
    "/\\evil.com",
    "\\/evil.com",
    "\\\\evil.com",
    "  /\\evil.com",
    "\tjava\nscript:alert(1)",
  ]) {
    assert.equal(
      isSafeUrlScheme(payload, { allowRelative: true }),
      false,
      `expected reject: ${payload}`,
    );
    assert.equal(
      isSafeUrlScheme(payload, { allowRelative: false }),
      false,
      `expected reject: ${payload}`,
    );
  }
  assert.equal(isSafeUrlScheme("/docs/page", { allowRelative: true }), true);
});

test("[Plan10-P0.3/P1.8] readDataTransfer truncates uri-list/customTypes, uses null-proto custom, dedupes Files by metadata", () => {
  const f1 = new File(["abc"], "doc.txt", { type: "text/plain", lastModified: 1234 });
  const f2 = new File(["abc"], "doc.txt", { type: "text/plain", lastModified: 1234 });
  const dt = {
    files: [f1],
    items: [{ kind: "file", getAsFile: () => f2 }],
    getData(type: string) {
      if (type === "text/uri-list") return "https://example.com/1234567890";
      if (type === "application/x-test") return "abcdefghij123456";
      return "";
    },
  } as unknown as DataTransfer;

  const payload = readDataTransfer(dt, {
    maxTextLength: 10,
    customTypes: ["application/x-test"],
  });

  assert.equal(payload.files.length, 1);
  assert.equal(payload.truncated, true);
  assert.equal(payload.uriList[0], "https://ex");
  assert.equal(payload.custom["application/x-test"], "abcdefghij");
  assert.equal(Object.getPrototypeOf(payload.custom), null);
});

test("[Plan10-P1.1] SSR execution of layer/region/gesture/lock/modality leaves zero globalThis state", () => {
  const ssrScript = `
    import assert from "node:assert/strict";
    import * as ui from ${JSON.stringify(join(rootDir, "dist/index.js"))};
    import * as drag from ${JSON.stringify(join(rootDir, "dist/drag/index.js"))};
    assert.equal(typeof document, "undefined");
    const before = Object.getOwnPropertySymbols(globalThis).length;
    for (let i = 0; i < 100; i += 1) {
      const layer = ui.createLayer({ element: null, modal: false });
      layer.update({});
      layer.release();
      const unsubLayer = ui.subscribeLayers(() => {});
      unsubLayer();
      const region = ui.createRegion({ element: null });
      region.update();
      region.release();
      const gesture = drag.claimGesture({ element: null, kind: "drag" });
      const lock = drag.acquireInteractionLock();
      lock.update({ cursor: "grabbing" });
      lock.release();
      const unsubMod = ui.subscribeModality(() => {});
      unsubMod();
      ui.createId("ssr");
      if (gesture) gesture.release();
    }
    const after = Object.getOwnPropertySymbols(globalThis).length;
    assert.equal(after, before);
  `;
  execFileSync(process.execPath, ["--input-type=module", "-e", ssrScript], {
    cwd: rootDir,
    stdio: "pipe",
  });
});

test("[Plan10-P1.2] createFloating.open() runs computePosition once on open", () => {
  const anchor = document.createElement("button");
  const panel = document.createElement("div");
  document.body.append(anchor, panel);

  let rectCalls = 0;
  const origAnchorRect = anchor.getBoundingClientRect.bind(anchor);
  anchor.getBoundingClientRect = () => {
    rectCalls += 1;
    return origAnchorRect();
  };

  const floating = createFloating({ anchor, floating: panel, portal: null });
  floating.open();
  assert.equal(rectCalls, 1);

  floating.destroy();
  anchor.remove();
  panel.remove();
});

test("[Plan10-P1.4] createDragSession pauses idle rAF and caches scrollParent", () => {
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;
  const origSetTimeout = globalThis.setTimeout;
  const origGetComputedStyle = window.getComputedStyle.bind(window);

  let rafCount = 0;
  let lastCb: (() => void) | null = null;
  globalThis.requestAnimationFrame = (cb) => {
    rafCount += 1;
    lastCb = () => cb(16);
    return rafCount;
  };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.setTimeout = ((cb: () => void) => {
    rafCount += 1;
    lastCb = cb;
    return rafCount as unknown as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;

  let styleCalls = 0;
  window.getComputedStyle = (el, pseudo) => {
    styleCalls += 1;
    return origGetComputedStyle(el, pseudo);
  };

  const outer = document.createElement("div");
  const el = document.createElement("div");
  el.setPointerCapture = () => {};
  el.releasePointerCapture = () => {};
  outer.append(el);
  document.body.append(outer);

  try {
    const session = createDragSession(el, {
      threshold: 0,
      autoScroll: {},
    });

    el.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        isPrimary: true,
        button: 0,
        pointerId: 1,
        pointerType: "mouse",
        clientX: 10,
        clientY: 10,
      }),
    );
    document.dispatchEvent(
      new window.PointerEvent("pointermove", {
        bubbles: true,
        isPrimary: true,
        pointerId: 1,
        pointerType: "mouse",
        clientX: 12,
        clientY: 12,
      }),
    );

    assert.equal(session.active, true);
    assert.equal(rafCount, 1);
    // Run frameTick once when pendingMove=true and autoScroll delta=0
    (lastCb as (() => void) | null)?.();
    // Should pause rAF when idle (no new rAF scheduled)
    assert.equal(rafCount, 1);
    const styleCallsAfterFirstTick = styleCalls;
    // Wake on pointermove and run second tick: scrollParent must stay cached (0 new getComputedStyle calls)
    document.dispatchEvent(
      new window.PointerEvent("pointermove", {
        bubbles: true,
        isPrimary: true,
        pointerId: 1,
        pointerType: "mouse",
        clientX: 14,
        clientY: 14,
      }),
    );
    assert.equal(rafCount, 2);
    (lastCb as (() => void) | null)?.();
    assert.equal(rafCount, 2);
    assert.equal(styleCalls, styleCallsAfterFirstTick);

    session.destroy();
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
    globalThis.setTimeout = origSetTimeout;
    window.getComputedStyle = origGetComputedStyle;
    outer.remove();
  }
});

test("[Plan10-P1.5] 1000-item roving-focus calls options.items() at most twice per keydown", () => {
  const container = document.createElement("div");
  const items: HTMLElement[] = [];
  for (let i = 0; i < 1000; i += 1) {
    const btn = document.createElement("button");
    btn.textContent = `Item ${i}`;
    container.append(btn);
    items.push(btn);
  }
  document.body.append(container);

  let itemCalls = 0;
  const roving = createRovingFocus({
    container,
    items: () => {
      itemCalls += 1;
      return items;
    },
  });

  itemCalls = 0;
  container.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  assert.ok(itemCalls <= 3, `expected <= 3 items() calls, got ${itemCalls}`);

  roving.destroy();
  container.remove();
});

test("[Goldfish] roving-focus index mode updates item tabindex and restores container tabindex, plus 1000-item init", () => {
  const container = document.createElement("div");
  const rendered = new Map<number, HTMLElement>();
  const b0 = document.createElement("button");
  const b1 = document.createElement("button");
  b0.tabIndex = -1;
  b1.tabIndex = -1;
  container.append(b0, b1);
  rendered.set(0, b0);
  rendered.set(1, b1);
  document.body.append(container);

  const roving = createRovingFocus({
    container,
    count: () => 3,
    getItemAt: (idx) => rendered.get(idx) ?? null,
  });

  assert.equal(b0.tabIndex, 0);
  assert.equal(b1.tabIndex, -1);
  assert.equal(container.getAttribute("tabindex"), null);

  // Move to unrendered index 2 -> container receives tabindex="0"
  roving.setActive(2, { focus: false });
  assert.equal(b0.tabIndex, -1);
  assert.equal(container.getAttribute("tabindex"), "0");

  // Move back to rendered index 1 -> container tabindex is restored (removed) and b1 gets 0
  roving.setActive(1, { focus: false });
  assert.equal(b1.tabIndex, 0);
  assert.equal(container.getAttribute("tabindex"), null);

  roving.destroy();
  container.remove();

  // 1000-item init should call items() only once
  const c2 = document.createElement("div");
  const list2: HTMLElement[] = [];
  for (let i = 0; i < 1000; i += 1) {
    const el = document.createElement("button");
    c2.append(el);
    list2.push(el);
  }
  document.body.append(c2);
  let initCalls = 0;
  const r2 = createRovingFocus({
    container: c2,
    items: () => {
      initCalls += 1;
      return list2;
    },
  });
  assert.equal(initCalls, 1);
  r2.destroy();
  c2.remove();
});

test("[Goldfish] createAutoScroll returns zero delta at scroll bounds", () => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 200 }) as DOMRect;
  let sx = 0;
  let sy = 0;
  Object.defineProperty(el, "scrollLeft", {
    get: () => sx,
    set: (v: number) => {
      sx = Math.max(0, Math.min(0, v));
    },
  });
  Object.defineProperty(el, "scrollTop", {
    get: () => sy,
    set: (v: number) => {
      sy = Math.max(0, Math.min(0, v));
    },
  });
  const scroller = createAutoScroll({ container: el });
  // Pointer near left/top edge tries to scroll negative, but scrollLeft/Top stay clamped at 0 -> delta must be 0
  const delta = scroller.update({ x: 5, y: 5 });
  assert.deepEqual(delta, { x: 0, y: 0 });
});

test("[Plan10-P1.6/P1.8] createPresence never rejects on failing run() and modal-background works in Shadow DOM", async () => {
  const el = document.createElement("div");
  await waitForExit(el, {
    timeout: 20,
    run: () => Promise.reject(new Error("boom")),
  });

  let completed = 0;
  const presence = createPresence(el, {
    timeout: 50,
    run: () => Promise.reject(new Error("boom")),
    onExitComplete: () => {
      completed += 1;
    },
  });
  presence.exit();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(completed, 1);
  presence.destroy();

  const host = document.createElement("div");
  const sibling = document.createElement("div");
  document.body.append(host, sibling);
  const shadow = host.attachShadow({ mode: "open" });
  const modal = document.createElement("div");
  shadow.append(modal);

  const release = createModalBackground([modal]);
  assert.equal(sibling.hasAttribute("inert"), true);
  assert.equal(host.hasAttribute("inert"), false);
  release();
  assert.equal(sibling.hasAttribute("inert"), false);
  host.remove();
  sibling.remove();
});
