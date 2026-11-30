import assert from "node:assert/strict";
import { test } from "node:test";
import { clampPoint, getDropZone, snapToGrid, snapToStep } from "../dist/drag/index.js";

test("[E38] clampPoint clamps x and y within optional bounds including negatives", () => {
  assert.deepEqual(clampPoint({ x: -10, y: 120 }, { minX: 0, maxX: 50, minY: -20, maxY: 100 }), {
    x: 0,
    y: 100,
  });
  assert.deepEqual(clampPoint({ x: -30, y: -5 }, { maxX: 10 }), { x: -30, y: -5 });
});

test("[E38] snapToStep and snapToGrid snap relative to origin", () => {
  assert.equal(snapToStep(14, 10), 10);
  assert.equal(snapToStep(16, 10), 20);
  assert.equal(snapToStep(17, 10, 5), 15);
  assert.equal(snapToStep(7, 0), 7);
  assert.deepEqual(snapToGrid({ x: 14, y: 27 }, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test("[E39] getDropZone partitions before/after and inside with RTL support", () => {
  const rect = { x: 0, y: 0, width: 100, height: 40 };
  assert.equal(getDropZone(rect, { x: 10, y: 10 }, { axis: "y", inside: false }), "before");
  assert.equal(getDropZone(rect, { x: 10, y: 30 }, { axis: "y", inside: false }), "after");
  assert.equal(getDropZone(rect, { x: 10, y: 5 }, { axis: "y", inside: true }), "before");
  assert.equal(getDropZone(rect, { x: 10, y: 20 }, { axis: "y", inside: true }), "inside");
  assert.equal(getDropZone(rect, { x: 10, y: 35 }, { axis: "y", inside: true }), "after");
  assert.equal(
    getDropZone(rect, { x: 10, y: 20 }, { axis: "x", inside: false, direction: "ltr" }),
    "before",
  );
  assert.equal(
    getDropZone(rect, { x: 10, y: 20 }, { axis: "x", inside: false, direction: "rtl" }),
    "after",
  );
});
