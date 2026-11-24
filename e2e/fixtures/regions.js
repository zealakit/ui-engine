import { createFocusScope, createLayer } from "/dist/index.js";
import { createRegion } from "/dist/internal-api/index.js";

const dialog = document.getElementById("dialog");
const openButton = document.getElementById("open");
let layer = null;
let scope = null;

const regions = ["one", "two", "nested", "three"].map((id) =>
  createRegion({ element: document.getElementById(id), label: id }),
);
// The dialog's regions only exist while it is open, like a real component.
let dialogRegions = [];

function close() {
  for (const region of dialogRegions) region.release();
  dialogRegions = [];
  scope?.deactivate();
  scope = null;
  layer?.release();
  layer = null;
  dialog.hidden = true;
}

openButton.addEventListener("click", () => {
  dialog.hidden = false;
  dialogRegions = ["dialog-region", "dialog-actions"].map((id) =>
    createRegion({ element: document.getElementById(id), label: id }),
  );
  layer = createLayer({ element: dialog, modal: true, onDismiss: close });
  scope = createFocusScope({
    container: dialog,
    trap: true,
    initialFocus: "first",
    returnFocus: true,
  });
  scope.activate();
});
document.getElementById("close").addEventListener("click", close);

window.__regions = {
  count: regions.length,
  active: () => document.activeElement?.id ?? "",
  release: () => {
    for (const region of regions) region.release();
  },
};
