import { createPresence, waitForExit } from "/dist/presence/index.js";

const byId = (id) => document.getElementById(id);

/** Start the CSS exit (when asked) and report how long `waitForExit` took. */
async function timeExit(id, { animate = true, timeout, removeAfter } = {}) {
  const element = byId(id);
  element.classList.remove("leaving");
  void element.offsetWidth;
  if (animate) {
    element.classList.add("leaving");
  }
  const started = performance.now();
  if (removeAfter !== undefined) {
    setTimeout(() => element.remove(), removeAfter);
  }
  await waitForExit(element, timeout === undefined ? {} : { timeout });
  return performance.now() - started;
}

/** Cancel a pending exit and count how often completion was reported. */
async function cancelled(id) {
  const element = byId(id);
  element.classList.remove("leaving");
  void element.offsetWidth;
  element.classList.add("leaving");
  let completions = 0;
  const presence = createPresence(element, {
    onExitComplete: () => {
      completions += 1;
    },
  });
  presence.exit();
  presence.cancel();
  await new Promise((resolve) => setTimeout(resolve, 500));
  const afterCancel = completions;
  element.classList.remove("leaving");
  void element.offsetWidth;
  element.classList.add("leaving");
  presence.exit();
  await new Promise((resolve) => setTimeout(resolve, 600));
  presence.destroy();
  return { afterCancel, afterRestart: completions };
}

/**
 * `[P4]`: run `count` exit cycles in parallel. Each node has a real 1 ms CSS
 * animation, so `waitForExit` waits for a real `animationend`, then the node is
 * removed. Returns the number of completed cycles; the heap check in the spec
 * then looks for retained nodes.
 */
async function cycles(count) {
  const nodes = [];
  for (let index = 0; index < count; index += 1) {
    const node = document.createElement("div");
    node.className = "presence-node";
    node.textContent = `node ${index}`;
    document.body.append(node);
    void node.offsetWidth;
    node.classList.add("leaving");
    nodes.push(node);
  }
  await Promise.all(nodes.map((node) => waitForExit(node, { timeout: 5000 })));
  for (const node of nodes) {
    node.remove();
  }
  return nodes.length;
}

window.__presence = { timeExit, cancelled, cycles };
