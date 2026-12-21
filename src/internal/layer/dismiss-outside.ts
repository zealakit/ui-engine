import {
  dispatchDismiss,
  getLayersState,
  getRegionElements,
  isInsideLayer,
  isInsideLayerTarget,
  pruneDisconnectedLayers,
} from "../layers.js";
import { getComposedPath, isPrimaryPointer } from "../pointer.js";
import { reportLayerError } from "../report.js";
import type { OutsidePressPredicate } from "../../types/index.js";

/**
 * Outside-press dismissal: walk the stack from the top down (§4.4).
 *
 * For each layer: if the press is inside its region (own element, `inside`,
 * or any descendant region) the walk stops and that layer stays open. Otherwise
 * the layer receives `"outside-press"`; a `modal` layer then ends the walk. A
 * layer with `outsidePress: false` is skipped but is not a stopping point, so a
 * layer below can still close (E16); a modal layer with `false` does stop (D3).
 *
 * Only `pointerdown` is considered, so starting a selection inside a layer and
 * releasing outside never dismisses it (E6). The engine never prevents default
 * and never releases the layer itself (§4.5, D2).
 *
 * @param event The `pointerdown` event from the shared capture listener.
 */
export function handleOutsidePress(event: PointerEvent): void {
  if (!isPrimaryPointer(event)) {
    return;
  }

  const state = getLayersState();

  // E10: a layer whose element left the DOM must not absorb this press.
  pruneDisconnectedLayers(state);

  const path = getComposedPath(event);
  const target = event.target;

  if (isPageScrollbarPress(event, path, target)) {
    return;
  }

  const stack = [...state.stack];
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const record = stack[index];
    if (record.released) {
      continue;
    }

    // Resolve the region once per layer per event (P3).
    const regions = getRegionElements(record, state);

    // A layer whose element and `inside` sources all resolve to null has no
    // region yet (not mounted). It is skipped rather than treated as "outside"
    // for every press, which would dismiss it before it can appear (D5).
    if (regions.length === 0) {
      continue;
    }

    const inside =
      path.length > 0
        ? isInsideLayer(record, path, state, regions)
        : isInsideLayerTarget(record, target, state, regions);
    if (inside) {
      return;
    }

    const outsidePress = record.options.dismiss.outsidePress;

    if (outsidePress === false) {
      if (record.options.modal) {
        return;
      }
      continue;
    }

    if (typeof outsidePress === "function" && !claimsPress(outsidePress, event)) {
      return;
    }

    dispatchDismiss(record, "outside-press", event);

    if (record.options.modal) {
      return;
    }
  }
}

/**
 * Ask a layer's predicate whether this press is outside it (D16).
 *
 * A throwing predicate must not break the walk, so the error is reported and the
 * press is treated as outside — the default behaviour.
 */
function claimsPress(predicate: OutsidePressPredicate, event: PointerEvent): boolean {
  try {
    return predicate(event) !== false;
  } catch (error) {
    reportLayerError(error);
    return true;
  }
}

/**
 * E7: a press on the page scrollbar is not an outside press.
 *
 * The scrollbar sits outside `clientWidth`/`clientHeight` of the root element.
 * A press there has the root element itself as its target, or a target whose
 * path never enters `body`. Scrollbar widths are read once per event (P3) and
 * before any `onDismiss` call, so the hot path reads layout once and only then
 * writes.
 *
 * Known gap: left-side scrollbars on RTL pages (plan 10 verifies in real
 * browsers).
 */
function isPageScrollbarPress(
  event: PointerEvent,
  path: readonly EventTarget[],
  target: EventTarget | null,
): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  const root = document.documentElement as HTMLElement | null;
  if (root === null) {
    return false;
  }

  const clientWidth = root.clientWidth;
  const clientHeight = root.clientHeight;

  if (event.clientX < clientWidth && event.clientY < clientHeight) {
    return false;
  }

  if (target === root) {
    return true;
  }

  const body = document.body as HTMLElement | null;
  if (body === null) {
    return true;
  }

  const node = target as Node | null;
  if (node !== null && typeof node.nodeType === "number" && body.contains(node)) {
    return false;
  }

  return !path.some((entry) => {
    const candidate = entry as Node;
    return typeof candidate.nodeType === "number" && body.contains(candidate);
  });
}
