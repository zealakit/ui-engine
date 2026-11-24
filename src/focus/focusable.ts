/**
 * Stateless focus helpers (spec §5).
 *
 * Differences from `overlay/packages/core/src/focus/focus.ts`, one line each:
 * - `isFocusable` accepts `tabindex="-1"`, because a scope container must be
 *   focusable even though it is not tabbable; overlay required `tabIndex >= 0`.
 * - Disabled `fieldset` ancestors are honoured, with the spec's first-`legend`
 *   exception; overlay only checked the element itself.
 * - Visibility uses `checkVisibility()` when present instead of reading
 *   computed styles, so no layout is forced.
 * - Positive `tabindex` ordering is not applied; DOM order is used (documented
 *   on `getFocusableElements`).
 * - `restoreFocus`, `createFocusContainment`, and `getActiveElement` are not
 *   ported; return focus is part of `createFocusScope` and active-element
 *   lookup is the local `getDeepActiveElement`.
 * - `focusElement` verifies the result through `getRootNode().activeElement`,
 *   so shadow DOM works without reading `document.activeElement`.
 */

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "iframe",
  "object",
  "embed",
  "audio[controls]",
  "video[controls]",
  "[contenteditable]:not([contenteditable='false'])",
  "summary",
  "[tabindex]",
].join(",");

type CheckVisibility = () => boolean;

function matchesFocusableSelector(element: Element): boolean {
  try {
    return element.matches(FOCUSABLE_SELECTOR);
  } catch {
    return false;
  }
}

function isDisabled(element: HTMLElement): boolean {
  if (element.hasAttribute("disabled")) {
    return true;
  }

  try {
    if (element.matches(":disabled")) {
      return true;
    }
  } catch {
    // Older DOM implementations may not support `:disabled`.
  }

  return isInsideDisabledFieldset(element);
}

function isInsideDisabledFieldset(element: HTMLElement): boolean {
  const fieldset = element.closest("fieldset[disabled]");
  if (fieldset === null) {
    return false;
  }

  // Descendants of the first `<legend>` of a disabled fieldset stay enabled.
  const legend = fieldset.querySelector("legend");
  if (legend !== null && legend.parentElement === fieldset && legend.contains(element)) {
    return false;
  }

  return true;
}

function isHiddenByAncestor(element: Element): boolean {
  return element.closest("[inert], [hidden]") !== null;
}

/**
 * Whether the element passes a real visibility check.
 *
 * Uses `checkVisibility()` when the DOM provides it; otherwise visibility is
 * assumed, because there is no layout to read in a non-browser DOM. The check is
 * deliberately not called from {@link getFocusableCandidates}: the Tab trap
 * only checks the ends (D9, P3).
 *
 * @param element The element to test.
 */
export function isElementVisible(element: HTMLElement): boolean {
  const check = (element as HTMLElement & { checkVisibility?: CheckVisibility }).checkVisibility;
  if (typeof check !== "function") {
    return true;
  }

  try {
    return check.call(element);
  } catch {
    return true;
  }
}

/**
 * Whether an element can receive focus at all, including `tabindex="-1"`.
 *
 * Excluded: detached elements, elements with no focus method, elements outside
 * the focusable selector, disabled elements (including a disabled `fieldset`
 * ancestor, except inside its first `legend`), elements inside `[inert]` or
 * `[hidden]`, and elements that fail the visibility check.
 *
 * @param element The element to test; `null` is not focusable.
 */
export function isFocusable(element: Element | null | undefined): boolean {
  if (element === null || element === undefined) {
    return false;
  }

  if (element.isConnected !== true) {
    return false;
  }

  const candidate = element as HTMLElement;
  if (typeof candidate.focus !== "function") {
    return false;
  }

  if (!matchesFocusableSelector(candidate)) {
    return false;
  }

  if (isDisabled(candidate) || isHiddenByAncestor(candidate)) {
    return false;
  }

  return isElementVisible(candidate);
}

/**
 * Tab-order candidates inside a container, **without** a visibility check.
 *
 * Only DOM and attribute work happens here: selector match, `tabIndex >= 0`,
 * disabled, `[inert]`/`[hidden]`. The Tab trap and the focus guard then check
 * real visibility from each end and stop at the first visible element (D9), so a
 * keydown never loops over layout for the whole subtree (P3).
 *
 * Positive `tabindex` values are not re-ordered; DOM order is used.
 *
 * @param container The subtree to query.
 */
export function getFocusableCandidates(container: Element): HTMLElement[] {
  const candidates: HTMLElement[] = [];

  for (const candidate of container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) {
    if (candidate.tabIndex < 0) {
      continue;
    }
    if (isDisabled(candidate) || isHiddenByAncestor(candidate)) {
      continue;
    }
    candidates.push(candidate);
  }

  return candidates;
}

/**
 * Elements in the Tab sequence inside `container`, in DOM order.
 *
 * A candidate must match the focusable selector, have `tabIndex >= 0`, be
 * enabled, not sit inside `[inert]`/`[hidden]`, and pass the visibility check.
 * Radio groups keep every radio; roving focus belongs to `/keyboard` later.
 * Positive `tabindex` ordering is **not** applied: DOM order is used.
 *
 * @param container The subtree to query.
 */
export function getFocusableElements(container: Element): HTMLElement[] {
  return getFocusableCandidates(container).filter(isElementVisible);
}

/**
 * First candidate that passes the visibility check (D9).
 *
 * Walks from the start and stops at the first visible element, so a keydown does
 * not check layout for the whole subtree (P3).
 *
 * @param candidates Tab-order candidates from {@link getFocusableCandidates}.
 */
export function firstVisibleElement(candidates: readonly HTMLElement[]): HTMLElement | null {
  for (const candidate of candidates) {
    if (isElementVisible(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Last candidate that passes the visibility check (D9), walking from the end.
 *
 * @param candidates Tab-order candidates from {@link getFocusableCandidates}.
 */
export function lastVisibleElement(candidates: readonly HTMLElement[]): HTMLElement | null {
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = candidates[index];
    if (candidate !== undefined && isElementVisible(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Focus an element when it can receive focus.
 *
 * @param element The target; `null`, `undefined`, detached, hidden, or
 *   non-focusable elements return `false` without throwing.
 * @returns Whether the element became the active element of its root node.
 */
export function focusElement(element: Element | null | undefined): boolean {
  if (element === null || element === undefined) {
    return false;
  }

  const candidate = element as HTMLElement;
  if (!isFocusable(candidate)) {
    return false;
  }

  try {
    candidate.focus();
  } catch {
    return false;
  }

  const root = candidate.getRootNode() as Document | ShadowRoot;
  return root.activeElement === candidate;
}

/**
 * The deepest active element, following open shadow roots.
 *
 * @param root The document to read; defaults to the page `document`.
 * @returns The focused element, or `null` when the DOM is unavailable.
 */
export function getDeepActiveElement(root?: Document | null): Element | null {
  const documentRef = root ?? (typeof document === "undefined" ? null : document);
  if (documentRef === null) {
    return null;
  }

  let active: Element | null = documentRef.activeElement;
  let inner = active?.shadowRoot?.activeElement ?? null;

  while (inner !== null) {
    active = inner;
    inner = inner.shadowRoot?.activeElement ?? null;
  }

  return active;
}
