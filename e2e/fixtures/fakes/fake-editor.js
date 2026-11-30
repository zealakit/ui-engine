import { createFocusScope, createLayer } from "/dist/index.js";
import { onContextMenu } from "/dist/pointer/index.js";
import { record } from "./log.js";

const editor = document.getElementById("editor");
const editorText = document.getElementById("editor-text");
const table = document.getElementById("table");
const menu = document.getElementById("editor-menu");

let tableLayer = null;
let tableScope = null;
let menuLayer = null;

function setCaretToText() {
  const range = document.createRange();
  range.selectNodeContents(editorText);
  range.collapse(true);
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function closeMenu() {
  menuLayer?.release();
  menuLayer = null;
  menu.hidden = true;
}

function openMenu(event) {
  closeMenu();
  menu.hidden = false;
  menuLayer = createLayer({
    element: menu,
    inside: [editor],
    onDismiss: closeMenu,
    dismiss: { escapeKey: true, outsidePress: true },
  });
  event.stopPropagation();
}

function closeTable(reason = "programmatic") {
  if (!tableLayer) {
    return;
  }
  tableScope?.deactivate({ returnFocus: false });
  tableScope = null;
  tableLayer.release();
  tableLayer = null;
  table.hidden = true;
  editor.focus();
  setCaretToText();
  record(`table:${reason}`);
}

function openTable() {
  if (tableLayer) {
    return;
  }
  editor.focus();
  setCaretToText();
  table.hidden = false;
  tableLayer = createLayer({ element: table, onDismiss: closeTable });
  tableScope = createFocusScope({
    container: table,
    trap: false,
    initialFocus: "first",
    layer: tableLayer,
  });
  tableScope.activate();
}

onContextMenu(editor, (request) => {
  window.__editorMenuCalls += 1;
  window.__grid?.closeMenu();
  openMenu(request.originalEvent);
});

window.__editorMenuCalls = 0;
window.__editor = { openTable, closeTable };
