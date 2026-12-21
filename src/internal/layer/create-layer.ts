import type { Cleanup, LayerHandle, LayerOptions } from "../../types/index.js";
import type { LayerRecord } from "../layers.js";
import { devWarn } from "../dev.js";
import { nextId } from "../ids.js";
import {
  getLayersState,
  normalizeLayerOptions,
  notifyLayerSubscribers,
  releaseRecord,
} from "../layers.js";
import { syncLayerListeners } from "./sync-listeners.js";

/**
 * Register a layer on the page-wide stack.
 *
 * Layers stack in call order, the last registered being the top (§4.1). The
 * engine resolves `element` and `inside` lazily at event time, so a layer may be
 * created before its DOM exists.
 *
 * @param options The layer's element, optional policy, and `onDismiss`.
 * @returns A handle to update or release the layer.
 *
 * @example
 * const layer = createLayer({
 *   element: panel,
 *   inside: [trigger],
 *   onDismiss: (reason) => {
 *     close();
 *     layer.release();
 *   },
 * });
 *
 * @example
 * // Toolbar: pressing inside the editor is not an outside press, unless the
 * // consumer's predicate says this press should dismiss.
 * const toolbar = createLayer({
 *   element: toolbarPanel,
 *   inside: [editorRoot],
 *   dismiss: {
 *     outsidePress: (event) => !editorRoot.contains(event.target as Node),
 *   },
 *   onDismiss: () => toolbar.release(),
 * });
 *
 * @example
 * // A drag is a temporary layer: Escape cancels it, outside presses do not.
 * const dragLayer = createLayer({
 *   element: () => null,
 *   dismiss: { outsidePress: false, escapeKey: true },
 *   onDismiss: () => cancelDrag(),
 * });
 * // Zealakit packages also take the page-wide gesture claim; the engine's
 * // internal coordinator guarantees only one drag runs per page at a time.
 *
 * @example
 * // Native top layer: `popover="manual"` keeps browser light dismiss from
 * // competing with the engine's own outside-press rules.
 * panel.setAttribute("popover", "manual");
 * panel.showPopover();
 */
export function createLayer(options: LayerOptions): LayerHandle {
  if (typeof document === "undefined") {
    return {
      id: "zealakit-layer-ssr",
      depth: -1,
      isTopmost: () => false,
      update(): void {},
      release(): void {},
    };
  }
  const id = nextId("layer");
  const state = getLayersState();

  // `record` is assigned before any handle method can run, so the closures below
  // always observe a complete record.
  let record: LayerRecord;

  const handle: LayerHandle = {
    id,
    get depth(): number {
      if (record.released) {
        return -1;
      }
      return state.stack.indexOf(record);
    },
    isTopmost(): boolean {
      return !record.released && state.stack[state.stack.length - 1] === record;
    },
    update(partial: Partial<LayerOptions>): void {
      if (record.released) {
        warnUpdateAfterRelease(record);
        return;
      }

      record.options = normalizeLayerOptions(partial, record.options);
      // An update can turn a dismissal listener on or off (P1).
      syncLayerListeners(state);
    },
    release(): void {
      releaseRecord(state, record);
      syncLayerListeners(state);
    },
  };

  record = {
    id,
    handle,
    options: normalizeLayerOptions(options),
    released: false,
  };

  state.stack.push(record);
  notifyLayerSubscribers(state);
  syncLayerListeners(state);

  return handle;
}

/**
 * Report `update()` on a released layer.
 *
 * The dev gate is inlined rather than stored in a variable: esbuild folds the
 * condition and removes the whole block, message text included, from production
 * bundles (Q6).
 */
function warnUpdateAfterRelease(record: LayerRecord): void {
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `layer-update-released:${record.id}`,
      () => `update() was called on released layer "${record.id}"; ignoring it.`,
    );
  }
}

/**
 * The topmost open layer, or `null` when the stack is empty.
 *
 * @example
 * if (getTopLayer()?.id === layer.id) {
 *   // this layer is the one Escape and outside presses will reach
 * }
 */
export function getTopLayer(): LayerHandle | null {
  if (typeof document === "undefined") {
    return null;
  }
  const state = getLayersState();
  const top = state.stack[state.stack.length - 1];
  return top === undefined || top.released ? null : top.handle;
}

/**
 * Observe the layer stack.
 *
 * The listener receives a frozen snapshot of the open handles, bottom → top,
 * after every change (create and release). It is **not** called immediately:
 * call `getTopLayer()` or keep the latest snapshot instead. Subscribers are not
 * notified by `LayerHandle.update()`, because the list did not change.
 *
 * @param listener Called with the new stack snapshot.
 * @returns Idempotent cleanup that stops the subscription.
 *
 * @example
 * const stop = subscribeLayers((layers) => {
 *   document.body.dataset.layerCount = String(layers.length);
 * });
 * stop();
 */
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): Cleanup {
  if (typeof document === "undefined") {
    return () => {};
  }
  const state = getLayersState();
  state.subscribers.add(listener);

  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.subscribers.delete(listener);
  };
}
