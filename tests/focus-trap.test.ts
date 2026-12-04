import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import {
  createFocusScope,
  createLayer,
  getFocusableElements,
  subscribeModality,
} from "../dist/index.js";
import { resetGlobalState } from "./support/reset.ts";
import { pressKey, watchDocumentListeners } from "./support/dom.ts";

beforeEach(() => {
  resetGlobalState();
});

type Panel = {
  container: HTMLElement;
  buttons: HTMLButtonElement[];
};

function makePanel(count = 3): Panel {
  const container = document.createElement("div");
  container.tabIndex = -1;
  const buttons: HTMLButtonElement[] = [];

  for (let index = 0; index < count; index += 1) {
    const button = document.createElement("button");
    button.textContent = `b${index}`;
    container.append(button);
    buttons.push(button);
  }

  document.body.append(container);
  return { container, buttons };
}

function makeOutside(): HTMLInputElement {
  const input = document.createElement("input");
  document.body.append(input);
  return input;
}

test("[§5.4] Tab on the last wraps to first, Shift+Tab on the first wraps to last", () => {
  const panel = makePanel();
  const [first, , last] = panel.buttons;
  const scope = createFocusScope({ container: panel.container, trap: true });
  scope.activate();

  assert.equal(document.activeElement, first);

  last?.focus();
  const forward = pressKey(last as Element, { key: "Tab" });
  assert.equal(forward.defaultPrevented, true);
  assert.equal(document.activeElement, first);

  first?.focus();
  const backward = pressKey(first as Element, { key: "Tab", shiftKey: true });
  assert.equal(backward.defaultPrevented, true);
  assert.equal(document.activeElement, last);

  scope.deactivate();
});

test("[§5.4] Tab from the middle is left to the browser", () => {
  const panel = makePanel();
  const middle = panel.buttons[1];
  const scope = createFocusScope({ container: panel.container, trap: true });
  scope.activate();

  middle?.focus();
  const event = pressKey(middle as Element, { key: "Tab" });

  assert.equal(event.defaultPrevented, false);
  assert.equal(document.activeElement, middle);

  scope.deactivate();
});

test("[§5.4] with no tabbable element focus stays on the container", () => {
  const container = document.createElement("div");
  container.tabIndex = -1;
  document.body.append(container);

  const scope = createFocusScope({ container, trap: true, initialFocus: "container" });
  scope.activate();
  assert.equal(document.activeElement, container);

  const event = pressKey(container, { key: "Tab" });

  assert.equal(event.defaultPrevented, true);
  assert.equal(document.activeElement, container);

  scope.deactivate();
});

test("[§5.4] Tab while focus is outside the container moves to the first element", () => {
  const outside = makeOutside();
  outside.focus();

  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container, trap: true, initialFocus: "none" });
  scope.activate();
  assert.equal(document.activeElement, outside);

  const event = pressKey(outside, { key: "Tab" });

  assert.equal(event.defaultPrevented, true);
  assert.equal(document.activeElement, panel.buttons[0]);

  scope.deactivate();
});

test("[§5.1] only the inner scope traps; the outer traps again after it closes", () => {
  const outer = makePanel();
  const inner = makePanel();

  const outerScope = createFocusScope({ container: outer.container, trap: true });
  outerScope.activate();

  const innerScope = createFocusScope({ container: inner.container, trap: true });
  innerScope.activate();

  const innerLast = inner.buttons.at(-1);
  innerLast?.focus();
  const innerTab = pressKey(innerLast as Element, { key: "Tab" });
  assert.equal(innerTab.defaultPrevented, true);
  assert.equal(document.activeElement, inner.buttons[0]);

  // Programmatic focus into the outer dialog is pulled back into the inner one.
  outer.buttons[0]?.focus();
  assert.ok(inner.container.contains(document.activeElement));

  innerScope.deactivate();

  const outerLast = outer.buttons.at(-1);
  outerLast?.focus();
  const outerTab = pressKey(outerLast as Element, { key: "Tab" });
  assert.equal(outerTab.defaultPrevented, true);
  assert.equal(document.activeElement, outer.buttons[0]);

  outerScope.deactivate();
});

test("[§5.4] the trap guard returns programmatic focus to the last focused element", () => {
  const panel = makePanel();
  const outside = makeOutside();
  const scope = createFocusScope({ container: panel.container, trap: true });
  scope.activate();

  const middle = panel.buttons[1];
  middle?.focus();
  outside.focus();

  assert.equal(document.activeElement, middle);

  scope.deactivate();
});

test("[D9] hidden candidates are skipped and visibility checks stop at the ends", () => {
  const container = document.createElement("div");
  container.tabIndex = -1;
  document.body.append(container);

  const buttons: HTMLButtonElement[] = [];
  for (let index = 0; index < 5; index += 1) {
    const button = document.createElement("button");
    button.textContent = `b${index}`;
    container.append(button);
    buttons.push(button);
  }

  const hidden = document.createElement("button");
  hidden.textContent = "hidden";
  hidden.setAttribute("hidden", "");
  container.append(hidden);

  const calls: string[] = [];
  for (const element of [...buttons, hidden]) {
    Object.defineProperty(element, "checkVisibility", {
      configurable: true,
      value: () => {
        calls.push(element.textContent ?? "?");
        return element.getAttribute("hidden") === null;
      },
    });
  }

  const scope = createFocusScope({ container, trap: true });
  scope.activate();

  calls.length = 0;

  // Tab from the middle: no wrap, and only the two ends were checked (D9).
  const middle = buttons[2];
  middle?.focus();
  const middleEvent = pressKey(middle as Element, { key: "Tab" });

  assert.equal(middleEvent.defaultPrevented, false);
  assert.deepEqual(calls, ["b0", "b4"]);

  // Tab from the last visible element wraps to the first, skipping `hidden`.
  calls.length = 0;
  const last = buttons.at(-1);
  last?.focus();
  const event = pressKey(last as Element, { key: "Tab" });

  assert.equal(event.defaultPrevented, true);
  assert.equal(document.activeElement, buttons[0]);
  for (const skipped of [buttons[1], buttons[2], buttons[3]]) {
    assert.equal(calls.includes(skipped?.textContent ?? "?"), false);
  }
  assert.ok(calls.includes("b0"));
  assert.ok(calls.includes("b4"));

  scope.deactivate();
});

test("[§5] focus-outside fires only when focus leaves both the scope and the layer", () => {
  const layerElement = document.createElement("div");
  document.body.append(layerElement);

  const reasons: string[] = [];
  const layer = createLayer({
    element: layerElement,
    dismiss: { focusOutside: true },
    onDismiss: (reason) => {
      reasons.push(reason);
    },
  });
  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container, layer });
  scope.activate();

  const outside = makeOutside();
  outside.focus();
  assert.deepEqual(reasons, ["focus-outside"]);

  resetGlobalState();

  // A child layer's element counts as inside the parent layer.
  const parentElement = document.createElement("div");
  document.body.append(parentElement);
  const parentLayer = createLayer({
    element: parentElement,
    dismiss: { focusOutside: true },
    onDismiss: () => {
      reasons.push("parent");
    },
  });
  const childElement = document.createElement("div");
  document.body.append(childElement);
  createLayer({ element: childElement, parent: parentLayer, onDismiss: () => {} });

  const childButton = document.createElement("button");
  childElement.append(childButton);
  const childPanel = makePanel();
  const childScope = createFocusScope({ container: childPanel.container, layer: parentLayer });
  childScope.activate();
  childButton.focus();
  assert.deepEqual(reasons, ["focus-outside"]);

  resetGlobalState();

  // An element listed in `inside` counts as inside the layer.
  const insideElement = document.createElement("div");
  document.body.append(insideElement);
  const trigger = document.createElement("button");
  document.body.append(trigger);
  const insideLayer = createLayer({
    element: insideElement,
    inside: [trigger],
    dismiss: { focusOutside: true },
    onDismiss: () => {
      reasons.push("inside");
    },
  });
  const insidePanel = makePanel();
  const insideScope = createFocusScope({ container: insidePanel.container, layer: insideLayer });
  insideScope.activate();
  trigger.focus();
  assert.deepEqual(reasons, ["focus-outside"]);
});

test("[§5] focusOutside defaults to false, so focus leaving the scope is not a dismissal", () => {
  const layerElement = document.createElement("div");
  document.body.append(layerElement);

  let dismissals = 0;
  const layer = createLayer({
    element: layerElement,
    onDismiss: () => {
      dismissals += 1;
    },
  });

  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container, layer });
  scope.activate();

  makeOutside().focus();

  assert.equal(dismissals, 0);
});

test("[E8] an iframe taking focus after focusout dismisses via focus-outside", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });

  const layerElement = document.createElement("div");
  document.body.append(layerElement);
  const iframe = document.createElement("iframe");
  document.body.append(iframe);
  const outside = makeOutside();

  const reasons: string[] = [];
  const layer = createLayer({
    element: layerElement,
    dismiss: { focusOutside: true },
    onDismiss: (reason) => {
      reasons.push(reason);
    },
  });
  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container, layer });
  scope.activate();

  const setActive = (value: Element): void => {
    Object.defineProperty(document, "activeElement", { configurable: true, value });
  };

  t.after(() => {
    Reflect.deleteProperty(document, "activeElement");
    mock.timers.reset();
  });

  const first = panel.buttons[0];
  first?.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
  setActive(iframe);
  mock.timers.tick(0);

  assert.deepEqual(reasons, ["focus-outside"]);

  // `body` means the window lost focus (tab switch): nothing happens.
  first?.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
  setActive(document.body);
  mock.timers.tick(0);

  assert.deepEqual(reasons, ["focus-outside"]);

  // Unrelated focused element after focusout: nothing happens.
  first?.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
  setActive(outside);
  mock.timers.tick(0);

  assert.deepEqual(reasons, ["focus-outside"]);
  scope.deactivate();
});

test("[§5.1] a paused scope never dispatches focus-outside", () => {
  const layerElement = document.createElement("div");
  document.body.append(layerElement);

  let dismissals = 0;
  const layer = createLayer({
    element: layerElement,
    dismiss: { focusOutside: true },
    onDismiss: () => {
      dismissals += 1;
    },
  });

  const lowerPanel = makePanel();
  const lowerScope = createFocusScope({ container: lowerPanel.container, layer });
  lowerScope.activate();

  const upperPanel = makePanel();
  const upperScope = createFocusScope({ container: upperPanel.container });
  upperScope.activate();

  makeOutside().focus();

  assert.equal(dismissals, 0);
  lowerScope.deactivate();
  upperScope.deactivate();
});

test("[P1] trap and focus listeners exist only while they are needed", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const adds = (type: string): number => spy.added.filter((call) => call.type === type).length;
  const removes = (type: string): number => spy.removed.filter((call) => call.type === type).length;
  const live = (type: string): number => adds(type) - removes(type);

  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container });
  scope.activate();

  // Activating a scope also retains modality tracking: keydown, pointerdown,
  // and focusin come from there; focusout comes from the scope stack itself.
  assert.equal(live("keydown"), 1);
  assert.equal(live("pointerdown"), 1);
  assert.equal(live("focusin"), 1);
  assert.equal(live("focusout"), 1);
  assert.equal(spy.added.find((call) => call.type === "keydown")?.passive, true);

  const trapPanel = makePanel();
  const trapScope = createFocusScope({ container: trapPanel.container, trap: true });
  trapScope.activate();

  assert.equal(live("keydown"), 1);
  assert.equal(spy.added.filter((call) => call.type === "keydown").at(-1)?.passive, false);

  trapScope.deactivate();
  assert.equal(live("keydown"), 1);
  assert.equal(spy.added.filter((call) => call.type === "keydown").at(-1)?.passive, true);

  scope.deactivate();
  assert.equal(live("keydown"), 0);
  assert.equal(live("pointerdown"), 0);
  assert.equal(live("focusin"), 0);
  assert.equal(live("focusout"), 0);
});

test("[P2] layers, scopes, and modality still share one listener per event type", (t) => {
  const spy = watchDocumentListeners();
  t.after(spy.restore);

  const adds = (type: string): number => spy.added.filter((call) => call.type === type).length;
  const removes = (type: string): number => spy.removed.filter((call) => call.type === type).length;
  const live = (type: string): number => adds(type) - removes(type);

  const layer = createLayer({ element: document.createElement("div"), onDismiss: () => {} });
  const stopModality = subscribeModality(() => {});

  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container, trap: true });
  scope.activate();

  for (const type of ["keydown", "pointerdown", "focusin", "focusout"]) {
    assert.equal(live(type), 1, type);
  }

  scope.deactivate();
  stopModality();
  layer.release();

  for (const type of ["keydown", "pointerdown", "focusin", "focusout"]) {
    assert.equal(live(type), 0, type);
  }
});

test("[§5] the focusable helper still works with the public API in place", () => {
  const panel = makePanel(2);

  assert.deepEqual(getFocusableElements(panel.container), panel.buttons);
});

test("[TEST-UE-01] open ShadowRoot inside trapped FocusScope allows Tab/Shift+Tab inside shadow DOM", () => {
  const container = document.createElement("div");
  container.tabIndex = -1;
  const before = document.createElement("button");
  before.textContent = "before";
  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "open" });
  const s1 = document.createElement("button");
  s1.textContent = "s1";
  const s2 = document.createElement("button");
  s2.textContent = "s2";
  shadow.append(s1, s2);
  const after = document.createElement("button");
  after.textContent = "after";
  container.append(before, host, after);
  document.body.append(container);

  const scope = createFocusScope({ container, trap: true });
  scope.activate();
  assert.equal(document.activeElement, before);

  // Focusing inside the open ShadowRoot stays contained in the scope.
  s1.focus();
  assert.equal(shadow.activeElement, s1);

  const shadowTab = pressKey(s1, { key: "Tab" });
  assert.equal(shadowTab.defaultPrevented, false);

  s2.focus();
  const shadowShiftTab = pressKey(s2, { key: "Tab", shiftKey: true });
  assert.equal(shadowShiftTab.defaultPrevented, false);

  // Light DOM boundary still wraps cleanly.
  after.focus();
  const wrapForward = pressKey(after, { key: "Tab" });
  assert.equal(wrapForward.defaultPrevented, true);
  assert.equal(document.activeElement, before);

  before.focus();
  const wrapBackward = pressKey(before, { key: "Tab", shiftKey: true });
  assert.equal(wrapBackward.defaultPrevented, true);
  assert.equal(document.activeElement, after);

  scope.deactivate();
});
