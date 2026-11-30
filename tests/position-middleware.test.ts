import assert from "node:assert/strict";
import { test } from "node:test";
import { offsetCoords } from "../dist/internal/position/middleware/offset.js";
import { runMiddleware } from "../dist/internal/position/middleware/index.js";
import type { MiddlewareState } from "../dist/internal/position/middleware/index.js";

function state(overrides: Partial<MiddlewareState> = {}): MiddlewareState {
  return {
    reference: { x: 100, y: 100, width: 40, height: 20 },
    floating: { width: 60, height: 30 },
    boundary: { x: 0, y: 0, width: 500, height: 500 },
    rtl: false,
    placement: "bottom",
    initialPlacement: "bottom",
    offset: 0,
    flip: false,
    shift: false,
    padding: 0,
    ...overrides,
  };
}

test("[§7] offset: number and object forms follow floating-ui", () => {
  assert.deepEqual(offsetCoords({ placement: "bottom", offset: 10, rtl: false }), {
    x: 0,
    y: 10,
  });
  assert.deepEqual(offsetCoords({ placement: "top", offset: 10, rtl: false }), {
    x: 0,
    y: -10,
  });
  assert.deepEqual(offsetCoords({ placement: "left", offset: 10, rtl: false }), {
    x: -10,
    y: 0,
  });
  assert.deepEqual(offsetCoords({ placement: "right", offset: 10, rtl: false }), {
    x: 10,
    y: 0,
  });

  assert.deepEqual(
    offsetCoords({
      placement: "bottom-start",
      offset: { mainAxis: 10, crossAxis: 4 },
      rtl: false,
    }),
    { x: 4, y: 10 },
  );
  assert.deepEqual(
    offsetCoords({
      placement: "bottom-end",
      offset: { mainAxis: 10, crossAxis: 4 },
      rtl: false,
    }),
    { x: 4, y: 10 },
  );
  assert.deepEqual(
    offsetCoords({
      placement: "top-start",
      offset: { mainAxis: 10, crossAxis: 4 },
      rtl: true,
    }),
    { x: -4, y: -10 },
  );
});

test("[§7] offset: alignmentAxis replaces the cross axis and is negated for end and RTL", () => {
  assert.deepEqual(
    offsetCoords({ placement: "bottom-start", offset: { alignmentAxis: 5 }, rtl: false }),
    { x: 5, y: 0 },
  );
  assert.deepEqual(
    offsetCoords({ placement: "bottom-end", offset: { alignmentAxis: 5 }, rtl: false }),
    { x: -5, y: 0 },
  );
  assert.deepEqual(
    offsetCoords({ placement: "bottom-start", offset: { alignmentAxis: 5 }, rtl: true }),
    { x: -5, y: 0 },
  );
  assert.deepEqual(
    offsetCoords({ placement: "left-start", offset: { alignmentAxis: 5 }, rtl: false }),
    { x: 0, y: 5 },
  );
});

test("[§7] flip: flips to the opposite side only when the placement overflows", () => {
  const overflowing = runMiddleware(
    state({
      placement: "bottom",
      boundary: { x: 0, y: 0, width: 500, height: 110 },
      reference: { x: 100, y: 70, width: 40, height: 20 },
      flip: true,
    }),
  );
  assert.equal(overflowing.placement, "top");
  assert.equal(overflowing.x, 90);
  assert.equal(overflowing.y, 40);

  const fitting = runMiddleware(state({ placement: "bottom", flip: true }));
  assert.equal(fitting.placement, "bottom");
  assert.equal(fitting.y, 120);
});

test("[§7] flip: fallback placements are tried in order", () => {
  const base = state({
    placement: "bottom-start",
    boundary: { x: 0, y: 0, width: 500, height: 110 },
    reference: { x: 100, y: 70, width: 40, height: 20 },
  });

  const rightFirst = runMiddleware({
    ...base,
    flip: { fallbackPlacements: ["right-start", "left-start"] },
  });
  assert.equal(rightFirst.placement, "right-start");
  assert.equal(rightFirst.x, 140);

  const leftFirst = runMiddleware({
    ...base,
    flip: { fallbackPlacements: ["left-start", "right-start"] },
  });
  assert.equal(leftFirst.placement, "left-start");
  assert.equal(leftFirst.x, 40);
});

test("[§7] flip: bestFit picks the least overflow, initialPlacement keeps the request", () => {
  const cramped = state({
    placement: "bottom",
    boundary: { x: 0, y: 0, width: 100, height: 100 },
    reference: { x: 90, y: 90, width: 10, height: 10 },
    floating: { width: 30, height: 30 },
  });

  const bestFit = runMiddleware({ ...cramped, flip: true });
  assert.equal(bestFit.placement, "top");
  assert.equal(bestFit.x, 80);
  assert.equal(bestFit.y, 60);

  const initial = runMiddleware({ ...cramped, flip: { fallbackStrategy: "initialPlacement" } });
  assert.equal(initial.placement, "bottom");
  assert.equal(initial.x, 80);
  assert.equal(initial.y, 100);
});

test("[§7] shift: clamps on the main axis by default and the placement axis only when enabled", () => {
  const xOverflow = state({
    reference: { x: -40, y: 100, width: 10, height: 10 },
    shift: true,
  });
  const shiftedX = runMiddleware(xOverflow);
  assert.equal(shiftedX.x, 0);
  assert.equal(shiftedX.y, 110);
  assert.deepEqual(shiftedX.shift, { x: 65, y: 0 });

  const yOverflow = state({
    reference: { x: 100, y: 490, width: 40, height: 10 },
    shift: true,
  });
  assert.equal(runMiddleware(yOverflow).y, 500);

  const shiftedY = runMiddleware({ ...yOverflow, shift: { crossAxis: true } });
  assert.equal(shiftedY.y, 470);
  assert.deepEqual(shiftedY.shift, { x: 0, y: -30 });
});

test("[§7] shift: padding shrinks the usable boundary", () => {
  const padded = runMiddleware({
    ...state({
      reference: { x: 100, y: 490, width: 40, height: 10 },
      padding: 10,
    }),
    shift: { crossAxis: true },
  });

  // bottom overflow = 530 - (490 + 10) = 40, so y clamps from 500 to 460.
  assert.equal(padded.y, 460);
  assert.deepEqual(padded.shift, { x: 0, y: -40 });
});

test("[§7] pipeline order: offset feeds flip, and shift runs last", () => {
  const result = runMiddleware(
    state({
      placement: "bottom",
      boundary: { x: 0, y: 0, width: 500, height: 120 },
      reference: { x: -40, y: 70, width: 40, height: 20 },
      offset: 10,
      flip: true,
      shift: true,
    }),
  );

  // Offset makes bottom overflow (90 + 10 + 30 > 120), so flip picks top with
  // the offset applied there too (40 - 10 = 30), then shift clamps x.
  assert.equal(result.placement, "top");
  assert.equal(result.y, 30);
  assert.equal(result.x, 0);
  assert.deepEqual(result.shift, { x: 50, y: 0 });
});
