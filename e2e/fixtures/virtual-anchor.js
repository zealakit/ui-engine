import { autoUpdate, computePosition } from "/dist/position/index.js";

const editor = document.getElementById("editor");
const floating = document.getElementById("floating");

// A caret rect near the top of the editor; the virtual reference names the
// editor as its context element, so scrolling the container must move it.
const caret = () => {
  const rect = editor.getBoundingClientRect();
  return { x: rect.left + 40, y: rect.top + 60, width: 2, height: 18 };
};

const reference = { getBoundingClientRect: caret, contextElement: editor };

const update = () => {
  const result = computePosition(reference, floating, {
    placement: "bottom-start",
    offset: { mainAxis: 6 },
    flip: true,
    shift: true,
  });
  floating.style.left = `${result.x}px`;
  floating.style.top = `${result.y}px`;
};

window.__anchor = { stop: autoUpdate(reference, floating, update), update };
