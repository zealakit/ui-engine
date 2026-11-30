#!/usr/bin/env node
/**
 * Regions benchmark (00-E1 Step 6).
 *
 * Not part of `pnpm check`: it prints numbers for `_plans/inventory.md`.
 *
 * Two shapes are measured because the audit's case is a *dashboard* (about 200
 * regions, shallow), while a pathological 500-deep chain exercises the worst
 * case of the composed-parent walk:
 *
 *   dashboard  500 regions at depth <= 3 (gated: p95 < 0.05 ms / < 0.1 ms)
 *   deep       500 regions nested one per level (reported, not gated)
 *
 * Usage: node bench/regions.mjs
 */
import { Window } from "happy-dom";

const window = new Window({ url: "https://example.test/" });
globalThis.window = window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.Node = window.Node;

const { createRegion, getOwningRegion } = await import("../dist/internal/regions.js");

const SAMPLES = 2000;
const GATE_LOOKUP = 0.05;
const GATE_FOCUS = 0.1;

function percentile(values, fraction) {
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * fraction));
  return sorted[index];
}

function measure(label, fn) {
  const samples = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    const start = performance.now();
    fn(index);
    samples.push(performance.now() - start);
  }
  const p50 = percentile(samples, 0.5);
  const p95 = percentile(samples, 0.95);
  const max = percentile(samples, 1);
  console.log(
    `${label.padEnd(36)} p50 ${p50.toFixed(4)} ms  p95 ${p95.toFixed(4)} ms  max ${max.toFixed(4)} ms`,
  );
  return p95;
}

/**
 * Build a region tree and return the handle list plus a deep leaf to look up.
 *
 * @param {number} count Total regions.
 * @param {number} depth Levels in the chain (1 = all siblings).
 */
function build(count, depth) {
  document.body.replaceChildren();
  const regions = [];
  const roots = [];
  const perGroup = Math.ceil(count / depth);
  for (let level = 0; level < depth; level += 1) {
    const next = [];
    for (const parent of level === 0 ? [document.body] : roots) {
      for (let index = 0; index < perGroup && regions.length < count; index += 1) {
        const element = document.createElement("div");
        element.tabIndex = -1;
        parent.append(element);
        regions.push(createRegion({ element, label: `r${regions.length}` }));
        next.push(element);
      }
    }
    roots.length = 0;
    roots.push(...next);
  }
  const leaf = document.createElement("button");
  leaf.type = "button";
  (roots[0] ?? document.body).append(leaf);
  return { regions, leaf };
}

const focusEvent = new window.FocusEvent("focusin", { bubbles: true, composed: true });

console.log("=== dashboard shape: 500 regions, depth 3 (gated) ===");
const dashboard = build(500, 3);
const lookupP95 = measure("getOwningRegion", () => {
  getOwningRegion(dashboard.leaf);
});
const focusP95 = measure("focusin", () => {
  dashboard.leaf.dispatchEvent(focusEvent);
});
for (const region of dashboard.regions) {
  region.release();
}

console.log("\n=== deep shape: 500 regions, depth 500 (reported only) ===");
const deep = build(500, 500);
measure("getOwningRegion", () => {
  getOwningRegion(deep.leaf);
});
measure("focusin", () => {
  deep.leaf.dispatchEvent(focusEvent);
});
for (const region of deep.regions) {
  region.release();
}

let failed = false;
if (lookupP95 > GATE_LOOKUP) {
  console.error(`\nFAIL: getOwningRegion p95 ${lookupP95.toFixed(4)} ms > ${GATE_LOOKUP} ms`);
  failed = true;
}
if (focusP95 > GATE_FOCUS) {
  console.error(`FAIL: focusin p95 ${focusP95.toFixed(4)} ms > ${GATE_FOCUS} ms`);
  failed = true;
}

console.log(
  failed
    ? "\nregions benchmark: FAILED (see above)"
    : "\nregions benchmark: OK (dashboard shape within gate)",
);
process.exit(failed ? 1 : 0);
