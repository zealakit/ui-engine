import { computePosition } from "/dist/position/index.js";

const style = (element, rules) => {
  for (const [name, value] of Object.entries(rules)) element.style.setProperty(name, value);
};

/** Page layouts that differ in what `offsetParent` reports and where it really is. */
const cases = {
  "static body with a margin": { body: { margin: "8px" } },
  "static body with margin and padding": { body: { margin: "40px", padding: "10px" } },
  "centred static body": { body: { width: "400px", margin: "0 auto" } },
  "static body, scrolled": {
    body: { margin: "8px", height: "3000px", width: "3000px", "padding-top": "600px" },
    scroll: [120, 400],
  },
  "positioned body": { body: { margin: "40px", position: "relative" } },
  "positioned body, scrolled": {
    body: { margin: "40px", position: "relative", height: "3000px", "padding-top": "600px" },
    scroll: [0, 400],
  },
  "positioned html": {
    html: { position: "relative", margin: "20px" },
    body: { margin: "8px" },
  },
  "transformed body": { body: { margin: "30px", transform: "translateX(0)" } },
  "positioned ancestor": {
    body: { margin: "8px" },
    wrap: { position: "relative", margin: "30px", border: "5px solid" },
  },
  "positioned ancestor, scrolled page": {
    body: { margin: "8px", height: "3000px", "padding-top": "600px" },
    wrap: { position: "relative", border: "5px solid" },
    scroll: [0, 400],
  },
  "right-to-left document": { html: { direction: "rtl" }, body: { margin: "40px" } },
  "static table cell": { body: { margin: "25px" }, table: true },
};

window.__offset = {
  names: Object.keys(cases),
  measure(name, strategy) {
    const config = cases[name];
    const wrap = document.createElement("div");
    const anchor = document.createElement("button");
    const panel = document.createElement("div");
    let host = wrap;
    if (config.table) {
      const table = document.createElement("table");
      const cell = table.insertRow().insertCell();
      style(table, { margin: "50px" });
      wrap.append(table);
      host = cell;
    }
    host.append(anchor, panel);
    document.body.append(wrap);
    style(document.documentElement, config.html ?? {});
    style(document.body, config.body ?? {});
    style(wrap, config.wrap ?? {});
    style(anchor, { width: "60px", height: "30px" });
    style(panel, { position: strategy, width: "100px", height: "50px", margin: "0" });
    if (config.scroll) window.scrollTo(...config.scroll);
    const result = computePosition(anchor, panel, {
      placement: "bottom-start",
      strategy,
      flip: false,
      shift: false,
    });
    style(panel, { left: `${result.x}px`, top: `${result.y}px` });
    const reference = anchor.getBoundingClientRect();
    const floating = panel.getBoundingClientRect();
    const rtl = config.html?.direction === "rtl";
    return {
      dx: rtl ? floating.right - reference.right : floating.x - reference.x,
      dy: floating.y - reference.bottom,
    };
  },
};
