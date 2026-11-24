const root = document.getElementById("root");

/**
 * AUD-POS-3: an anchor inside `transform: scale()` or CSS `zoom`.
 *
 * `computePosition` measures with `getBoundingClientRect`, which already
 * includes a transform in every browser but only includes `zoom` where the
 * engine supports it. The row records the engine result next to
 * `@floating-ui/dom`'s, so a divergence shows up as a delta rather than a guess.
 */
function makeStage(kind) {
  const host = document.createElement("div");
  host.style.position = "relative";
  host.style.margin = "40px";
  host.style.width = "600px";
  host.style.height = "240px";
  host.style.border = "1px solid #ccc";
  if (kind === "transform") {
    host.style.transform = "scale(0.8)";
    host.style.transformOrigin = "top left";
  }
  if (kind === "zoom") {
    host.style.zoom = "0.8";
  }

  const anchor = document.createElement("button");
  anchor.type = "button";
  anchor.style.position = "absolute";
  anchor.style.left = "120px";
  anchor.style.top = "80px";
  anchor.style.width = "100px";
  anchor.style.height = "40px";

  const floating = document.createElement("div");
  floating.style.position = "absolute";
  floating.style.width = "80px";
  floating.style.height = "30px";
  floating.textContent = kind;

  host.append(anchor, floating);
  root.append(host);
  return { host, anchor, floating };
}

async function run() {
  const rows = [];
  for (const kind of ["none", "transform", "zoom"]) {
    const stage = makeStage(kind);
    const { engine, oracle } = await window.parity.compare(stage.anchor, stage.floating, {
      placement: "bottom-start",
      offset: 8,
      flip: true,
      shift: true,
      strategy: "absolute",
    });
    rows.push({
      kind,
      engine: { x: Math.round(engine.x * 100) / 100, y: Math.round(engine.y * 100) / 100 },
      oracle: { x: Math.round(oracle.x * 100) / 100, y: Math.round(oracle.y * 100) / 100 },
    });
    stage.host.remove();
  }
  window.__parityRows = rows;
}

run();
