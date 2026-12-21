import type { FocusScopesState } from "../focus-scopes.js";
import { getTopScope } from "../focus-scopes.js";
import { addFocusInListener, addFocusOutListener, addKeydownListener } from "../listener-hub.js";
import { handleFocusIn, handleFocusOut } from "./focus-events.js";
import { handleTabKey } from "./trap.js";

/**
 * Attach or detach the shared focus listeners to match the scope stack.
 *
 * Three listeners at most (P1, P2):
 * - `keydown` while the top scope traps. This is the only **non-passive** engine
 *   listener: `preventDefault()` is the only way to keep Tab inside (§5.4).
 * - `focusin` / `focusout` while any scope is active. Capture phase, passive.
 *
 * Called after every activation and deactivation.
 *
 * @param state The page-wide focus scope registry that just changed.
 */
export function syncFocusListeners(state: FocusScopesState): void {
  syncTrapKeydown(state);
  syncFocusEvents(state);
}

function syncTrapKeydown(state: FocusScopesState): void {
  const top = getTopScope(state);
  const shouldListen = top !== null && !top.paused && top.options.trap === true;

  if (shouldListen) {
    if (state.listeners.keydown === null) {
      // The single non-passive engine listener (see the TSDoc above).
      state.listeners.keydown = addKeydownListener(
        (event) => {
          handleTabKey(event);
        },
        { passive: false },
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

function syncFocusEvents(state: FocusScopesState): void {
  const shouldListen = state.stack.length > 0;

  if (shouldListen) {
    state.listeners.focusin ??= addFocusInListener((event) => {
      handleFocusIn(event);
    });
    state.listeners.focusout ??= addFocusOutListener((event) => {
      handleFocusOut(event);
    });
    return;
  }

  if (state.listeners.focusin !== null) {
    const cleanup = state.listeners.focusin;
    state.listeners.focusin = null;
    cleanup();
  }

  if (state.listeners.focusout !== null) {
    const cleanup = state.listeners.focusout;
    state.listeners.focusout = null;
    cleanup();
  }
}
