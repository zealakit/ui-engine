import type { Coords, PositionBoundary, PositionReference, Rect } from "./types.js";
import { isHtmlElement } from "../realm.js";

/**
 * DOM measurement for `/position`.
 *
 * Every function here only reads: rects, scroll offsets, borders, computed
 * style, and `offsetParent`. Callers batch the reads (measure once) and write
 * styles afterwards. Nothing in this module touches page-global state or adds
 * listeners (P1/P3 spirit).
 */

function rectOfElement(element: Element): Rect {
  const rect = element.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/**
 * Measure a reference, element or virtual.
 *
 * Virtual references (`getBoundingClientRect` only) are how context menus
 * anchor to a cursor position.
 *
 * @param reference The element or virtual reference.
 * @returns The viewport rect.
 */
export function getReferenceRect(reference: PositionReference): Rect {
  const rect = reference.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/**
 * Measure the floating element.
 *
 * Uses `getBoundingClientRect()` like `@floating-ui/dom`, so CSS transforms
 * affect the size (an element scaled while animating measures scaled). This
 * keeps parity with the library being replaced.
 *
 * @param floating The floating element.
 * @returns The viewport rect.
 */
export function getFloatingRect(floating: HTMLElement): Rect {
  return rectOfElement(floating);
}

/**
 * Whether the floating element's writing direction is RTL.
 *
 * @param element The floating (or container) element.
 */
export function isRtl(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  return view?.getComputedStyle(element).direction === "rtl";
}

/** `offsetParent` names these even when static, though they then contain no absolute child. */
const STATIC_OFFSET_PARENTS = new Set(["body", "td", "th", "table"]);

/**
 * The element an absolutely positioned floating element is positioned against.
 *
 * `offsetParent` is not always that element: it names a static `body`, `td`, `th` or `table`.
 * Those are skipped, up to the document element, which stands for the initial containing block
 * when it is not positioned itself. Every other `offsetParent` is trusted.
 *
 * @param floating The floating element.
 * @returns The containing element, or `null` when the document is unavailable.
 */
export function getOffsetParent(floating: HTMLElement): Element | null {
  const root = floating.ownerDocument?.documentElement ?? null;
  // happy-dom can report `undefined`; treat anything missing as "no parent".
  let parent = floating.offsetParent as HTMLElement | null | undefined;
  while (parent && parent !== root) {
    if (!STATIC_OFFSET_PARENTS.has(parent.tagName.toLowerCase()) || containsAbsolute(parent)) {
      return parent;
    }
    // A static body ends the `offsetParent` chain: only the document element is left.
    parent = parent.offsetParent as HTMLElement | null | undefined;
  }
  return root;
}

/** Whether `element` is the containing block of its `position: absolute` descendants. */
function containsAbsolute(element: Element): boolean {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  if (!style) {
    return false;
  }
  const positioned = Boolean(style.position) && style.position !== "static";
  const moved = [style.translate, style.rotate, style.scale].some(
    (value) => Boolean(value) && value !== "none",
  );
  return positioned || moved || createsFixedContainingBlock(style);
}

const CONTAINING_BLOCK_PROPERTIES = {
  transform: "none",
  perspective: "none",
  filter: "none",
  backdropFilter: "none",
  containerType: "normal",
} as const;

function createsFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  if (
    (Boolean(style.transform) && style.transform !== CONTAINING_BLOCK_PROPERTIES.transform) ||
    (Boolean(style.perspective) && style.perspective !== CONTAINING_BLOCK_PROPERTIES.perspective) ||
    (Boolean(style.filter) && style.filter !== CONTAINING_BLOCK_PROPERTIES.filter) ||
    (Boolean(style.backdropFilter) &&
      style.backdropFilter !== CONTAINING_BLOCK_PROPERTIES.backdropFilter)
  ) {
    return true;
  }

  if (
    Boolean(style.containerType) &&
    style.containerType !== CONTAINING_BLOCK_PROPERTIES.containerType
  ) {
    return true;
  }

  if (style.contain && /\b(paint|layout|strict|content)\b/.test(style.contain)) {
    return true;
  }

  return /transform|perspective|filter/.test(style.willChange ?? "");
}

/**
 * The viewport rect, preferring the visual viewport (pinch-zoom aware).
 *
 * @param view The window to measure.
 */
export function getViewportRect(view: Window): Rect {
  const visual = view.visualViewport;
  if (visual) {
    return {
      x: visual.offsetLeft,
      y: visual.offsetTop,
      width: visual.width,
      height: visual.height,
    };
  }

  return { x: 0, y: 0, width: view.innerWidth, height: view.innerHeight };
}

function intersectRect(left: Rect, right: Rect): Rect {
  const x = Math.max(left.x, right.x);
  const y = Math.max(left.y, right.y);
  const rightEdge = Math.min(left.x + left.width, right.x + right.width);
  const bottomEdge = Math.min(left.y + left.height, right.y + right.height);

  return {
    x,
    y,
    width: Math.max(0, rightEdge - x),
    height: Math.max(0, bottomEdge - y),
  };
}

function scrollOf(space: Element): Coords {
  // The document element's scroll is the page scroll, which its own rect already includes.
  if (space === space.ownerDocument.documentElement) {
    return { x: 0, y: 0 };
  }
  const element = space as HTMLElement;
  return { x: element.scrollLeft, y: element.scrollTop };
}

/**
 * Create a reusable coordinate converter for `space` so `computePosition`
 * measures `space` geometry and `scale` at most once per frame.
 */
export function createSpaceConverter(
  strategy: "absolute" | "fixed",
  space: Element | null,
): (rect: Rect) => Rect {
  if (space === null) {
    return (rect) => rect;
  }
  if (strategy === "absolute") {
    if (space === space.ownerDocument.documentElement && !containsAbsolute(space)) {
      const view = space.ownerDocument.defaultView;
      const sx = view?.scrollX ?? 0;
      const sy = view?.scrollY ?? 0;
      return (rect) => ({
        x: rect.x + sx,
        y: rect.y + sy,
        width: rect.width,
        height: rect.height,
      });
    }
    const spaceRect = rectOfElement(space);
    const scroll = scrollOf(space);
    const element = space as HTMLElement;
    const scale = getScale(space, spaceRect);
    const clientLeft = element.clientLeft ?? 0;
    const clientTop = element.clientTop ?? 0;
    return (rect) => ({
      x: (rect.x - spaceRect.x) / scale.x - clientLeft + scroll.x,
      y: (rect.y - spaceRect.y) / scale.y - clientTop + scroll.y,
      width: rect.width / scale.x,
      height: rect.height / scale.y,
    });
  }
  const blockRect = rectOfElement(space);
  const element = space as HTMLElement;
  const scale = getScale(space, blockRect);
  const clientLeft = element.clientLeft ?? 0;
  const clientTop = element.clientTop ?? 0;
  return (rect) => ({
    x: (rect.x - blockRect.x) / scale.x - clientLeft,
    y: (rect.y - blockRect.y) / scale.y - clientTop,
    width: rect.width / scale.x,
    height: rect.height / scale.y,
  });
}

/**
 * The collision boundary: viewport intersected with clipping ancestors.
 *
 * An ancestor clips when its computed `overflow` is not `visible`. A boundary
 * element uses its own rect instead. Padding is a middleware concern (part 2).
 *
 * @param floating The floating element (clipping ancestors are above it).
 * @param boundary Boundary mode or an explicit element.
 */
export function getClippingRect(
  floating: Element,
  boundary: PositionBoundary = "clippingAncestors",
): Rect {
  const doc = floating.ownerDocument;
  const view = doc.defaultView;
  const viewport = view ? getViewportRect(view) : { x: 0, y: 0, width: 0, height: 0 };

  if (typeof boundary !== "string") {
    return intersectRect(viewport, rectOfElement(boundary));
  }
  if (boundary === "viewport") {
    return viewport;
  }

  let rect = viewport;
  let node: Element | null = floating.parentElement;

  while (node !== null) {
    if (node !== doc.body && node !== doc.documentElement) {
      const style = view?.getComputedStyle(node);
      if (style && style.overflow !== "visible" && style.overflow !== "") {
        rect = intersectRect(rect, rectOfElement(node));
      }
    }

    if (node.parentElement === null) {
      const root = node.getRootNode();
      node = "host" in root ? (root as ShadowRoot).host : null;
    } else {
      node = node.parentElement;
    }
  }

  return rect;
}

/**
 * Resolve both the clipping boundary and (for `fixed`) the containing block in
 * a single DOM/shadow ancestor walk with one `getComputedStyle` call per node.
 */
export function resolvePositionGeometry(
  floating: HTMLElement,
  strategy: "absolute" | "fixed",
  boundary: PositionBoundary = "clippingAncestors",
): { boundaryViewport: Rect; space: Element | null } {
  const doc = floating.ownerDocument;
  const view = doc.defaultView;
  const viewport = view ? getViewportRect(view) : { x: 0, y: 0, width: 0, height: 0 };

  if (strategy === "absolute") {
    return {
      boundaryViewport: getClippingRect(floating, boundary),
      space: getOffsetParent(floating),
    };
  }

  let rect =
    typeof boundary !== "string" ? intersectRect(viewport, rectOfElement(boundary)) : viewport;
  const needClipping = boundary === "clippingAncestors";
  let containingBlock: Element | null = null;
  let node: Element | null = floating.parentElement;

  while (node !== null) {
    const style = view?.getComputedStyle(node);
    if (style) {
      if (
        needClipping &&
        node !== doc.body &&
        node !== doc.documentElement &&
        style.overflow !== "visible" &&
        style.overflow !== ""
      ) {
        rect = intersectRect(rect, rectOfElement(node));
      }
      if (containingBlock === null && createsFixedContainingBlock(style)) {
        containingBlock = node;
      }
    }

    if (node.parentElement === null) {
      const root = node.getRootNode();
      node = "host" in root ? (root as ShadowRoot).host : null;
    } else {
      node = node.parentElement;
    }
  }

  return { boundaryViewport: rect, space: containingBlock };
}

/**
 * The visual scale applied by `transform` or CSS `zoom` on an ancestor
 * (AUD-POS-3).
 *
 * An absolutely positioned element's `left`/`top` are written in the offset
 * parent's **untransformed** coordinate space, but every measurement
 * (`getBoundingClientRect`) is in visual space. Dividing the final coordinates
 * by this scale is what `@floating-ui/dom` does, and it keeps a floating element
 * aligned when a dashboard widget or a split pane is scaled down.
 *
 * @param element The offset parent, or `null` for the viewport.
 * @returns The scale factor per axis; `1` when unmeasurable.
 */
export function getScale(element: Element | null, measuredRect?: Rect): { x: number; y: number } {
  if (element === null || !isHtmlElement(element) || typeof element.offsetWidth !== "number") {
    return { x: 1, y: 1 };
  }
  const rect = measuredRect ?? element.getBoundingClientRect();
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  return {
    x: width === 0 || rect.width === 0 ? 1 : rect.width / width,
    y: height === 0 || rect.height === 0 ? 1 : rect.height / height,
  };
}
