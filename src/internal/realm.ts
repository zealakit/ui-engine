/**
 * Cross-realm type guards.
 *
 * `instanceof` fails for objects and DOM nodes created in another realm (such
 * as a same-origin `<iframe>`), and for `Promise`s from another realm or
 * thenable implementations. These structural checks work across realms.
 */

/** Cross-realm `Node` check. */
export function isNode(value: unknown): value is Node {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Partial<Node>).nodeType === "number"
  );
}

/** Cross-realm `Element` check (`nodeType === 1`). */
export function isElement(value: unknown): value is Element {
  return typeof value === "object" && value !== null && (value as Partial<Node>).nodeType === 1;
}

/** Cross-realm `HTMLElement` check. */
export function isHtmlElement(value: unknown): value is HTMLElement {
  return (
    isElement(value) &&
    typeof (value as Partial<HTMLElement>).style === "object" &&
    (value as Partial<HTMLElement>).style !== null
  );
}

/** Cross-realm `Map` check. */
export function isMap(value: unknown): value is Map<unknown, unknown> {
  if (Object.prototype.toString.call(value) !== "[object Map]") {
    return false;
  }
  const candidate = value as Partial<Map<unknown, unknown>>;
  return (
    typeof candidate.get === "function" &&
    typeof candidate.set === "function" &&
    typeof candidate.values === "function"
  );
}

/** Cross-realm `WeakMap` check. */
export function isWeakMap(value: unknown): value is WeakMap<object, unknown> {
  if (Object.prototype.toString.call(value) !== "[object WeakMap]") {
    return false;
  }
  const candidate = value as Partial<WeakMap<object, unknown>>;
  return (
    typeof candidate.get === "function" &&
    typeof candidate.set === "function" &&
    typeof candidate.has === "function"
  );
}

/** Cross-realm thenable / `Promise` check. */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Partial<PromiseLike<unknown>>).then === "function"
  );
}
