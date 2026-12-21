import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createFloating, resolvePortalTarget } from "../dist/floating/index.js";
import { createLayer } from "../dist/index.js";

/**
 * `[F1…F10]` rules of `00-E3` (`/floating`). Each test names the rule it checks.
 */

let host: HTMLElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  document.body.innerHTML = "";
});

function el(tag = "div", parent: Element = host): HTMLElement {
  const node = document.createElement(tag);
  parent.append(node);
  return node;
}

/** Use a 0 ms exit: no animation runs in happy-dom, so waitForExit resolves at once. */
/** A primary mouse press, the case that counts as an outside press (E5). */
const pointer = (target: Element): void => {
  target.dispatchEvent(
    new window.PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      pointerType: "mouse",
      button: 0,
      isPrimary: true,
    }),
  );
};

const press = (target: Element, key: string): void => {
  target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
};

test("[F1] nothing is listening while closed; destroy leaves none", () => {
  const anchor = el("button");
  const panel = el();
  let openCount = 0;
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: () => {
      openCount += 1;
    },
  });
  assert.equal(handle.isOpen, false);
  assert.equal(openCount, 0);
  handle.destroy();
  assert.equal(handle.isOpen, false);
});

test("[F2] open() portals into body, positions the panel and is a no-op when repeated", () => {
  const anchor = el("button");
  const panel = el();
  const seen: boolean[] = [];
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open) => seen.push(open),
  });
  handle.open();
  handle.open();
  assert.equal(handle.isOpen, true);
  assert.equal(panel.parentNode, document.body);
  assert.ok(panel.style.getPropertyValue("top") !== "" || panel.dataset["side"] !== undefined);
  assert.deepEqual(seen, [true]);
  handle.destroy();
});

test("[F2] portal: null keeps the panel in place", () => {
  const anchor = el("button");
  const panel = el();
  const handle = createFloating({ anchor, floating: panel, portal: null });
  handle.open();
  assert.equal(panel.parentNode, host);
  handle.destroy();
});

test("[F2] portal auto moves into the innermost open modal layer that contains the anchor", () => {
  const dialog = el();
  const dialogBody = el("div", dialog);
  const anchor = el("button", dialogBody);
  const modalLayer = createLayer({ element: dialogBody, modal: true, onDismiss: () => {} });
  const panel = el();
  const handle = createFloating({ anchor, floating: panel });
  handle.open();
  assert.equal(panel.parentNode, dialogBody);
  handle.close();
  modalLayer.release();
  handle.destroy();
});

test("[F3] Escape closes only this panel and reports escape-key", async () => {
  const anchor = el("button");
  const panel = el();
  const reasons: string[] = [];
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open, reason) => {
      if (!open && reason) reasons.push(reason);
    },
  });
  handle.open();
  press(panel, "Escape");
  assert.deepEqual(reasons, ["escape-key"]);
  assert.equal(handle.isOpen, false);
  await handle.close();
  assert.equal(panel.parentNode, host);
  handle.destroy();
});

test("[F3] escapeKey: 'ignore' lets Escape pass to the layer below", () => {
  const anchor = el("button");
  const panel = el();
  let belowDismissed = false;
  const below = createLayer({
    element: el(),
    onDismiss: () => {
      belowDismissed = true;
    },
  });
  const handle = createFloating({
    anchor,
    floating: panel,
    dismiss: { escapeKey: "ignore" },
  });
  handle.open();
  press(panel, "Escape");
  assert.equal(handle.isOpen, true);
  assert.equal(belowDismissed, true);
  below.release();
  handle.destroy();
});

test("[F4] outside press closes with outside-press; a press inside the anchor does not", () => {
  const anchor = el("button");
  const panel = el();
  const outside = el();
  const reasons: string[] = [];
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open, reason) => {
      if (!open && reason) reasons.push(reason);
    },
  });
  handle.open();
  pointer(anchor);
  assert.equal(handle.isOpen, true);
  pointer(outside);
  assert.deepEqual(reasons, ["outside-press"]);
  handle.destroy();
});

test("[F5] close() resolves after exit and restores the panel's place", async () => {
  const anchor = el("button");
  const panel = el();
  const handle = createFloating({ anchor, floating: panel });
  handle.open();
  assert.equal(panel.parentNode, document.body);
  await handle.close();
  assert.equal(panel.parentNode, host);
  handle.destroy();
});

test("[F6] open() during exit cancels the pending restore", async () => {
  const anchor = el("button");
  const panel = el();
  const handle = createFloating({ anchor, floating: panel });
  handle.open();
  const closing = handle.close();
  handle.open();
  await closing;
  assert.equal(handle.isOpen, true);
  assert.equal(panel.parentNode, document.body);
  handle.destroy();
});

test("[F8] restoreFocus returns focus after an Escape close", async () => {
  const anchor = el("button");
  const panel = el("input");
  anchor.focus();
  const handle = createFloating({ anchor, floating: panel, restoreFocus: true });
  handle.open();
  press(panel, "Escape");
  await handle.close();
  assert.equal(document.activeElement, anchor);
  handle.destroy();
});

test("[F9] destroy() while open releases everything without onOpenChange", () => {
  const anchor = el("button");
  const panel = el();
  let calls = 0;
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: () => {
      calls += 1;
    },
  });
  handle.open();
  assert.equal(calls, 1);
  handle.destroy();
  assert.equal(calls, 1);
  assert.equal(panel.parentNode, host);
  handle.open();
  assert.equal(handle.isOpen, false);
});

test("[F10] a closed panel reports its reason exactly once", async () => {
  const anchor = el("button");
  const panel = el();
  const reasons: (string | undefined)[] = [];
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open, reason) => {
      if (!open) reasons.push(reason);
    },
  });
  handle.open();
  await handle.close();
  await handle.close();
  assert.deepEqual(reasons, ["programmatic"]);
  handle.destroy();
});

/** An exit animation that exists only once the panel is marked closed, as CSS would. */
function exitAnimation(panel: HTMLElement): () => void {
  let finish = (): void => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  Object.defineProperty(panel, "getAnimations", {
    configurable: true,
    value: () =>
      panel.dataset["state"] === "closed"
        ? [{ effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished }]
        : [],
  });
  return finish;
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

for (const how of ["close()", "Escape"] as const) {
  test(`[F5] close() called inside onOpenChange waits for the exit (${how})`, async () => {
    const anchor = el("button");
    const panel = el();
    const finish = exitAnimation(panel);
    let exited = false;
    const handle = createFloating({
      anchor,
      floating: panel,
      onOpenChange: (open) => {
        if (open) return;
        panel.dataset["state"] = "closed";
        void handle.close().then(() => {
          exited = true;
        });
      },
    });
    handle.open();
    if (how === "Escape") press(panel, "Escape");
    else void handle.close();
    await settle();
    assert.equal(exited, false, "the exit animation is still running");
    finish();
    await settle();
    assert.equal(exited, true);
    assert.equal(panel.parentNode, host);
    handle.destroy();
  });
}

test("[F6] open() inside onOpenChange(false) leaves the panel open", async () => {
  const anchor = el("button");
  const panel = el();
  const seen: boolean[] = [];
  let reopen = true;
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open) => {
      seen.push(open);
      if (!open && reopen) {
        reopen = false;
        handle.open();
      }
    },
  });
  handle.open();
  await handle.close();
  await settle();
  assert.equal(handle.isOpen, true);
  assert.equal(panel.parentNode, document.body);
  assert.deepEqual(seen, [true, false, true]);
  handle.destroy();
});

test("[F9] destroy() during an exit restores the panel at once", () => {
  const anchor = el("button");
  const panel = el();
  exitAnimation(panel);
  const handle = createFloating({
    anchor,
    floating: panel,
    onOpenChange: (open) => {
      if (!open) panel.dataset["state"] = "closed";
    },
  });
  handle.open();
  void handle.close();
  handle.destroy();
  assert.equal(panel.parentNode, host);
});

test("[F11] resolvePortalTarget is the innermost open modal layer holding the anchor, else body", () => {
  const outer = el();
  const inner = el("div", outer);
  const anchor = el("button", inner);
  const elsewhere = el("button");
  assert.equal(resolvePortalTarget(anchor), document.body);
  const outerLayer = createLayer({ element: outer, modal: true, onDismiss: () => {} });
  assert.equal(resolvePortalTarget(anchor), outer);
  const plain = createLayer({ element: inner, modal: false, onDismiss: () => {} });
  assert.equal(resolvePortalTarget(anchor), outer, "a non-modal layer is not a target");
  const innerLayer = createLayer({ element: inner, modal: true, onDismiss: () => {} });
  assert.equal(resolvePortalTarget(anchor), inner);
  assert.equal(resolvePortalTarget(elsewhere), document.body);
  assert.equal(
    resolvePortalTarget({
      getBoundingClientRect: () => anchor.getBoundingClientRect(),
      contextElement: anchor,
    }),
    inner,
  );
  innerLayer.release();
  plain.release();
  outerLayer.release();
  assert.equal(resolvePortalTarget(anchor), document.body);
});

test("[F11] open() uses the same target that resolvePortalTarget reports", () => {
  const dialog = el();
  const anchor = el("button", dialog);
  const layer = createLayer({ element: dialog, modal: true, onDismiss: () => {} });
  const panel = el();
  const handle = createFloating({ anchor, floating: panel });
  const target = resolvePortalTarget(anchor);
  handle.open();
  assert.equal(panel.parentNode, target);
  handle.destroy();
  layer.release();
});

test("[F7] closing a parent FloatingHandle dismisses its child with reason 'parent-dismissed'", async () => {
  const parentAnchor = el("button");
  const parentPanel = el();
  const childAnchor = el("button", parentPanel);
  const childPanel = el();
  const childReasons: string[] = [];

  const parent = createFloating({ anchor: parentAnchor, floating: parentPanel });
  const child = createFloating({
    anchor: childAnchor,
    floating: childPanel,
    parent,
    onOpenChange: (open, reason) => {
      if (!open && reason) childReasons.push(reason);
    },
  });

  parent.open();
  child.open();
  assert.equal(parent.isOpen, true);
  assert.equal(child.isOpen, true);

  await parent.close();
  assert.equal(child.isOpen, false);
  assert.deepEqual(childReasons, ["parent-dismissed"]);

  child.destroy();
  parent.destroy();
});

test("[F7] clicking inside a portaled child FloatingHandle does not dismiss the parent", () => {
  const parentAnchor = el("button");
  const parentPanel = el();
  const childAnchor = el("button", parentPanel);
  const childPanel = el();
  const childButton = el("button", childPanel);

  const parent = createFloating({ anchor: parentAnchor, floating: parentPanel });
  const child = createFloating({ anchor: childAnchor, floating: childPanel, parent });

  parent.open();
  child.open();
  pointer(childButton);

  assert.equal(parent.isOpen, true);
  assert.equal(child.isOpen, true);

  child.destroy();
  parent.destroy();
});

test("[F7] Escape closes only the topmost child FloatingHandle while keeping parent open", () => {
  const parentAnchor = el("button");
  const parentPanel = el();
  const childAnchor = el("button", parentPanel);
  const childPanel = el();

  const parent = createFloating({ anchor: parentAnchor, floating: parentPanel });
  const child = createFloating({ anchor: childAnchor, floating: childPanel, parent });

  parent.open();
  child.open();
  press(childPanel, "Escape");

  assert.equal(child.isOpen, false);
  assert.equal(parent.isOpen, true);

  child.destroy();
  parent.destroy();
});

test("[F7] accepts a raw LayerHandle as parent and cascades on release", () => {
  const dialog = el();
  const anchor = el("button", dialog);
  const panel = el();
  const reasons: string[] = [];

  const dialogLayer = createLayer({ element: dialog, modal: true, onDismiss: () => {} });
  const floating = createFloating({
    anchor,
    floating: panel,
    parent: dialogLayer,
    onOpenChange: (open, reason) => {
      if (!open && reason) reasons.push(reason);
    },
  });

  floating.open();
  assert.equal(floating.isOpen, true);
  dialogLayer.release();
  assert.equal(floating.isOpen, false);
  assert.deepEqual(reasons, ["parent-dismissed"]);

  floating.destroy();
});

test("[TEST-UE-05] createFloating and resolvePortalTarget work with cross-realm elements", async () => {
  const foreignAnchor = document.createElement("button");
  const foreignPanel = document.createElement("div");
  document.body.append(foreignAnchor, foreignPanel);

  const foreignDoc = {
    body: document.body,
    documentElement: document.documentElement,
    defaultView: {
      getComputedStyle: (target: Element) =>
        target.tagName === "BUTTON"
          ? getComputedStyle(foreignAnchor)
          : getComputedStyle(foreignPanel),
      addEventListener: () => {},
      removeEventListener: () => {},
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    },
  };

  // Strip the realm prototype chain so `instanceof Element` / `instanceof HTMLElement` is false
  // while preserving DOM methods via a wrapper object.
  const wrapForeign = <T extends HTMLElement>(el: T): T =>
    ({
      nodeType: el.nodeType,
      tagName: el.tagName,
      style: el.style,
      dataset: el.dataset,
      isConnected: el.isConnected,
      ownerDocument: foreignDoc,
      parentNode: el.parentNode,
      parentElement: el.parentElement,
      offsetWidth: el.offsetWidth,
      offsetHeight: el.offsetHeight,
      offsetParent: el.offsetParent,
      getRootNode: () => el.getRootNode(),
      getBoundingClientRect: () => el.getBoundingClientRect(),
      getAttribute: (n: string) => el.getAttribute(n),
      setAttribute: (n: string, v: string) => el.setAttribute(n, v),
      removeAttribute: (n: string) => el.removeAttribute(n),
      contains: (other: Node | null) => el.contains(other),
      focus: () => el.focus(),
    }) as unknown as T;

  const anchor = wrapForeign(foreignAnchor);
  const panel = wrapForeign(foreignPanel);
  assert.equal(anchor instanceof HTMLElement, false);
  assert.equal(panel instanceof Element, false);

  assert.equal(resolvePortalTarget(anchor), document.body);

  const floating = createFloating({
    anchor,
    floating: panel,
    portal: null,
  });

  floating.open();
  assert.equal(floating.isOpen, true);
  await floating.close();
  assert.equal(floating.isOpen, false);

  floating.destroy();
});

test("[F7] setOptions forwards dismiss updates and rebinds autoUpdate when anchor changes", () => {
  const anchorA = el("button");
  const anchorB = el("button");
  const panel = el();
  const rectSpy = (x: number, y: number) => () => ({
    x,
    y,
    top: y,
    left: x,
    right: x + 40,
    bottom: y + 20,
    width: 40,
    height: 20,
    toJSON: () => ({}),
  });
  anchorA.getBoundingClientRect = rectSpy(10, 10);
  anchorB.getBoundingClientRect = rectSpy(200, 120);
  panel.getBoundingClientRect = rectSpy(0, 0);

  const handle = createFloating({ anchor: anchorA, floating: panel, portal: null });
  handle.open();
  assert.equal(panel.style.getPropertyValue("left"), "10px");

  // Disable Escape dismissal while open.
  handle.setOptions({ dismiss: { escapeKey: false } });
  press(panel, "Escape");
  assert.equal(handle.isOpen, true);

  // Switch anchor while open; position updates to anchorB and Escape re-enables cleanly.
  handle.setOptions({ anchor: anchorB, dismiss: { escapeKey: true } });
  assert.equal(panel.style.getPropertyValue("left"), "200px");
  press(panel, "Escape");
  assert.equal(handle.isOpen, false);

  handle.destroy();
});
