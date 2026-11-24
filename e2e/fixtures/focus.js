import { createFocusScope, createLayer, getModality } from "/dist/index.js";

const trigger = document.getElementById("trigger");
const dialog = document.getElementById("dialog");
let layer = null;
let scope = null;

function close() {
  if (scope) {
    scope.deactivate();
    scope = null;
  }
  if (layer) {
    layer.release();
    layer = null;
  }
  dialog.hidden = true;
}

function open() {
  if (layer) {
    return;
  }
  dialog.hidden = false;
  layer = createLayer({
    element: dialog,
    inside: [trigger],
    modal: true,
    onDismiss: close,
  });
  scope = createFocusScope({
    container: dialog,
    trap: true,
    initialFocus: "first",
    layer,
  });
  scope.activate();
}

trigger.addEventListener("click", () => {
  // WebKit does not focus buttons on click; the fixture makes focus return
  // deterministic for the E2E assertion.
  trigger.focus();
  open();
});

window.__fixture = {
  open,
  close,
  getModality,
  isOpen: () => !dialog.hidden,
};
