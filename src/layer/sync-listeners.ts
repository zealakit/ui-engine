import type { LayersState } from "../internal/index.js";
import { addKeydownListener, addPointerdownListener } from "../internal/index.js";
import { handleEscape } from "./dismiss-escape.js";
import { handleOutsidePress } from "./dismiss-outside.js";

/**
 * Attach or detach the shared page dismissal listeners to match the stack.
 *
 * Called after every stack mutation: `createLayer`, `LayerHandle.release`, and
 * after each dismissal event (pruning may change the stack outside a handle).
 *
 * Cross-copy rule: whichever copy installs a listener owns the handler code, but
 * every copy reads the same records from `getLayersState()`, so that copy can
 * dismiss a layer created by another copy. The cleanup lives in shared state so
 * a second copy never attaches a duplicate listener (P2).
 *
 * @param state The page-wide registry that just changed.
 */
export function syncLayerListeners(state: LayersState): void {
  syncKeydown(state);
  syncPointerdown(state);
}

function syncKeydown(state: LayersState): void {
  // P1: layers that all opt out own no dismissal listener at all.
  const shouldListen = state.stack.some((record) => record.options.dismiss.escapeKey !== false);

  if (shouldListen) {
    if (state.listeners.keydown === null) {
      state.listeners.keydown = addKeydownListener(
        (event) => {
          handleEscape(event);
          // Pruning or a cascade can change the stack without going through a
          // handle, so re-sync once per event.
          syncLayerListeners(state);
        },
        // D2: the engine never calls `preventDefault`, so the listener is
        // passive (P2).
        { passive: true },
      );
    }
    return;
  }

  if (state.listeners.keydown !== null) {
    const cleanup = state.listeners.keydown;
    state.listeners.keydown = null;
    cleanup();
  }
}

function syncPointerdown(state: LayersState): void {
  const shouldListen = state.stack.some((record) => record.options.dismiss.outsidePress !== false);

  if (shouldListen) {
    if (state.listeners.pointerdown === null) {
      state.listeners.pointerdown = addPointerdownListener(
        (event) => {
          handleOutsidePress(event);
          syncLayerListeners(state);
        },
        // D2: the engine never calls `preventDefault`, so the listener is
        // passive (P2).
        { passive: true },
      );
    }
    return;
  }

  if (state.listeners.pointerdown !== null) {
    const cleanup = state.listeners.pointerdown;
    state.listeners.pointerdown = null;
    cleanup();
  }
}
