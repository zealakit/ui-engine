import { createFocusScope, createLayer } from "/dist/index.js";
import { record } from "./log.js";

const panel = document.getElementById("select-panel");
const input = document.getElementById("cell-input");
const option = document.getElementById("option-1");

let layer = null;
let scope = null;

function close(reason = "programmatic") {
  if (!layer) {
    return;
  }
  scope?.deactivate({ returnFocus: false });
  scope = null;
  layer.release();
  layer = null;
  panel.hidden = true;
  input.focus();
  record(`select:${reason}`);
}

function open() {
  if (layer) {
    return;
  }
  panel.hidden = false;
  layer = createLayer({
    element: panel,
    inside: [input],
    parent: window.__grid.editLayer(),
    onDismiss: close,
  });
  scope = createFocusScope({ container: panel, trap: false, initialFocus: "first", layer });
  scope.activate();
  option.tabIndex = 0;
}

window.__select = { open, close };
