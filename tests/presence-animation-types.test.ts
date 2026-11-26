import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  AnimationEasing,
  AnimationTiming,
  AnimationTimingFunction,
  ResolvedAnimationTiming,
} from "../dist/presence/index.js";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** The declarations the three components kept before E37, copied as they were. */
type OldTimingFunction = "ease-in-out" | "linear";
type OldEasing = OldTimingFunction | "ease" | "ease-in" | "ease-out" | (string & {});
type OldTiming = { enabled?: boolean; duration?: number; delay?: number; easing?: OldEasing };
type OldResolved = { enabled: boolean; duration: number; delay: number; easing: OldEasing };

const same: [
  Equal<AnimationTimingFunction, OldTimingFunction>,
  Equal<AnimationEasing, OldEasing>,
  Equal<AnimationTiming, OldTiming>,
  Equal<ResolvedAnimationTiming, OldResolved>,
] = [true, true, true, true];

test("[E37] the shared animation types equal the copies the components kept", () => {
  assert.deepEqual(same, [true, true, true, true]);
});
