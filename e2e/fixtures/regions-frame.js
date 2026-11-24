import { createRegion } from "/dist/internal-api/index.js";

const region = createRegion({ element: document.getElementById("frame-region"), label: "frame" });

window.__frame = {
  active: () => document.activeElement?.id ?? "",
  id: region.id,
};
