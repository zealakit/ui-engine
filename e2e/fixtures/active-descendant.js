import { createActiveDescendant } from "/dist/keyboard/index.js";

const TOTAL = 50;
const ROW_HEIGHT = 40;
const combo = document.getElementById("combo");
const spacer = document.getElementById("spacer");

const rendered = new Map();

function renderItem(index) {
  if (rendered.has(index)) return rendered.get(index);
  const el = document.createElement("div");
  el.id = `row-${index}`;
  el.className = "option";
  el.setAttribute("role", "option");
  el.style.top = `${index * ROW_HEIGHT}px`;
  el.textContent = `Row ${index}`;
  spacer.appendChild(el);
  rendered.set(index, el);
  return el;
}

// Render initial window 0..4
for (let i = 0; i < 5; i += 1) {
  renderItem(i);
}

const controller = createActiveDescendant({
  container: combo,
  count: () => TOTAL,
  getIdAt: (index) => `row-${index}`,
  getItemAt: (index) => rendered.get(index) ?? null,
  ensureRendered: async (index) => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    renderItem(index);
  },
});

combo.addEventListener("keydown", (event) => {
  controller.handleKeyDown(event);
});

window.__activeDescendant = {
  controller,
  isRendered: (index) => rendered.has(index),
};
