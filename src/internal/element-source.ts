import type { ElementSource } from "../types/index.js";

/**
 * Resolve an element or an element getter to its current value.
 *
 * Never throws: a missing source, or a getter that returns `null`, resolves to
 * `null` so callers can skip DOM work instead of branching.
 *
 * @param source An element, a nullable element, or a getter.
 */
export function resolveElement<T extends Element>(
  source: ElementSource<T> | null | undefined,
): T | null {
  if (source === null || source === undefined) {
    return null;
  }
  return typeof source === "function" ? source() : source;
}

/**
 * Whether an element is currently attached to its document.
 *
 * Detached elements still report a rect but cannot be positioned, focused, or
 * observed meaningfully.
 *
 * @param element The element to check; `null` is not connected.
 */
export function isConnected(element: Element | null | undefined): boolean {
  return element?.isConnected === true;
}
