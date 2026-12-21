import type { RovingDirection } from "./roving-focus.js";

/** Resolve horizontal arrow direction from an explicit setting or computed CSS `direction`. */
export function isRtl(
  element: HTMLElement | null | undefined,
  direction: RovingDirection,
): boolean {
  if (direction === "rtl") return true;
  if (direction === "ltr" || !element) return false;
  if (typeof getComputedStyle === "function") {
    return getComputedStyle(element).direction === "rtl";
  }
  return false;
}
