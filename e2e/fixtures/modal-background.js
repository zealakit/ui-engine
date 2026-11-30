import { createModalBackground } from "/dist/index.js";

const bgBtn = document.getElementById("bg-btn");
const modal = document.getElementById("modal");
const closeBtn = document.getElementById("close-btn");

let bgClicks = 0;
bgBtn.addEventListener("click", () => {
  bgClicks += 1;
});

let release = createModalBackground(modal);

closeBtn.addEventListener("click", () => {
  release?.();
  release = null;
});

window.__modalBg = {
  bgClicks: () => bgClicks,
};
