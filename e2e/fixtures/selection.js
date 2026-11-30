import { createFocusScope, createLayer } from "/dist/index.js";

const editor = document.getElementById("editor");
const trigger = document.getElementById("trigger");
const dialog = document.getElementById("dialog");
let layer = null;
let scope = null;

/** Select "Beta" in the editor (offsets 6..10 of the text node). */
function selectBeta() {
  // Normalize the markup whitespace so the offsets are stable.
  editor.textContent = "Alpha Beta Gamma Delta";
  const node = editor.firstChild;
  const range = document.createRange();
  range.setStart(node, 6);
  range.setEnd(node, 10);
  const selection = document.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  editor.focus();
}

function snapshot() {
  const selection = document.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const rect = range ? range.getBoundingClientRect() : null;
  return {
    active: document.activeElement === editor,
    text: selection ? selection.toString() : "",
    start: range ? range.startOffset : -1,
    end: range ? range.endOffset : -1,
    rect: rect ? { x: Math.round(rect.x), y: Math.round(rect.y) } : null,
  };
}

function close() {
  scope?.deactivate();
  scope = null;
  layer?.release();
  layer = null;
  dialog.hidden = true;
}

function open() {
  dialog.hidden = false;
  layer = createLayer({ element: dialog, modal: true, onDismiss: close });
  scope = createFocusScope({
    container: dialog,
    trap: true,
    initialFocus: "first",
    returnFocus: true,
  });
  scope.activate();
}

trigger.addEventListener("click", open);
document.getElementById("close").addEventListener("click", close);

window.__selection = { selectBeta, snapshot, open, close, isOpen: () => !dialog.hidden };
