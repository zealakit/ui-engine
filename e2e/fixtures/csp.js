import {
  announce,
  clearAnnouncements,
  createFocusScope,
  createLayer,
  createScrollLock,
} from "/dist/index.js";

const panel = document.getElementById("panel");

window.__fixture = {
  run() {
    const layer = createLayer({ element: panel, onDismiss: () => {} });
    const scope = createFocusScope({ container: panel, trap: true, layer });
    scope.activate();
    const unlock = createScrollLock();
    announce("csp check");
    announce("alert", { politeness: "assertive" });
    clearAnnouncements();
    unlock();
    scope.deactivate();
    layer.release();
  },
};
