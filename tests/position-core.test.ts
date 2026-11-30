import assert from "node:assert/strict";
import { test } from "node:test";
import { computeBaseCoords } from "../dist/internal/position/compute-coords.js";
import type { Placement, Rect } from "../dist/internal/position/types.js";

const reference: Rect = { x: 100, y: 50, width: 200, height: 100 };
const floating = { width: 80, height: 40 };

const expected: Record<Placement, { x: number; y: number }> = {
  top: { x: 160, y: 10 },
  "top-start": { x: 100, y: 10 },
  "top-end": { x: 220, y: 10 },
  bottom: { x: 160, y: 150 },
  "bottom-start": { x: 100, y: 150 },
  "bottom-end": { x: 220, y: 150 },
  left: { x: 20, y: 80 },
  "left-start": { x: 20, y: 50 },
  "left-end": { x: 20, y: 110 },
  right: { x: 300, y: 80 },
  "right-start": { x: 300, y: 50 },
  "right-end": { x: 300, y: 110 },
};

test("[§7] all 12 placements follow the floating-ui convention", () => {
  for (const [placement, coords] of Object.entries(expected) as Array<
    [Placement, { x: number; y: number }]
  >) {
    assert.deepEqual(computeBaseCoords({ reference, floating, placement }), coords, placement);
  }
});

test("[§7] RTL swaps start and end for vertical placements only", () => {
  assert.equal(
    computeBaseCoords({ reference, floating, placement: "top-start", rtl: true }).x,
    220,
  );
  assert.equal(computeBaseCoords({ reference, floating, placement: "top-end", rtl: true }).x, 100);
  assert.equal(
    computeBaseCoords({ reference, floating, placement: "bottom-start", rtl: true }).x,
    220,
  );
  assert.equal(
    computeBaseCoords({ reference, floating, placement: "bottom-end", rtl: true }).x,
    100,
  );

  assert.deepEqual(computeBaseCoords({ reference, floating, placement: "left-start", rtl: true }), {
    x: 20,
    y: 50,
  });
  assert.deepEqual(computeBaseCoords({ reference, floating, placement: "right-end", rtl: true }), {
    x: 300,
    y: 110,
  });
});

test("[§7] a zero-size reference and floating element produce finite coordinates", () => {
  const zero: Rect = { x: 0, y: 0, width: 0, height: 0 };

  for (const placement of Object.keys(expected) as Placement[]) {
    const coords = computeBaseCoords({
      reference: zero,
      floating: { width: 0, height: 0 },
      placement,
    });
    assert.deepEqual(coords, { x: 0, y: 0 }, placement);
    assert.ok(Number.isFinite(coords.x) && Number.isFinite(coords.y), placement);
  }
});
