import { createFocusScope, createLayer, createScrollLock } from "/dist/index.js";

const dialogA = document.getElementById("dialog-a");
const dialogB = document.getElementById("dialog-b");
const openA = document.getElementById("open-dialog-a");
const openB = document.getElementById("open-dialog-b");

let aLayer = null;
let aScope = null;
let aUnlock = null;
let bLayer = null;
let bScope = null;
let bUnlock = null;

function closeB() {
  if (!bLayer) {
    return;
  }
  bScope?.deactivate({ returnFocus: false });
  bScope = null;
  bLayer.release();
  bLayer = null;
  bUnlock?.();
  bUnlock = null;
  dialogB.hidden = true;
}

function openDialogB() {
  if (bLayer) {
    return;
  }
  dialogB.hidden = false;
  bLayer = createLayer({ element: dialogB, modal: true, onDismiss: closeB });
  bScope = createFocusScope({
    container: dialogB,
    trap: true,
    initialFocus: "first",
    layer: bLayer,
  });
  bScope.activate();
  bUnlock = createScrollLock();
}

function closeA() {
  if (!aLayer) {
    return;
  }
  closeB();
  aScope?.deactivate({ returnFocus: false });
  aScope = null;
  aLayer.release();
  aLayer = null;
  aUnlock?.();
  aUnlock = null;
  dialogA.hidden = true;
}

function openDialogA() {
  if (aLayer) {
    return;
  }
  dialogA.hidden = false;
  aLayer = createLayer({ element: dialogA, modal: true, onDismiss: closeA });
  aScope = createFocusScope({
    container: dialogA,
    trap: true,
    initialFocus: "first",
    layer: aLayer,
  });
  aScope.activate();
  aUnlock = createScrollLock();
}

openA.addEventListener("click", openDialogA);
openB.addEventListener("click", openDialogB);

window.__dialog = {
  openA: openDialogA,
  openB: openDialogB,
  closeA,
  closeB,
  open: () => Boolean(aLayer),
};
