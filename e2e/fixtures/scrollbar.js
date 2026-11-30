import { createLayer } from "/dist/index.js";

const trigger = document.getElementById("trigger");
const panel = document.getElementById("panel");
let layer = null;

function close() {
  if (layer) {
    layer.release();
    layer = null;
  }
  panel.hidden = true;
}

function open() {
  panel.hidden = false;
  layer = createLayer({ element: panel, inside: [trigger], onDismiss: close });
}

trigger.addEventListener("click", open);

window.__fixture = {
  open,
  close,
  isOpen: () => !panel.hidden,
};
