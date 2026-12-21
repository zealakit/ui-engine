import type { Cleanup, ElementSource } from "../types/index.js";
import { composedParent } from "./composed.js";
import { resolveElement } from "./element-source.js";
import { getGlobalState } from "./global-state.js";
import { isHtmlElement, isWeakMap } from "./realm.js";

/**
 * Options for {@link createModalBackground}.
 */
export type ModalBackgroundOptions = {
  /** Additional elements (e.g., an allowed parallel overlay) kept interactive. */
  exempt?: readonly ElementSource[];
};

type SavedAttributes = {
  inert: string | null;
  ariaHidden: string | null;
};

type DocumentState = {
  entries: Element[][];
  hidden: Map<HTMLElement, SavedAttributes>;
};

function isModalBackgroundStates(value: unknown): boolean {
  return isWeakMap(value);
}

function getStates(): WeakMap<Document, DocumentState> {
  return getGlobalState(
    "modal-background",
    () => new WeakMap<Document, DocumentState>(),
    isModalBackgroundStates,
  );
}

function topLevelBodyChild(root: Element, body: HTMLElement): HTMLElement | null {
  let node: Node | null = root;
  while (node) {
    const parent: Node | null =
      typeof node.getRootNode === "function"
        ? composedParent(node)
        : ((node as Element).parentElement ?? null);
    if (parent === body) {
      return isHtmlElement(node) ? node : null;
    }
    node = parent;
  }
  return null;
}

function isLiveRegion(element: HTMLElement): boolean {
  if (element.hasAttribute("data-zealakit-announcer") || element.hasAttribute("aria-live")) {
    return true;
  }
  const role = element.getAttribute("role");
  return role === "status" || role === "alert" || role === "log";
}

function isNonVisual(element: HTMLElement): boolean {
  return ["SCRIPT", "STYLE", "LINK", "META", "TEMPLATE"].includes(element.tagName);
}

function restore(element: HTMLElement, saved: SavedAttributes): void {
  if (saved.inert === null) {
    element.removeAttribute("inert");
  } else {
    element.setAttribute("inert", saved.inert);
  }
  if (saved.ariaHidden === null) {
    element.removeAttribute("aria-hidden");
  } else {
    element.setAttribute("aria-hidden", saved.ariaHidden);
  }
}

function apply(state: DocumentState, documentRef: Document): void {
  const body = documentRef.body;
  const top = state.entries.at(-1);
  if (!body || !top) {
    return;
  }

  const active = new Set<HTMLElement>();
  for (const root of top) {
    if (!root.isConnected) continue;
    const child = topLevelBodyChild(root, body);
    if (child) active.add(child);
  }

  // Never hide every child of document.body if all roots became disconnected.
  if (active.size === 0) {
    for (const [element, saved] of state.hidden) {
      restore(element, saved);
    }
    state.hidden.clear();
    return;
  }

  for (const [element, saved] of state.hidden) {
    if (!element.isConnected || active.has(element)) {
      restore(element, saved);
      state.hidden.delete(element);
    }
  }

  for (const child of body.children) {
    if (!isHtmlElement(child)) continue;
    if (active.has(child) || isLiveRegion(child) || isNonVisual(child)) continue;
    if (state.hidden.has(child)) continue;

    state.hidden.set(child, {
      inert: child.getAttribute("inert"),
      ariaHidden: child.getAttribute("aria-hidden"),
    });
    child.setAttribute("inert", "");
    child.setAttribute("aria-hidden", "true");
  }
}

function resolveSources(sources: ElementSource | readonly ElementSource[]): HTMLElement[] {
  const list = Array.isArray(sources) ? sources : [sources];
  const resolved: HTMLElement[] = [];
  for (const source of list) {
    const el = resolveElement(source as ElementSource);
    if (el) resolved.push(el);
  }
  return resolved;
}

/**
 * Mark everything outside `roots` (top-level `document.body` children) as `inert`
 * and `aria-hidden="true"`, preserving live regions and prior attribute values.
 * Reference-counted per document across nested modals (`D31`, `E48`).
 *
 * @param roots Element or elements (e.g. modal container) kept interactive.
 * @param options Optional `exempt` elements kept interactive while this modal is top.
 * @returns Idempotent cleanup function restoring previous modal boundary or attributes.
 */
export function createModalBackground(
  roots: ElementSource | readonly ElementSource[],
  options?: ModalBackgroundOptions,
): Cleanup {
  const resolvedRoots = resolveSources(roots);
  if (resolvedRoots.length === 0) {
    return () => {};
  }
  const resolvedExempt = options?.exempt ? resolveSources(options.exempt) : [];
  const docRef =
    resolvedRoots[0]?.ownerDocument ??
    resolvedExempt[0]?.ownerDocument ??
    (typeof document !== "undefined" ? document : null);

  if (!docRef || !docRef.body) {
    return () => {};
  }

  const states = getStates();
  let state = states.get(docRef);
  if (!state) {
    state = { entries: [], hidden: new Map() };
    states.set(docRef, state);
  }

  const entry: Element[] = [...resolvedRoots, ...resolvedExempt];
  state.entries.push(entry);
  apply(state, docRef);

  let released = false;
  return () => {
    if (released) return;
    released = true;

    const current = getStates().get(docRef);
    if (!current) return;

    const index = current.entries.lastIndexOf(entry);
    if (index >= 0) {
      current.entries.splice(index, 1);
    }

    if (current.entries.length === 0) {
      for (const [element, saved] of current.hidden) {
        restore(element, saved);
      }
      current.hidden.clear();
      getStates().delete(docRef);
      return;
    }

    apply(current, docRef);
  };
}
