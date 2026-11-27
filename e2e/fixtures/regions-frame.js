import { createRegion } from "/dist/index.js";

const region = createRegion({ element: document.getElementById("frame-region"), label: "frame" });

window.__frame = {
  active: () => document.activeElement?.id ?? "",
  id: region.id,
};
