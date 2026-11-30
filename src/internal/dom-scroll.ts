/**
 * Find the nearest scrollable ancestor of `element`, or `null`.
 *
 * Shared internal DOM helper so `/drag` stays isolated from `/position` (§2.3).
 */
export function scrollParent(element: Element | null): HTMLElement | null {
  let node = element?.parentElement ?? null;
  while (node) {
    const view = node.ownerDocument?.defaultView;
    const style = view?.getComputedStyle(node);
    if (style && /(auto|scroll)/.test(`${style.overflowY} ${style.overflowX}`)) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}
