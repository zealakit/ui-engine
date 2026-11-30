import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer } from "../dist/internal/layer/index.js";
import { stateKey } from "../dist/internal/global-state.js";
import { createRegion, getOwningRegion } from "../dist/internal/regions.js";
import { resetGlobalState } from "./support/reset.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

beforeEach(() => {
  resetGlobalState();
  delete store[stateKey("regions")];
  document.body.replaceChildren();
});

/** A host with an open shadow root containing one focusable button. */
function makeShadowHost(): { host: HTMLElement; root: ShadowRoot; inner: HTMLButtonElement } {
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const inner = document.createElement("button");
  inner.type = "button";
  inner.textContent = "inner";
  root.append(inner);
  return { host, root, inner };
}

function region(element: HTMLElement): ReturnType<typeof createRegion> {
  const handle = createRegion({ element });
  if (element.getAttribute("tabindex") === null) {
    element.tabIndex = -1;
  }
  return handle;
}

function pressF6(shiftKey = false): KeyboardEvent {
  const event = new window.KeyboardEvent("keydown", {
    key: "F6",
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

function focusIn(element: HTMLElement): void {
  element.focus();
  element.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));
}

test("[E22] a region owns a target inside its shadow root", () => {
  const { host, inner } = makeShadowHost();
  const handle = region(host);

  // `Element.contains` is false across a shadow boundary; ownership must follow
  // the composed tree.
  assert.equal(host.contains(inner), false);
  assert.equal(getOwningRegion(inner), handle.id);
});

test("[E22] the innermost region wins through a shadow host", () => {
  const wrapper = document.createElement("div");
  document.body.append(wrapper);
  const outer = region(wrapper);

  const { host, inner } = makeShadowHost();
  wrapper.append(host);
  const inner24 = region(host);

  assert.notEqual(outer.id, inner24.id);
  assert.equal(getOwningRegion(inner), inner24.id);
  assert.equal(getOwningRegion(host), inner24.id);
  assert.equal(getOwningRegion(wrapper), outer.id);
});

test("[E22] F6 visits a shadow-hosted region at its host's document position", () => {
  const first = document.createElement("section");
  first.tabIndex = 0;
  document.body.append(first);
  region(first);

  const { host } = makeShadowHost();
  region(host);

  const last = document.createElement("section");
  last.tabIndex = 0;
  document.body.append(last);
  region(last);

  // A shadow root's children compare as disconnected from light-DOM nodes, so
  // ordering has to come from the hosts that share a tree.
  first.focus();
  pressF6();
  assert.ok(document.activeElement === host, "F6 lands on the shadow host region");
  pressF6();
  assert.ok(document.activeElement === last, "then on the region after the host");
});

test("[E22] focus memory records the element inside the shadow root, not the host", () => {
  const first = document.createElement("section");
  first.tabIndex = 0;
  document.body.append(first);
  region(first);

  const { host, root, inner } = makeShadowHost();
  region(host);

  // Focus the inner button and let the engine remember it.
  focusIn(inner);
  assert.ok(root.activeElement === inner);
  assert.equal(getOwningRegion(inner) !== null, true);

  // F6 away and back: the inner element must be restored, not the host.
  pressF6();
  assert.ok(document.activeElement === first);
  pressF6();
  assert.ok(root.activeElement === inner, "the shadow element gets focus back");
});

test("[E22] a modal limits F6 to a shadow-hosted region inside it", () => {
  const page = document.createElement("section");
  page.tabIndex = 0;
  document.body.append(page);
  region(page);

  const { host, inner } = makeShadowHost();
  const modalRoot = document.createElement("div");
  document.body.append(modalRoot);
  modalRoot.append(host);
  region(host);

  const layer = createLayer({
    element: modalRoot,
    modal: true,
    dismiss: { outsidePress: false },
    onDismiss: () => {},
  });

  try {
    assert.equal(getOwningRegion(inner) !== null, true);
    pressF6();
    assert.ok(document.activeElement === host, "F6 stays inside the modal");
  } finally {
    layer.release();
  }
});
