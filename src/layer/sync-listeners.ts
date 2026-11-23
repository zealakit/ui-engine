import type { LayersState } from "../internal/index.js";

/**
 * Attach or detach the shared page dismissal listeners to match the stack.
 *
 * Part 1 of the layer plan leaves this a no-op: the registry and lifecycle land
 * first. Parts 2 and 3 fill it in for Escape and outside press. The hook exists
 * from the start so every stack mutation already calls it.
 *
 * @param _state The page-wide registry that just changed.
 */
export function syncLayerListeners(_state: LayersState): void {}
