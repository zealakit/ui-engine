import { createFocusScope, createLayer } from "/dist/index.js";

const layerKey = Symbol.for("@zealakit/ui-engine/v1/layers");
const scopeKey = Symbol.for("@zealakit/ui-engine/v1/focus-scopes");

window.__memory = {
  async run(count) {
    for (let index = 0; index < count; index += 1) {
      const element = document.createElement("div");
      element.className = "mem-node";
      document.body.append(element);
      const layer = createLayer({ element, onDismiss: () => {} });
      const scope = createFocusScope({ container: element });
      scope.activate();
      scope.deactivate();
      layer.release();
      element.remove();
    }
  },
  layers: () => globalThis[layerKey]?.stack.length ?? 0,
  scopes: () => globalThis[scopeKey]?.stack.length ?? 0,
};
