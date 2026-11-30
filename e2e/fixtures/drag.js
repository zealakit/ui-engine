import { createLayer } from "/dist/index.js";
import { createDragSession } from "/dist/drag/index.js";

const log = [];
let clickCount = 0;
let lastDelta = { x: 0, y: 0 };
let dialogClosed = false;

const box = document.getElementById("drag-box");
const inner = document.getElementById("inner-handle");
const scrollBox = document.getElementById("scroll-box");
const scaled = document.getElementById("scaled-box");

box.addEventListener("click", () => {
  clickCount += 1;
});

const dialogLayer = createLayer({
  element: scrollBox,
  onDismiss: () => {
    dialogClosed = true;
  },
});

const outerSession = createDragSession(box, {
  handleOwner: "outer",
  cursor: "grabbing",
  autoScroll: { container: scrollBox, edgeSize: 40, maxSpeed: 15 },
  onStart: () => {
    log.push("outer:start");
  },
  onMove: (ctx) => {
    lastDelta = ctx.delta;
  },
  onEnd: (ctx) => {
    lastDelta = ctx.delta;
    log.push("outer:end");
  },
  onCancel: (reason) => {
    log.push(`outer:cancel:${reason}`);
  },
});

const innerSession = createDragSession(inner, {
  handleOwner: "inner",
  onStart: () => {
    log.push("inner:start");
  },
  onEnd: () => {
    log.push("inner:end");
  },
});

const scaledSession = createDragSession(scaled, {
  onMove: (ctx) => {
    lastDelta = ctx.delta;
  },
  onEnd: (ctx) => {
    lastDelta = ctx.delta;
    log.push("scaled:end");
  },
});

window.__drag = {
  state: () => ({
    log: [...log],
    clickCount,
    lastDelta,
    dialogClosed,
    scrollTop: scrollBox.scrollTop,
    scrollLeft: scrollBox.scrollLeft,
  }),
  reset: () => {
    log.length = 0;
    clickCount = 0;
    lastDelta = { x: 0, y: 0 };
    dialogClosed = false;
  },
  destroyAll: () => {
    outerSession.destroy();
    innerSession.destroy();
    scaledSession.destroy();
    dialogLayer.release();
  },
};
