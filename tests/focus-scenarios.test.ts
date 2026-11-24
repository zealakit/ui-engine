import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createFocusScope, createLayer, getTopLayer } from "../dist/index.js";
import { resetGlobalState } from "./support/reset.ts";
import { pressEscape, pressKey } from "./support/dom.ts";

beforeEach(() => {
  resetGlobalState();
});

type Panel = {
  container: HTMLElement;
  buttons: HTMLButtonElement[];
};

function makePanel(count = 2): Panel {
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

function makeTrigger(): HTMLButtonElement {
  const trigger = document.createElement("button");
  document.body.append(trigger);
  return trigger;
}

test("[§9] scenario 1: three Esc presses close in order and restore focus", () => {
  const trigger = makeTrigger();
  trigger.focus();
  const editor = makePanel();
  const editorScope = createFocusScope({ container: editor.container });
  const editorLayer = createLayer({
    element: editor.container,
    onDismiss: () => {
      editorScope.deactivate();
      editorLayer.release();
    },
  });
  editorScope.activate();
  assert.equal(document.activeElement, editor.buttons[0]);

  const cell = makePanel();
  const cellScope = createFocusScope({ container: cell.container });
  const cellLayer = createLayer({
    element: cell.container,
    parent: editorLayer,
    onDismiss: () => {
      cellScope.deactivate();
      cellLayer.release();
    },
  });
  cellScope.activate();
  assert.equal(document.activeElement, cell.buttons[0]);

  const dropdown = makePanel();
  const dropdownScope = createFocusScope({ container: dropdown.container });
  const dropdownLayer = createLayer({
    element: dropdown.container,
    parent: cellLayer,
    onDismiss: () => {
      dropdownScope.deactivate();
      dropdownLayer.release();
    },
  });
  dropdownScope.activate();
  assert.equal(document.activeElement, dropdown.buttons[0]);

  pressEscape(dropdown.buttons[0]);
  assert.equal(dropdownScope.active, false);
  assert.equal(getTopLayer(), cellLayer);
  assert.ok(cell.container.contains(document.activeElement));

  pressEscape(document.activeElement as Element);
  assert.equal(cellScope.active, false);
  assert.equal(getTopLayer(), editorLayer);
  assert.ok(editor.container.contains(document.activeElement));

  pressEscape(document.activeElement as Element);
  assert.equal(editorScope.active, false);
  assert.equal(getTopLayer(), null);
  assert.equal(document.activeElement, trigger);
});

test("[§9] scenario 3: an inner modal trap keeps Tab inside", () => {
  const outer = makePanel();
  const inner = makePanel();

  const outerScope = createFocusScope({ container: outer.container, trap: true });
  outerScope.activate();

  const innerScope = createFocusScope({ container: inner.container, trap: true });
  innerScope.activate();
  assert.equal(document.activeElement, inner.buttons[0]);

  const innerLast = inner.buttons.at(-1);
  innerLast?.focus();
  pressKey(innerLast as Element, { key: "Tab" });
  assert.equal(document.activeElement, inner.buttons[0]);

  // Programmatic focus into the outer dialog is pulled back into the inner one.
  outer.buttons[0]?.focus();
  assert.ok(inner.container.contains(document.activeElement));

  innerScope.deactivate();

  const outerLast = outer.buttons.at(-1);
  outerLast?.focus();
  pressKey(outerLast as Element, { key: "Tab" });
  assert.equal(document.activeElement, outer.buttons[0]);

  outerScope.deactivate();
});
