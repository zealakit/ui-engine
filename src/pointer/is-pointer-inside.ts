import type { ElementSource } from "../types/index.js";
import { getComposedPath, pathContainsElement } from "../internal/pointer.js";
import { resolveElement } from "../internal/element-source.js";

/**
 * Whether a pointer event landed inside any of the supplied elements.
 *
 * Sources may be elements or getters; `null` sources are skipped. The check
 * uses `event.composedPath()` so elements inside an open shadow root count as
 * inside their host (D6).
 *
 * @param event The pointer event.
 * @param sources Elements (or getters) that count as "inside".
 * @returns `true` when the path contains at least one resolved source.
 *
 * @example
 * element.addEventListener("pointerdown", (event) => {
 *   if (!isPointerInside(event, [panel, () => trigger])) close();
 * });
 */
export function isPointerInside(event: PointerEvent, sources: readonly ElementSource[]): boolean {
  const path = getComposedPath(event);
  if (path.length === 0) {
    return false;
  }

  for (const source of sources) {
    const element = resolveElement(source);
    if (element !== null && pathContainsElement(path, element)) {
      return true;
    }
  }

  return false;
}
