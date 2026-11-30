import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { focusElement, getFocusableElements, isFocusable } from "../dist/internal/focus/index.js";

beforeEach(() => {
  document.body.replaceChildren();
});

function container(tag = "div"): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

test("[§5] tabbable elements come back in DOM order", () => {
  const root = container();
  const anchor = document.createElement("a");
  anchor.href = "#target";
  const button = document.createElement("button");
  const input = document.createElement("input");
  const explicit = document.createElement("div");
  explicit.tabIndex = 0;

  root.append(anchor, button, input, explicit);

  assert.deepEqual(getFocusableElements(root), [anchor, button, input, explicit]);
});

test("[§5] disabled, hidden, inert, and invisible elements are excluded", () => {
  const root = container();

  const disabledButton = document.createElement("button");
  disabledButton.disabled = true;

  const hiddenButton = document.createElement("button");
  hiddenButton.setAttribute("hidden", "");

  const inertWrapper = document.createElement("div");
  inertWrapper.setAttribute("inert", "");
  const inertButton = document.createElement("button");
  inertWrapper.append(inertButton);

  const styledButton = document.createElement("button");
  styledButton.style.display = "none";

  const fieldset = document.createElement("fieldset");
  fieldset.setAttribute("disabled", "");
  const legend = document.createElement("legend");
  const legendButton = document.createElement("button");
  legend.append(legendButton);
  const fieldsetButton = document.createElement("button");
  fieldset.append(legend, fieldsetButton);

  root.append(disabledButton, hiddenButton, inertWrapper, styledButton, fieldset);

  assert.deepEqual(getFocusableElements(root), [legendButton]);
  assert.equal(isFocusable(disabledButton), false);
  assert.equal(isFocusable(hiddenButton), false);
  assert.equal(isFocusable(inertButton), false);
  assert.equal(isFocusable(styledButton), false);
  assert.equal(isFocusable(fieldsetButton), false);
  assert.equal(isFocusable(legendButton), true);
});

test("[§5] tabindex=-1 is focusable but not tabbable", () => {
  const root = container();
  const box = document.createElement("div");
  box.tabIndex = -1;
  root.append(box);

  assert.equal(isFocusable(box), true);
  assert.deepEqual(getFocusableElements(root), []);
  assert.equal(focusElement(box), true);
  assert.equal(document.activeElement, box);
});

test("[§5] focusElement rejects missing, detached, and non-focusable targets", () => {
  const root = container();

  assert.equal(focusElement(null), false);
  assert.equal(focusElement(undefined), false);

  const detached = document.createElement("button");
  assert.equal(focusElement(detached), false);
  assert.equal(focusElement(root), false);

  const hiddenButton = document.createElement("button");
  hiddenButton.setAttribute("hidden", "");
  root.append(hiddenButton);
  assert.equal(focusElement(hiddenButton), false);
});

test("[§5] focusElement reaches an element inside an open shadow root", () => {
  const host = container();
  const shadow = host.attachShadow({ mode: "open" });
  const inner = document.createElement("button");
  shadow.append(inner);

  assert.equal(isFocusable(inner), true);
  assert.equal(focusElement(inner), true);
  assert.equal(shadow.activeElement, inner);
});

test("[§5] positive tabindex does not reorder; DOM order wins", () => {
  const root = container();
  const late = document.createElement("button");
  late.tabIndex = 5;
  const early = document.createElement("button");
  early.tabIndex = 1;

  root.append(late, early);

  assert.deepEqual(getFocusableElements(root), [late, early]);
});
