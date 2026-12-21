import { createFocusScope } from "../internal/focus/create-focus-scope.js";
import { composedContains } from "../internal/composed.js";
import { focusElement, getDeepActiveElement } from "../internal/focus/focusable.js";
import { resolveElement } from "../internal/element-source.js";
import { autoUpdate, computePosition } from "../internal/position/index.js";
import { waitForExit } from "../internal/presence/index.js";
import { createLayer } from "../internal/layer/create-layer.js";
import { isHtmlElement } from "../internal/realm.js";
import type { DismissReason, LayerHandle } from "../types/index.js";
import { anchorElement, resolvePortalTarget } from "./portal.js";
import type {
  FloatingCloseReason,
  FloatingHandle,
  FloatingOptions,
  FloatingSession,
} from "./types.js";

const DEFAULT_OFFSET = 4;

const floatingLayers = new WeakMap<FloatingHandle, () => LayerHandle | null>();

function resolveParentLayer(
  parent: FloatingHandle | LayerHandle | null | undefined,
): LayerHandle | null {
  if (!parent) return null;
  const fromFloating = floatingLayers.get(parent as FloatingHandle);
  if (fromFloating) return fromFloating();
  if ("id" in parent && "release" in parent) return parent;
  return null;
}

/**
 * Create a floating panel: positioned beside an anchor, moved into the right portal target,
 * dismissed by Escape and outside press through one non-modal layer, and closed after its exit
 * animation (`00-E3`, rules F1–F10). Nothing is listening until `open()` (F1).
 *
 * @param initial The anchor, the panel and the policy.
 * @returns A handle to open, close, update and destroy the panel.
 *
 * @example
 * const floating = createFloating({
 *   anchor: field,
 *   floating: panel,
 *   placement: "bottom-start",
 *   onOpenChange: (open, reason) => setExpanded(open, reason),
 * });
 * floating.open();
 * await floating.close();
 */
export function createFloating(initial: FloatingOptions): FloatingHandle {
  let options: FloatingOptions = initial;
  let open = false;
  let destroyed = false;
  // The pending exit of the last close. `close()` on a panel already closing returns it.
  let exiting: Promise<void> | null = null;
  let generation = 0;
  const session: FloatingSession = {
    layer: null,
    scope: null,
    stopUpdate: null,
    origin: null,
    returnFocus: null,
  };

  const panelOf = (): HTMLElement | null => resolveElement(options.floating);

  // Layers type `inside` as HTMLElement; SVG anchors are passed through as the same objects.
  const insideList = (): HTMLElement[] => {
    const elements: HTMLElement[] = [];
    const anchorEl = anchorElement(options.anchor);
    if (anchorEl) elements.push(anchorEl as HTMLElement);
    for (const source of options.inside ?? []) {
      const element = resolveElement(source);
      if (element) elements.push(element as HTMLElement);
    }
    return elements;
  };

  const reposition = (): void => {
    const panel = panelOf();
    if (!panel) return;
    const result = computePosition(options.anchor, panel, {
      placement: options.placement ?? "bottom-start",
      offset: options.offset ?? DEFAULT_OFFSET,
      flip: options.flip ?? true,
      shift: options.shift ?? true,
      strategy: options.strategy ?? "fixed",
    });
    const style = panel.style;
    style.setProperty("left", `${result.x}px`);
    style.setProperty("top", `${result.y}px`);
    const [side = "bottom", align = "center"] = result.placement.split("-");
    panel.dataset["side"] = side;
    panel.dataset["align"] = align;
  };

  const moveIntoPortal = (panel: HTMLElement): void => {
    const portal = options.portal === undefined ? "auto" : options.portal;
    if (portal === null) return;
    const target = portal === "auto" ? resolvePortalTarget(options.anchor) : portal;
    if (!target || panel.parentNode === target) return;
    if (session.origin === null && panel.parentNode !== null) {
      session.origin = { parent: panel.parentNode, next: panel.nextSibling };
    }
    target.appendChild(panel);
  };

  const restoreOrigin = (panel: HTMLElement): void => {
    const origin = session.origin;
    session.origin = null;
    if (!origin) return;
    if (origin.next && origin.next.parentNode === origin.parent) {
      origin.parent.insertBefore(panel, origin.next);
    } else {
      origin.parent.appendChild(panel);
    }
  };

  const release = (): void => {
    session.scope?.deactivate();
    session.scope = null;
    session.layer?.release();
    session.layer = null;
    session.stopUpdate?.();
    session.stopUpdate = null;
  };

  const closeWith = (reason: FloatingCloseReason): Promise<void> => {
    if (!open) return exiting ?? Promise.resolve();
    open = false;
    generation += 1;
    const myGeneration = generation;
    const panel = panelOf();
    const restore = options.restoreFocus ?? false;
    const active = getDeepActiveElement();
    const focusWasInside = panel !== null && active !== null && composedContains(panel, active);
    release();
    // The exit promise exists before any app code runs, so `close()` called from
    // `onOpenChange` waits for this exit. The wait itself starts after the callback,
    // which is where the package starts its exit animation.
    let done = (): void => {};
    const exit = new Promise<void>((resolve) => {
      done = resolve;
    });
    exiting = exit;
    // `open()` or `destroy()` since this close.
    const superseded = (): boolean => myGeneration !== generation;
    const finish = (): void => {
      if (exiting === exit) exiting = null;
      if (!superseded() && panel) restoreOrigin(panel);
      done();
    };
    try {
      options.onOpenChange?.(false, reason);
    } finally {
      if (superseded()) {
        finish();
      } else {
        if (restore !== false && (focusWasInside || reason === "escape-key")) {
          const target = restore === true ? session.returnFocus : (resolveElement(restore) ?? null);
          focusElement(target);
        }
        session.returnFocus = null;
        void (panel ? waitForExit(panel) : Promise.resolve()).then(finish);
      }
    }
    return exit;
  };

  const dismissFromLayer = (reason: DismissReason): void => {
    if (reason === "escape-key" || reason === "outside-press" || reason === "focus-outside") {
      void closeWith(reason);
    } else {
      void closeWith("parent-dismissed");
    }
  };

  const handle: FloatingHandle = {
    get isOpen() {
      return open;
    },
    open(): void {
      if (destroyed || open) return;
      const panel = panelOf();
      if (!panel) return;
      open = true;
      generation += 1;
      const focusBefore = getDeepActiveElement();
      session.returnFocus = isHtmlElement(focusBefore) ? focusBefore : null;
      moveIntoPortal(panel);
      const dismiss = options.dismiss ?? {};
      session.layer = createLayer({
        element: panel,
        parent: resolveParentLayer(options.parent),
        inside: insideList(),
        modal: false,
        dismiss: {
          escapeKey: dismiss.escapeKey ?? true,
          outsidePress: dismiss.outsidePress ?? true,
        },
        onDismiss: dismissFromLayer,
      });
      if (options.trapFocus) {
        session.scope = createFocusScope({
          container: panel,
          trap: true,
          initialFocus: "none",
          returnFocus: false,
          layer: session.layer,
        });
        session.scope.activate();
      }
      reposition();
      session.stopUpdate = autoUpdate(options.anchor, panel, reposition, { immediate: false });
      options.onOpenChange?.(true);
    },
    close(): Promise<void> {
      return closeWith("programmatic");
    },
    setOptions(patch: Partial<FloatingOptions>): void {
      const prevAnchor = options.anchor;
      const prevFloating = options.floating;
      options = { ...options, ...patch };
      if (!open) return;
      const dismiss = options.dismiss ?? {};
      session.layer?.update({
        inside: insideList(),
        ...(patch.parent !== undefined ? { parent: resolveParentLayer(options.parent) } : {}),
        ...(patch.dismiss !== undefined
          ? {
              dismiss: {
                escapeKey: dismiss.escapeKey ?? true,
                outsidePress: dismiss.outsidePress ?? true,
              },
            }
          : {}),
      });
      reposition();
      const anchorChanged = patch.anchor !== undefined && patch.anchor !== prevAnchor;
      const floatingChanged = patch.floating !== undefined && patch.floating !== prevFloating;
      if (anchorChanged || floatingChanged) {
        session.stopUpdate?.();
        const panel = panelOf();
        session.stopUpdate = panel
          ? autoUpdate(options.anchor, panel, reposition, { immediate: false })
          : null;
      }
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      open = false;
      generation += 1;
      release();
      const panel = panelOf();
      if (panel) restoreOrigin(panel);
    },
  };

  floatingLayers.set(handle, () => session.layer);
  return handle;
}
