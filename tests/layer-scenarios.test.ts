import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createLayer, getTopLayer } from "../dist/internal/layer/index.js";
import type { LayerHandle } from "../dist/types/index.js";
import { resetGlobalState } from "./support/reset.ts";
import { pressPointer } from "./support/dom.ts";

beforeEach(() => {
  resetGlobalState();
});

function makeElement(tag = "div"): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

type Chain = {
  handles: { editor: LayerHandle; cell: LayerHandle; dropdown: LayerHandle };
  elements: { editor: HTMLElement; cell: HTMLElement; dropdown: HTMLElement };
};

/**
 * Unit-level version of spec §9 scenario 2: three nested layers
 * (editor → editing cell → dropdown).
 */
function buildChain(order: string[]): Chain {
  const editorElement = makeElement("section");
  const cellElement = makeElement("div");
  const dropdownElement = makeElement("ul");

  const editor = createLayer({
    element: editorElement,
    onDismiss: (reason) => {
      order.push(`editor:${reason}`);
      editor.release();
    },
  });
  const cell = createLayer({
    element: cellElement,
    parent: editor,
    onDismiss: (reason) => {
      order.push(`cell:${reason}`);
      cell.release();
    },
  });
  const dropdown = createLayer({
    element: dropdownElement,
    parent: cell,
    onDismiss: (reason) => {
      order.push(`dropdown:${reason}`);
      dropdown.release();
    },
  });

  return {
    handles: { editor, cell, dropdown },
    elements: { editor: editorElement, cell: cellElement, dropdown: dropdownElement },
  };
}

test("[§4.4] scenario 2: a press on the middle layer closes only the top", () => {
  const order: string[] = [];
  const { handles, elements } = buildChain(order);

  pressPointer(elements.cell);

  assert.deepEqual(order, ["dropdown:outside-press"]);
  assert.equal(getTopLayer(), handles.cell);
  assert.equal(handles.dropdown.depth, -1);
});

test("[§4.4] scenario 2: a press on empty page closes all three layers", () => {
  const order: string[] = [];
  buildChain(order);

  pressPointer(makeElement("p"));

  assert.deepEqual(order, ["dropdown:outside-press", "cell:outside-press", "editor:outside-press"]);
  assert.equal(getTopLayer(), null);
});
