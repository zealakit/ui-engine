import type { FocusScopesState } from "../internal/index.js";

/**
 * Attach or detach the shared focus listeners to match the scope stack.
 *
 * Part 2 of the focus plan leaves this a no-op so the registry and lifecycle land
 * first. Part 3 fills it in for the Tab trap, the focus guard, and
 * focus-outside. The hook exists from the start so every stack change already
 * calls it.
 *
 * @param _state The page-wide focus scope registry that just changed.
 */
export function syncFocusListeners(_state: FocusScopesState): void {}
