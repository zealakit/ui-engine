import { createFocusScope, createLayer } from "/dist/index.js";

const panel = document.getElementById("panel");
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
  panel.hidden = true;
}

function open(focusOutside) {
  close();
  panel.hidden = false;
  layer = createLayer({
    element: panel,
    dismiss: { focusOutside },
    onDismiss: (reason) => {
      window.__lastReason = reason;
      close();
    },
  });
  scope = createFocusScope({
    container: panel,
    trap: false,
    initialFocus: "container",
    layer,
  });
  scope.activate();
}

window.__fixture = {
  open,
  close,
  isOpen: () => !panel.hidden,
  lastReason: () => window.__lastReason ?? null,
};
