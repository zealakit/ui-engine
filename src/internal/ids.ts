import { getGlobalState } from "./global-state.js";

type IdState = {
  next: number;
};

function isIdState(state: IdState): boolean {
  return (
    Number.isSafeInteger(state.next) && state.next >= 1 && state.next < Number.MAX_SAFE_INTEGER
  );
}

let ssrNextId = 1;

/**
 * Allocate the next page-unique id with the `zealakit-` prefix.
 *
 * Internal counterpart of `createId` so that kernel modules (layers, focus
 * scopes) can allocate ids without importing the public `id/` subpath, which
 * `check-source` forbids. When `document` exists, the counter lives in
 * page-global `ids` state so every copy of the engine on the page shares one
 * sequence; during SSR (`document` undefined), a local counter is used so
 * `globalThis` is never mutated across server requests.
 *
 * @param prefix Optional label inserted before the number, e.g. `"layer"`.
 * @returns `"zealakit-<prefix>-<n>"`, or `"zealakit-<n>"` without a prefix.
 */
export function nextId(prefix?: string): string {
  let id: number;
  if (typeof document === "undefined") {
    id = ssrNextId;
    ssrNextId += 1;
  } else {
    const state = getGlobalState<IdState>("ids", () => ({ next: ssrNextId }), isIdState);
    id = state.next;
    state.next += 1;
  }

  const label = prefix?.trim();
  return label ? `zealakit-${label}-${id}` : `zealakit-${id}`;
}
