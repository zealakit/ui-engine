import type { LayersState } from "../internal/index.js";
import { addKeydownListener } from "../internal/index.js";
import { handleEscape } from "./dismiss-escape.js";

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
}

function syncKeydown(state: LayersState): void {
  const shouldListen = state.stack.length > 0;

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
