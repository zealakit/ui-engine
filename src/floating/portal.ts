import { composedContains } from "../internal/composed.js";
import { resolveElement } from "../internal/element-source.js";
import { getLayersState } from "../internal/layers.js";
import { isElement } from "../internal/realm.js";
import type { PositionReference } from "../internal/position/types.js";

/** The element a reference stands for: itself, or the `contextElement` of a virtual reference. */
export function anchorElement(anchor: PositionReference): Element | null {
  if (isElement(anchor)) return anchor;
  return anchor.contextElement ?? null;
}

/**
 * Where a floating panel anchored to `anchor` goes when its portal is `"auto"` (rule F11): the
 * content element of the innermost open modal layer that contains the anchor, else
 * `document.body`. A framework that renders the panel itself renders it into this element and
 * passes `portal: null` to `createFloating`, so no rendered node is moved behind its back.
 *
 * Read it when the panel is about to open: the answer changes as modal layers open and close.
 *
 * @param anchor The anchor element or virtual reference.
 * @returns The target element, or `null` without a document (server rendering).
 *
 * @example
 * const target = resolvePortalTarget(trigger);
 * if (target) renderInto(target, panel);
 * const floating = createFloating({ anchor: trigger, floating: panel, portal: null });
 */
export function resolvePortalTarget(anchor: PositionReference): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const origin = anchorElement(anchor);
  const stack = getLayersState().stack;
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const record = stack[index];
    if (!record || record.released || !record.options.modal) continue;
    const content = resolveElement(record.options.element);
    if (!content) continue;
    if (origin === null || composedContains(content, origin)) return content as HTMLElement;
  }
  return document.body;
}
