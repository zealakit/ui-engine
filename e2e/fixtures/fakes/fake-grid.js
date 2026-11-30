import { createFocusScope, createLayer } from "/dist/index.js";
import { onContextMenu } from "/dist/pointer/index.js";
import { record } from "./log.js";

const grid = document.getElementById("grid");
const cell = document.getElementById("cell");
const input = document.getElementById("cell-input");
const menu = document.getElementById("grid-menu");

let editLayer = null;
let editScope = null;
let menuLayer = null;

function closeMenu() {
  menuLayer?.release();
  menuLayer = null;
  menu.hidden = true;
}

function openMenu(event) {
  event.stopPropagation();
  closeMenu();
  menu.hidden = false;
  menuLayer = createLayer({ element: menu, inside: [grid], onDismiss: closeMenu });
}

function closeEdit(reason = "programmatic") {
  if (!editLayer) {
    return;
  }
  editScope?.deactivate({ returnFocus: false });
  editScope = null;
  editLayer.release();
  editLayer = null;
  input.hidden = true;
  cell.focus();
  record(`edit:${reason}`);
}

function openEdit() {
  if (editLayer) {
    return;
  }
  grid.hidden = false;
  input.hidden = false;
  cell.focus();
  editLayer = createLayer({ element: cell, onDismiss: closeEdit });
  editScope = createFocusScope({
    container: cell,
    trap: false,
    initialFocus: "container",
    layer: editLayer,
  });
  editScope.activate();
}

onContextMenu(grid, (request) => {
  window.__gridMenuCalls += 1;
  openMenu(request.originalEvent);
});

window.__gridMenuCalls = 0;
window.__grid = { openEdit, closeEdit, editLayer: () => editLayer, closeMenu };
