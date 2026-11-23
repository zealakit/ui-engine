import { getGlobalState } from "../internal/index.js";

type IdState = {
  next: number;
};

function isIdState(state: IdState): boolean {
  return Number.isInteger(state.next) && state.next >= 1;
}

/**
 * Create a page-unique id with the `zealakit-` prefix.
 *
 * The counter lives in page-global state, so every copy of the engine on the
 * page shares one sequence. A state written by another copy is only reused when
 * its counter is a positive integer; anything else is replaced so ids never
 * become `NaN`. The counter is intentionally not reset by `createId` itself and
 * is not coordinated across server and client renders: ids are stable within
 * one page lifetime, not matched between SSR and CSR.
 *
 * @param prefix Optional label inserted before the number, e.g. `"layer"`.
 * @returns `"zealakit-<prefix>-<n>"`, or `"zealakit-<n>"` without a prefix.
 *
 * @example
 * createId("layer"); // "zealakit-layer-1"
 * createId(); // "zealakit-2"
 */
export function createId(prefix?: string): string {
  const state = getGlobalState<IdState>("ids", () => ({ next: 1 }), isIdState);
  const id = state.next;
  state.next += 1;

  const label = prefix?.trim();
  return label ? `zealakit-${label}-${id}` : `zealakit-${id}`;
}
