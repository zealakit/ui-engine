import type { LayerRecord } from "./layers.js";
import { getLayersState } from "./layers.js";
import { composedCompare, composedContains, composedParent } from "./composed.js";
import { devWarn } from "./dev.js";
import { isConnected, resolveElement } from "./element-source.js";
import { focusElement, getFocusableElements, isFocusable } from "./focusable.js";
import { getGlobalState } from "./global-state.js";
import { nextId } from "./ids.js";
import { isImeComposing } from "./ime.js";
import { addFocusInListener, addKeydownListener } from "./listener-hub.js";

declare const process: { env: Record<string, string | undefined> } | undefined;

/**
 * Options for {@link createRegion}.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type RegionOptions = {
  /** The region's root element (or a getter for it). */
  element: HTMLElement | (() => HTMLElement | null) | null;
  /**
   * Id of the enclosing region. A child whose element is portaled out of its
   * parent is still visited right after it in the F6 cycle (§14.3).
   */
  parent?: string | null;
  /** Accessible label, used for diagnostics only. */
  label?: string | null;
};

/**
 * A registered focus region.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type RegionHandle = {
  /** Page-unique id, `zealakit-region-<n>`. */
  readonly id: string;
  /**
   * Re-resolve the element after a re-render. If the region had been connected
   * and its element is now gone, the region is dropped (E21) with one dev
   * warning; a region that has not mounted yet is kept. A no-op after
   * `release()`.
   */
  update(): void;
  /** Unregister the region; idempotent. */
  release(): void;
};

/** Protocol v1 `regions` state. */
type RegionRecord = {
  id: string;
  element: HTMLElement | (() => HTMLElement | null) | null;
  parent: string | null;
  label: string | null;
  /**
   * Set the first time the element resolves to a connected node, so E21 pruning
   * only drops a region that really mounted (an unmounted region may still be
   * waiting for a portal or a lazy render).
   */
  mounted?: boolean;
  /**
   * The element indexed in `byElement` for this record, so a re-resolved getter
   * can drop the stale index entry (additive, optional).
   */
  lastElement?: Element | undefined;
};

type RegionsState = {
  records: Map<string, RegionRecord>;
  lastFocused: WeakMap<Element, Element>;
  detach: (() => void) | null;
  /**
   * Element → record index for O(depth) ownership lookups. Additive: an older
   * copy's state without it is accepted and rebuilt on the next resolve.
   */
  byElement?: WeakMap<Element, RegionRecord>;
};

function isRegionRecord(value: unknown): value is RegionRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Partial<RegionRecord>;
  const element = record.element;
  return (
    typeof record.id === "string" &&
    (element === null || element instanceof Object || typeof element === "function") &&
    (record.parent === null || typeof record.parent === "string") &&
    (record.label === null || typeof record.label === "string") &&
    (record.mounted === undefined || typeof record.mounted === "boolean")
  );
}

function isRegionsState(state: RegionsState): boolean {
  const candidate = state as Partial<RegionsState>;
  const { records, lastFocused } = candidate;
  if (!(records instanceof Map) || !(lastFocused instanceof WeakMap)) {
    return false;
  }
  for (const record of records.values()) {
    if (!isRegionRecord(record)) {
      return false;
    }
  }
  const detach = candidate.detach;
  const byElement = candidate.byElement;
  return (
    (detach === null || detach === undefined || typeof detach === "function") &&
    (byElement === undefined || byElement instanceof WeakMap)
  );
}

function createRegionsState(): RegionsState {
  return { records: new Map(), lastFocused: new WeakMap(), detach: null, byElement: new WeakMap() };
}

/**
 * The page-wide region state.
 *
 * @internal
 */
function getRegionsState(): RegionsState {
  return getGlobalState<RegionsState>("regions", createRegionsState, isRegionsState);
}

/**
 * Resolve a record's element, if it is still attached; remembers that it had
 * been connected so E21 only prunes regions that really mounted.
 */
function recordElement(state: RegionsState, record: RegionRecord): HTMLElement | null {
  const element = record.element instanceof Function ? record.element() : record.element;
  if (element !== null && isConnected(element)) {
    record.mounted = true;
    indexElement(state, record, element);
    return element;
  }
  return null;
}

/** Keep the element → record index in step with a resolved element. */
function indexElement(state: RegionsState, record: RegionRecord, element: Element): void {
  const index = state.byElement;
  if (index === undefined) {
    return;
  }
  if (record.lastElement !== undefined && record.lastElement !== element) {
    if (index.get(record.lastElement) === record) {
      index.delete(record.lastElement);
    }
  }
  record.lastElement = element;
  index.set(element, record);
}

/** Drop a record's index entry (release, prune, or a now-stale element). */
function unindexElement(state: RegionsState, record: RegionRecord): void {
  const index = state.byElement;
  const element = record.lastElement;
  if (index === undefined || element === undefined) {
    return;
  }
  if (index.get(element) === record) {
    index.delete(element);
    // Two regions on the same element: re-index the survivor.
    for (const other of state.records.values()) {
      if (other !== record && other.lastElement === element) {
        index.set(element, other);
        break;
      }
    }
  }
  record.lastElement = undefined;
}

/**
 * E10-style pruning: a region whose element disappeared without `release()` is
 * dropped on the next F6 or lookup, with one dev warning (E21).
 *
 * @param state The region state.
 */
function pruneDisconnectedRegions(state: RegionsState): void {
  // oxlint-disable-next-line unicorn/no-useless-spread -- the loop deletes while iterating
  for (const record of [...state.records.values()]) {
    if (recordElement(state, record) !== null) {
      continue;
    }
    // Never mounted: it may still mount later (portal, lazy render).
    if (record.mounted !== true) {
      continue;
    }
    dropRegion(state, record);
  }
}

/** The topmost layer that is modal, or `null`. */
function topModalLayer(): LayerRecord | null {
  const layers = getLayersState();
  for (let index = layers.stack.length - 1; index >= 0; index -= 1) {
    const record = layers.stack[index];
    if (record === undefined || record.released) {
      continue;
    }
    if (record.options.modal) {
      return record;
    }
  }
  return null;
}

/** Whether `element` sits inside the top modal's region, when one is open (§14.5). */
function isAllowedByModal(element: HTMLElement): boolean {
  const modal = topModalLayer();
  if (modal === null) {
    return true;
  }
  const root = resolveElement(modal.options.element);
  if (root === null) {
    return true;
  }
  // E22: a modal living in a shadow tree still contains its own regions.
  return root === element || composedContains(root, element);
}

/**
 * Regions of one document in document order (spatial, unlike layer order E11).
 *
 * §14.8: a cycle belongs to a single `Document`; regions from another document
 * (for example an element moved in from a same-origin iframe) are ignored, so
 * F6 in one document never focuses a region in another.
 *
 * @param state The region state.
 * @param ownerDocument The document whose regions to return.
 */
function orderedRegions(
  state: RegionsState,
  ownerDocument: Document,
): { record: RegionRecord; element: HTMLElement }[] {
  const entries: { record: RegionRecord; element: HTMLElement }[] = [];
  for (const record of state.records.values()) {
    const element = recordElement(state, record);
    if (element !== null && element.ownerDocument === ownerDocument) {
      entries.push({ record, element });
    }
  }

  entries.sort((left, right) => {
    if (left.element === right.element) {
      return 0;
    }
    // E22: document order in the composed tree, so regions inside shadow hosts
    // (and hosts inside shadow hosts) cycle where a reader expects them.
    return composedCompare(left.element, right.element);
  });

  // §14.3: a child declared with `parent` is visited right after its parent, so
  // a region portaled to `body` stays next to the region that opened it instead
  // of jumping to the end of the cycle.
  const byId = new Map(entries.map((entry) => [entry.record.id, entry]));
  const children = new Map<string, typeof entries>();
  for (const entry of entries) {
    const parentId = entry.record.parent;
    if (parentId === null || !byId.has(parentId)) {
      continue;
    }
    const siblings = children.get(parentId) ?? [];
    siblings.push(entry);
    children.set(parentId, siblings);
  }

  const ordered: typeof entries = [];
  const emitted = new Set<string>();
  const emit = (entry: (typeof entries)[number]): void => {
    if (emitted.has(entry.record.id)) {
      return;
    }
    emitted.add(entry.record.id);
    ordered.push(entry);
    for (const child of children.get(entry.record.id) ?? []) {
      emit(child);
    }
  };
  for (const entry of entries) {
    emit(entry);
  }

  return ordered;
}

/** §14.4: last focused element, else the first tabbable element, else the region itself. */
function focusTargetFor(state: RegionsState, element: HTMLElement): void {
  const remembered = state.lastFocused.get(element);
  if (remembered !== undefined && isFocusable(remembered)) {
    focusElement(remembered);
    return;
  }

  const tabbable = getFocusableElements(element);
  if (tabbable.length > 0) {
    focusElement(tabbable[0]);
    return;
  }

  if (element.tabIndex < 0 && element.getAttribute("tabindex") === null) {
    element.tabIndex = -1;
  }
  focusElement(element);
}

/** The innermost registered region whose element contains `target` (§14.2). */
function owningRecord(state: RegionsState, target: Node): RegionRecord | null {
  // A non-DOM target (a test double or a node from a foreign realm without
  // `getRootNode`) keeps the original plain-containment scan.
  if (typeof (target as Node).getRootNode !== "function") {
    return legacyOwningRecord(state, target);
  }

  const index = state.byElement;
  if (index !== undefined) {
    // O(depth): walk the composed parent chain and take the first registered
    // element, which is the innermost region (E22, NP11).
    let current: Node | null = target;
    while (current !== null) {
      if (current.nodeType === 1) {
        const record = index.get(current as Element);
        if (record !== undefined && state.records.get(record.id) === record) {
          return record;
        }
      }
      current = composedParent(current);
    }
    return null;
  }

  return legacyOwningRecord(state, target);
}

/** Pre-E22 scan, kept for state written by an older copy and for non-DOM targets. */
function legacyOwningRecord(state: RegionsState, target: Node): RegionRecord | null {
  let match: RegionRecord | null = null;
  let matchElement: HTMLElement | null = null;

  for (const record of state.records.values()) {
    const element = recordElement(state, record);
    // E22: ownership follows the composed tree, so a target inside a shadow root
    // belongs to the region whose element contains the target's host chain.
    if (element === null || !composedContains(element, target)) {
      continue;
    }
    // Innermost wins: prefer a region nested inside the current match.
    if (matchElement !== null && !composedContains(matchElement, element)) {
      continue;
    }
    match = record;
    matchElement = element;
  }

  return match;
}

/**
 * Register a focus region (§14.1).
 *
 * Regions form a flat document-order cycle for F6 within their own document; a
 * region inside another one is part of the same cycle. The first region attaches
 * the shared `keydown` and `focusin` subscriptions on the document of the realm
 * that created it, and the last release detaches them (§14.7, P1/P2). A
 * same-origin iframe therefore cycles its own regions through its own engine
 * copy; the parent page never sees its keys (§14.8, E20).
 *
 * @param options The element, optional parent id and label.
 * @returns The region handle.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function createRegion(options: RegionOptions): RegionHandle {
  const state = getRegionsState();
  const id = nextId("region");
  const record: RegionRecord = {
    id,
    element: options.element,
    parent: options.parent ?? null,
    label: options.label ?? null,
    mounted: isConnected(resolveElement(options.element)),
  };
  state.records.set(id, record);
  // Index the element at registration so the first `focusin` can resolve
  // ownership without a linear scan (NP11).
  recordElement(state, record);
  attachListeners(state);

  let released = false;
  return {
    id,
    update(): void {
      if (released || !state.records.has(id)) {
        return;
      }
      // Re-resolve once; a getter that now points at a new element is picked up
      // by the next F6 automatically. A connected region that lost its element
      // is dropped like E21.
      const element = recordElement(state, record);
      if (element === null && record.mounted === true) {
        dropRegion(state, record);
        detachIfEmpty(state);
      }
    },
    release(): void {
      if (released) {
        return;
      }
      released = true;
      state.records.delete(id);
      unindexElement(state, record);

      // Children of a released region keep working: their parent link moves up
      // (§14.1, same idea as D4).
      for (const child of state.records.values()) {
        if (child.parent === id) {
          child.parent = record.parent;
        }
      }

      detachIfEmpty(state);
    },
  };
}

/**
 * The innermost region that owns `target` (§14.2).
 *
 * @param target A node inside a region.
 * @returns The region id, or `null` when the node is outside every region.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function getOwningRegion(target: Node | null): string | null {
  if (target === null) {
    return null;
  }
  const state = getRegionsState();
  pruneDisconnectedRegions(state);
  return owningRecord(state, target)?.id ?? null;
}

/**
 * Remove a region and warn once (E21). Shared by the prune pass and `update()`.
 *
 * @param state The region state.
 * @param record The region to drop.
 */
function dropRegion(state: RegionsState, record: RegionRecord): void {
  state.records.delete(record.id);
  unindexElement(state, record);
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `region-disconnected:${record.id}`,
      () =>
        `Region "${record.id}"${record.label ? ` (${record.label})` : ""} was never released and ` +
        "its element is gone; dropping it (E21).",
    );
  }
}

function attachListeners(state: RegionsState): void {
  if (state.detach !== null) {
    return;
  }
  // §14.6 is the engine's one deliberate preventDefault, so the subscription
  // must not be passive.
  const removeKeydown = addKeydownListener(onKeydown, { passive: false });
  const removeFocusIn = addFocusInListener(onFocusIn);
  state.detach = () => {
    removeKeydown();
    removeFocusIn();
  };
}

function detachIfEmpty(state: RegionsState): void {
  pruneDisconnectedRegions(state);
  if (state.records.size > 0 || state.detach === null) {
    return;
  }
  state.detach();
  state.detach = null;
}

/**
 * §14.3-§14.6: F6 and Shift+F6 move focus across the region cycle.
 *
 * @param state The region state.
 * @param event The keydown.
 * @param direction `1` for F6, `-1` for Shift+F6.
 */
function cycle(state: RegionsState, event: KeyboardEvent, direction: 1 | -1): void {
  pruneDisconnectedRegions(state);

  // §14.8: the cycle is per document. Use the document of the focused element
  // when it is in a region, otherwise the document that produced the key event.
  const eventDocument = (event.target as Node | null)?.ownerDocument ?? document;
  const activeInEventDocument = eventDocument.activeElement;
  const activeOwner =
    activeInEventDocument instanceof Node ? owningRecord(state, activeInEventDocument) : null;
  const cycleDocument =
    (activeOwner === null ? null : recordElement(state, activeOwner)?.ownerDocument) ??
    eventDocument;

  const entries = orderedRegions(state, cycleDocument).filter(({ element }) =>
    isAllowedByModal(element),
  );
  if (entries.length === 0) {
    return;
  }

  const active = cycleDocument.activeElement;
  let index = -1;
  if (active instanceof Node) {
    // The innermost owning region is the current position; an outer region that
    // merely contains a nested one must not win (that would ping-pong).
    const owner = owningRecord(state, active);
    if (owner !== null) {
      index = entries.findIndex((entry) => entry.record === owner);
    }
  }

  const nextIndex =
    index === -1
      ? direction === 1
        ? 0
        : entries.length - 1
      : (index + direction + entries.length) % entries.length;
  const next = entries[nextIndex];
  if (next === undefined) {
    return;
  }

  event.preventDefault();
  focusTargetFor(state, next.element);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== "F6" || event.defaultPrevented || isImeComposing(event)) {
    return;
  }
  const state = getRegionsState();
  cycle(state, event, event.shiftKey ? -1 : 1);
}

function onFocusIn(event: FocusEvent): void {
  // E22: `event.target` is retargeted to the shadow host at the document, which
  // would remember the host instead of the element that really got focus.
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  const origin = path[0];
  const target = origin instanceof Node ? origin : (event.target as Node | null);
  if (target === null || typeof target.nodeType !== "number") {
    return;
  }
  const state = getRegionsState();
  const owner = owningRecord(state, target);
  if (owner === null) {
    return;
  }
  const element = recordElement(state, owner);
  if (element === null) {
    return;
  }
  const focused =
    target.nodeType === 1 ? (target as Element) : ((target as Node).parentElement ?? element);
  state.lastFocused.set(element, focused);
}
