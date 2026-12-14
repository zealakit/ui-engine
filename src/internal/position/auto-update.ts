import type { Cleanup } from "../../types/index.js";
import type { PositionReference, VirtualReference } from "./types.js";

/**
 * Options for {@link autoUpdate}, matching `@floating-ui/dom`'s names and
 * defaults.
 */
export type AutoUpdateOptions = {
  /** Update when any scrollable ancestor scrolls. Defaults to `true`. */
  ancestorScroll?: boolean;
  /** Update when the window (or visual viewport) resizes. Defaults to `true`. */
  ancestorResize?: boolean;
  /** Update when the reference or floating element resizes. Defaults to `true`. */
  elementResize?: boolean;
  /** Watch for layout shifts of the reference. Defaults to `true`. */
  layoutShift?: boolean;
  /** Poll the reference rect every frame and update on change. Defaults to `false`. */
  animationFrame?: boolean;
  /** Run `update` synchronously on setup. Defaults to `true`. */
  immediate?: boolean;
};

type AnimationFrameHandle =
  | { kind: "raf"; id: number }
  | { kind: "timeout"; id: ReturnType<typeof setTimeout> };

function cancelScheduledFrame(handle: AnimationFrameHandle): void {
  if (handle.kind === "raf") {
    if (typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(handle.id);
    }
  } else {
    clearTimeout(handle.id);
  }
}

type RectLike = { x: number; y: number; width: number; height: number };

function sameRect(left: RectLike, right: RectLike): boolean {
  return (
    left.x === right.x &&
    left.y === right.y &&
    left.width === right.width &&
    left.height === right.height
  );
}

/**
 * Re-run a position update when the reference or floating element moves.
 *
 * Per-instance listeners and observers (D20); utilities are stateless (spec
 * §7), so this never uses the kernel listener hub. Updates are coalesced into
 * one call per animation frame, and the callback runs once immediately.
 *
 * A no-op cleanup is returned without a `window` (SSR). Cleanup is idempotent
 * and removes every listener/observer and cancels the pending frame (P1/P4).
 *
 * Scroll is watched with one capture listener on the anchor's window; only
 * scrolls of the reference/floating subtree, the document, or the window itself
 * schedule an update. For a virtual reference, "the reference subtree" is its
 * `contextElement` (the editor or field the caret sits in), so a scrolled
 * ancestor still follows it, and that element's own window is the one watched
 * when it lives in a same-origin iframe (AUD-POS-1).
 * `visualViewport` `scroll` and `resize` are watched too (pinch-zoom pan, iOS
 * keyboard). Layout shifts use an `IntersectionObserver` with fine-grained
 * thresholds and a root margin reduced to the reference rect; the observer is
 * rebuilt after each shift so its margin tracks the new position, and it is only
 * created for an element reference (a virtual rect has nothing to observe).
 *
 * @param reference The anchor element or virtual reference.
 * @param floating The floating element.
 * @param update Called after measurement changes; keep it cheap.
 * @param options Which changes to watch.
 * @returns Cleanup that stops watching.
 *
 * @example
 * const stop = autoUpdate(reference, floating, () => {
 *   const result = computePosition(reference, floating, { placement: "bottom" });
 *   Object.assign(floating.style, { left: `${result.x}px`, top: `${result.y}px` });
 * });
 * stop();
 */
export function autoUpdate(
  reference: PositionReference,
  floating: HTMLElement,
  update: () => void,
  options: AutoUpdateOptions = {},
): Cleanup {
  if (typeof window === "undefined") {
    return () => {};
  }

  const ancestorScroll = options.ancestorScroll ?? true;
  const ancestorResize = options.ancestorResize ?? true;
  const elementResize = options.elementResize ?? true;
  const layoutShift = options.layoutShift ?? true;
  const animationFrame = options.animationFrame ?? false;

  const cleanups: Cleanup[] = [];
  let frame: AnimationFrameHandle | null = null;
  let destroyed = false;

  const run = (): void => {
    frame = null;
    if (!destroyed) {
      update();
    }
  };

  const schedule = (): void => {
    if (destroyed || frame !== null) {
      return;
    }
    frame =
      typeof requestAnimationFrame === "function"
        ? { kind: "raf", id: requestAnimationFrame(run) }
        : { kind: "timeout", id: setTimeout(run, 0) };
  };

  const cancelFrame = (): void => {
    if (frame === null) {
      return;
    }
    cancelScheduledFrame(frame);
    frame = null;
  };

  // Immediate first update unless caller already positioned synchronously.
  if (options.immediate !== false) {
    update();
  }

  const referenceElement =
    typeof (reference as Node).nodeType === "number" && (reference as Node).nodeType === 1
      ? (reference as Element)
      : null;
  // A virtual reference (caret, selection, pointer) has no element of its own;
  // its `contextElement` is what scrolls and resizes around it (A.1).
  const anchor = referenceElement ?? (reference as VirtualReference).contextElement ?? null;

  // AUD-POS-1: follow the window that owns the anchor. When a virtual reference's
  // context element sits in a same-origin iframe, scroll and resize happen in
  // that iframe's window, not in the page that called `autoUpdate`.
  const ownerDocument = (anchor ?? floating).ownerDocument ?? document;
  const view: Window = ownerDocument.defaultView ?? window;

  if (ancestorScroll) {
    const onScroll = (event: Event): void => {
      const target = event.target as Node | null;
      if (target === null) {
        return;
      }
      // A page scroll reaches a capture listener on `window` with the document
      // as its target, and a synthetic/dispatched scroll arrives with `window`
      // itself as the target. Both mean "the page moved" (floating-ui parity).
      if (target === ownerDocument || (target as unknown) === view) {
        schedule();
        return;
      }
      if (target.nodeType !== 1) {
        return;
      }
      const element = target as Element;
      if (element.contains(floating) || (anchor !== null && element.contains(anchor))) {
        schedule();
      }
    };

    view.addEventListener("scroll", onScroll, { passive: true, capture: true });
    cleanups.push(() => view.removeEventListener("scroll", onScroll, { capture: true }));
  }

  if (ancestorResize) {
    view.addEventListener("resize", schedule);
    cleanups.push(() => view.removeEventListener("resize", schedule));

    const visualViewport = view.visualViewport;
    if (visualViewport) {
      visualViewport.addEventListener("resize", schedule);
      visualViewport.addEventListener("scroll", schedule);
      cleanups.push(() => {
        visualViewport.removeEventListener("resize", schedule);
        visualViewport.removeEventListener("scroll", schedule);
      });
    }
  }

  if (elementResize && typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(schedule);
    observer.observe(floating);
    if (anchor !== null) {
      observer.observe(anchor);
    }
    cleanups.push(() => observer.disconnect());
  }

  if (layoutShift && typeof IntersectionObserver === "function" && referenceElement !== null) {
    // Fine-grained thresholds plus a root margin around the reference make the
    // observer fire for movement without scroll/resize. Rebuild it after every
    // shift so the margin follows the reference (floating-ui's approach).
    const thresholds = Array.from({ length: 11 }, (_, index) => index / 10);
    const reference = referenceElement;
    let layoutObserver: IntersectionObserver | null = null;

    const observeLayoutShift = (): void => {
      if (destroyed) {
        return;
      }

      const rect = reference.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        if (typeof ResizeObserver === "function") {
          const zeroObserver = new ResizeObserver(() => {
            if (destroyed) {
              zeroObserver.disconnect();
              return;
            }
            const nextRect = reference.getBoundingClientRect();
            if (nextRect.width > 0 && nextRect.height > 0) {
              zeroObserver.disconnect();
              if (layoutObserver === (zeroObserver as unknown as IntersectionObserver)) {
                layoutObserver = null;
              }
              schedule();
              observeLayoutShift();
            }
          });
          layoutObserver = zeroObserver as unknown as IntersectionObserver;
          zeroObserver.observe(reference);
        }
        return;
      }

      const root = reference.ownerDocument.documentElement;
      const rootMargin = `${Math.floor(-rect.top)}px ${Math.floor(
        -(root.clientWidth - rect.right),
      )}px ${Math.floor(-(root.clientHeight - rect.bottom))}px ${Math.floor(-rect.left)}px`;

      let firstCallback = true;
      const observer: IntersectionObserver = new IntersectionObserver(
        () => {
          if (destroyed) {
            return;
          }
          if (firstCallback) {
            firstCallback = false;
            if (sameRect(reference.getBoundingClientRect(), rect)) {
              return;
            }
          }
          observer.disconnect();
          if (layoutObserver === observer) {
            layoutObserver = null;
          }
          schedule();
          observeLayoutShift();
        },
        { threshold: thresholds, rootMargin },
      );
      layoutObserver = observer;
      observer.observe(reference);
    };

    observeLayoutShift();
    cleanups.push(() => {
      layoutObserver?.disconnect();
      layoutObserver = null;
    });
  }

  if (animationFrame && (referenceElement !== null || options.animationFrame === true)) {
    let previous: RectLike | null = null;
    let raf: AnimationFrameHandle | null = null;

    let schedulePoll = (): void => {};

    const poll = (): void => {
      raf = null;
      if (destroyed) {
        return;
      }
      const rect = (referenceElement ?? reference).getBoundingClientRect();
      if (previous === null || !sameRect(previous, rect)) {
        previous = rect;
        update();
      }
      schedulePoll();
    };

    schedulePoll = (): void => {
      raf =
        typeof requestAnimationFrame === "function"
          ? { kind: "raf", id: requestAnimationFrame(poll) }
          : { kind: "timeout", id: setTimeout(poll, 16) };
    };

    schedulePoll();

    cleanups.push(() => {
      if (raf === null) {
        return;
      }
      cancelScheduledFrame(raf);
      raf = null;
    });
  }

  return () => {
    if (destroyed) {
      return;
    }
    destroyed = true;
    cancelFrame();
    for (const cleanup of cleanups) {
      cleanup();
    }
    cleanups.length = 0;
  };
}
