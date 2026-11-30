import { createLayer } from "/dist/index.js";
import { createTypeahead } from "/dist/keyboard/index.js";

const trigger = document.getElementById("trigger");
const panel = document.getElementById("panel");
const input = document.getElementById("input");
const items = [...document.querySelectorAll("#list [role=option]")];
let layer = null;
let active = -1;
let matches = 0;

const typeahead = createTypeahead({
  items: () => items,
  getActiveIndex: () => active,
  onMatch: (item) => {
    matches += 1;
    active = items.indexOf(item);
    item.dataset.active = "true";
  },
});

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
  input.focus();
}

trigger.addEventListener("click", open);

panel.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) {
    event.preventDefault();
  }
});

window.__fixture = {
  open,
  close,
  isOpen: () => !panel.hidden,
  activeIndex: () => active,
  matches: () => matches,
  items: items.map((item) => item.id),
};
