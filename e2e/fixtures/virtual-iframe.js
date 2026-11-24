import { autoUpdate, computePosition } from "/dist/position/index.js";

const frame = document.getElementById("frame");
const toolbar = document.getElementById("toolbar");

toolbar.style.position = "fixed";
toolbar.style.width = "80px";
toolbar.style.height = "30px";
toolbar.style.background = "#333";

window.__positions = [];
window.__stop = null;

/** The caret rect expressed in the parent page's coordinate space. */
function caretRect(caret) {
  const rect = caret.getBoundingClientRect();
  const frameRect = frame.getBoundingClientRect();
  const left = frameRect.left + rect.left;
  const top = frameRect.top + rect.top;
  const width = rect.width === 0 ? 2 : rect.width;
  const height = rect.height === 0 ? 16 : rect.height;
  return {
    x: left,
    y: top,
    width,
    height,
    left,
    top,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return this;
    },
  };
}

window.__start = () => {
  const doc = frame.contentDocument;
  const scroller = doc.getElementById("scroller");
  scroller.style.height = "120px";
  scroller.style.overflow = "auto";
  doc.getElementById("spacer").style.height = "400px";

  const caret = doc.getElementById("caret");
  caret.style.height = "20px";

  // AUD-POS-1: the anchor rect is a virtual reference whose context element is
  // in another document; `autoUpdate` must listen on that document's window.
  const reference = {
    getBoundingClientRect: () => caretRect(caret),
    contextElement: caret,
  };

  toolbar.hidden = false;
  const update = () => {
    const result = computePosition(reference, toolbar, {
      placement: "bottom-start",
      offset: 4,
      strategy: "fixed",
    });
    toolbar.style.left = `${result.x}px`;
    toolbar.style.top = `${result.y}px`;
    window.__positions.push(result.y);
  };

  window.__stop = autoUpdate(reference, toolbar, update);
};

window.__scrollInner = (top) => {
  const doc = frame.contentDocument;
  doc.getElementById("scroller").scrollTop = top;
};
