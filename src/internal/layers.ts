import type {
  Cleanup,
  DismissReason,
  ElementSource,
  LayerDismissOptions,
  LayerHandle,
  LayerOptions,
  OutsidePressPredicate,
} from "../types/index.js";
import { devWarn } from "./dev.js";
import { composedContains } from "./composed.js";

import { isConnected, resolveElement } from "./element-source.js";
import { getGlobalState } from "./global-state.js";
import { reportLayerError } from "./report.js";
import { pathContainsElement } from "./pointer.js";

/**
 * Layer registry state, protocol v1 (spec §3).
 *
 * This shape is part of the page-wide protocol: after 1.0 it may only gain
 * optional fields, never lose or reinterpret one. `stack` is ordered bottom →
 * top by `createLayer` call order (E11). `subscribers` holds `subscribeLayers`
 * callbacks. `listeners` holds the shared dismissal listener cleanups so every
 * copy on the page sees one owner.
 */
export type LayersState = {
  stack: LayerRecord[];
  subscribers: Set<LayerSubscriber>;
  listeners: LayerListenerCleanups;
};

/**
 * One registered layer. Internal: components only ever see the
 * {@link LayerHandle}.
 */
export type LayerRecord = {
  id: string;
  handle: LayerHandle;
  options: NormalizedLayerOptions;
  released: boolean;
};

/** Receives a frozen snapshot of the stack on every change. */
export type LayerSubscriber = (layers: readonly LayerHandle[]) => void;

/**
 * Cleanups for the page-wide dismissal listeners.
 *
 * `keydown` and `pointerdown` are stored in shared state so a second engine copy
 * does not attach a duplicate listener (P2).
 */
export type LayerListenerCleanups = {
  keydown: Cleanup | null;
  pointerdown: Cleanup | null;
};

/** Dismissal policy with defaults applied. */
export type NormalizedLayerDismissOptions = {
  escapeKey: boolean | "ignore";
  outsidePress: boolean | OutsidePressPredicate;
  focusOutside: boolean;
};

/** Options with defaults applied, as stored on the record. */
export type NormalizedLayerOptions = {
  element: ElementSource;
  parent: LayerHandle | null;
  inside: ElementSource[];
  modal: boolean;
  dismiss: NormalizedLayerDismissOptions;
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

const DEFAULT_DISMISS: NormalizedLayerDismissOptions = Object.freeze({
  escapeKey: true,
  outsidePress: true,
  focusOutside: false,
});

/** Create an empty registry; used as the `getGlobalState` factory. */
export function createLayersState(): LayersState {
  return {
    stack: [],
    subscribers: new Set<LayerSubscriber>(),
    listeners: { keydown: null, pointerdown: null },
  };
}

/**
 * Cross-copy shape guard for the `layers` state (S3).
 *
 * Same pattern as `isListenersState`: no `instanceof`, method checks instead,
 * so a state created in another realm or by a buggy build is replaced instead
 * of crashing the engine. Extra fields are allowed so plan 02 can add focus
 * data without a protocol bump.
 */
function isLayersState(state: LayersState): boolean {
  const candidate = state as Partial<LayersState>;
  if (!Array.isArray(candidate.stack)) {
    return false;
  }

  const subscribers = candidate.subscribers;
  if (
    subscribers === undefined ||
    typeof subscribers.add !== "function" ||
    typeof subscribers.delete !== "function" ||
    typeof subscribers.has !== "function"
  ) {
    return false;
  }

  const listeners = candidate.listeners;
  if (typeof listeners !== "object" || listeners === null) {
    return false;
  }

  if (!("keydown" in listeners) || !("pointerdown" in listeners)) {
    return false;
  }
  const keydown = (listeners as { keydown: unknown }).keydown;
  const pointerdown = (listeners as { pointerdown: unknown }).pointerdown;
  return (
    (keydown === null || typeof keydown === "function") &&
    (pointerdown === null || typeof pointerdown === "function")
  );
}

/**
 * Read the page-wide layer registry, creating it on first use.
 *
 * SSR-safe: it only touches `globalThis`, never `window` or `document`, and the
 * empty registry holds no DOM references until a layer is created.
 */
export function getLayersState(): LayersState {
  return getGlobalState<LayersState>("layers", createLayersState, isLayersState);
}

/**
 * Merge defaults into new or partial layer options.
 *
 * Used by `createLayer` (no previous options) and `LayerHandle.update()`
 * (previous options). `dismiss` merges field by field so a caller can change
 * one policy without repeating the rest. `inside` is copied to keep the stored
 * options independent from the caller's array.
 *
 * @param options New or partial options.
 * @param previous Previously normalized options when updating.
 * @returns Options with every default applied.
 * @throws TypeError When neither the new nor the previous options carry an
 *   `onDismiss` callback. The public type requires it; this guards JavaScript
 *   callers.
 */
export function normalizeLayerOptions(
  options: Partial<LayerOptions>,
  previous?: NormalizedLayerOptions,
): NormalizedLayerOptions {
  const onDismiss = options.onDismiss ?? previous?.onDismiss;
  if (onDismiss === undefined) {
    throw new TypeError("[@zealakit/ui-engine] createLayer requires an onDismiss callback.");
  }

  return {
    element: options.element === undefined ? (previous?.element ?? null) : options.element,
    parent: options.parent === undefined ? (previous?.parent ?? null) : options.parent,
    inside: [...(options.inside ?? previous?.inside ?? [])],
    modal: options.modal ?? previous?.modal ?? false,
    dismiss: normalizeDismiss(options.dismiss, previous?.dismiss),
    onDismiss,
  };
}

function normalizeDismiss(
  input: LayerDismissOptions | undefined,
  previous: NormalizedLayerDismissOptions | undefined,
): NormalizedLayerDismissOptions {
  const base = previous ?? DEFAULT_DISMISS;
  return {
    escapeKey: input?.escapeKey ?? base.escapeKey,
    outsidePress: input?.outsidePress ?? base.outsidePress,
    focusOutside: input?.focusOutside ?? base.focusOutside,
  };
}

/** Find the live record for a handle; released records are ignored. */
export function findRecord(state: LayersState, handle: LayerHandle): LayerRecord | null {
  for (const record of state.stack) {
    if (!record.released && record.handle === handle) {
      return record;
    }
  }
  return null;
}

/**
 * Descendants of a record, deepest first (§4.6).
 *
 * Ties at the same distance are ordered higher-in-stack first so the cascade
 * matches what the user sees. A broken parent chain (cycle, missing record) is
 * ignored rather than followed.
 */
export function descendantsDeepestFirst(state: LayersState, record: LayerRecord): LayerRecord[] {
  const matches: { record: LayerRecord; distance: number; index: number }[] = [];
  const recordsByHandle = new Map<LayerHandle, LayerRecord>();
  for (const candidate of state.stack) {
    recordsByHandle.set(candidate.handle, candidate);
  }

  for (const [index, candidate] of state.stack.entries()) {
    if (candidate.released || candidate === record) {
      continue;
    }

    const distance = distanceFromAncestor(recordsByHandle, candidate, record.handle);
    if (distance !== null) {
      matches.push({ record: candidate, distance, index });
    }
  }

  matches.sort((left, right) => right.distance - left.distance || right.index - left.index);
  return matches.map((match) => match.record);
}

function distanceFromAncestor(
  recordsByHandle: ReadonlyMap<LayerHandle, LayerRecord>,
  record: LayerRecord,
  ancestor: LayerHandle,
): number | null {
  const seen = new Set<LayerHandle>();
  let current = record.options.parent;
  let distance = 0;

  while (current !== null) {
    distance += 1;
    if (current === ancestor) {
      return distance;
    }
    if (seen.has(current)) {
      return null;
    }
    seen.add(current);
    const parentRecord = recordsByHandle.get(current) ?? null;
    current = parentRecord === null ? null : parentRecord.options.parent;
  }

  return null;
}

/**
 * Notify every `subscribeLayers` listener with a frozen snapshot.
 *
 * A frozen array is passed so listeners cannot mutate the stack through the
 * snapshot. The subscriber set is copied before iterating, so subscribing or
 * unsubscribing from inside a listener is safe.
 */
export function notifyLayerSubscribers(state: LayersState): void {
  const snapshot = Object.freeze(state.stack.map((record) => record.handle));
  // oxlint-disable-next-line unicorn/no-useless-spread -- subscribers may unsubscribe mid-dispatch
  for (const subscriber of [...state.subscribers]) {
    try {
      subscriber(snapshot);
    } catch (error) {
      reportLayerError(error);
    }
  }
}

/**
 * Call a layer's `onDismiss`, keeping the engine stable when it throws.
 *
 * A component error must not break the dismissal walk or leave listeners
 * attached, so it is reported through `globalThis.reportError` when available,
 * otherwise rethrown on a later task.
 *
 * @param record The layer being dismissed.
 * @param reason The dismissal reason passed to `onDismiss`.
 * @param event The originating event, when there is one.
 */
export function dispatchDismiss(record: LayerRecord, reason: DismissReason, event?: Event): void {
  if (record.released) {
    return;
  }

  try {
    record.options.onDismiss(reason, event);
  } catch (error) {
    reportLayerError(error);
  }
}

/**
 * Remove a record from the stack, cascading to open descendants (§4.6).
 *
 * Steps: notify descendants deepest first with `"parent-dismissed"`, mark and
 * splice the record, re-parent direct children that ignored the cascade (D4,
 * with one dev warning each), then notify subscribers once. `release()` calls
 * this; `pruneDisconnectedLayers` reuses it for E10.
 *
 * The record's own `onDismiss` is never called here: the component already
 * decided to close (§4 rule 5).
 *
 * @param state The registry the layer belongs to.
 * @param record The layer to remove.
 */
export function releaseRecord(state: LayersState, record: LayerRecord): void {
  if (record.released) {
    return;
  }

  for (const descendant of descendantsDeepestFirst(state, record)) {
    if (descendant.released) {
      continue;
    }
    dispatchDismiss(descendant, "parent-dismissed");
  }

  record.released = true;
  const index = state.stack.indexOf(record);
  if (index !== -1) {
    state.stack.splice(index, 1);
  }

  const parent = record.options.parent;
  for (const child of state.stack) {
    if (child.released || child.options.parent !== record.handle) {
      continue;
    }

    child.options.parent = parent;
    warnOrphanLayer(child, parent);
  }

  notifyLayerSubscribers(state);
}

/**
 * D4: report a child that ignored the `parent-dismissed` cascade.
 *
 * The dev gate is inlined rather than stored in a variable: esbuild folds the
 * condition and removes the whole block, message text included, from production
 * bundles (Q6).
 */
function warnOrphanLayer(child: LayerRecord, parent: LayerHandle | null): void {
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `layer-orphan:${child.id}`,
      () =>
        `Layer "${child.id}" ignored "parent-dismissed" and was re-parented to ` +
        `${parent === null ? "the root" : `"${parent.id}"`} (D4).`,
    );
  }
}

/**
 * E10: report a layer that was pruned because its element left the DOM.
 *
 * Same inlined dev gate as {@link warnOrphanLayer} (Q6).
 */
function warnPrunedLayer(record: LayerRecord): void {
  if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
    devWarn(
      `layer-pruned:${record.id}`,
      () => `Layer "${record.id}" was removed from the DOM without release(); pruning it (E10).`,
    );
  }
}

/**
 * E10: release layers whose element was removed from the DOM without
 * `release()`.
 *
 * Runs at the start of every dismissal event, so the new top layer receives the
 * event. A source that resolves to `null` is "not mounted yet" and is kept. The
 * pruned layer gets no `onDismiss` of its own (D5); one dev warning is emitted
 * per layer.
 *
 * `isConnected` is a property read, not a layout read, so this stays cheap on
 * the hot path (P3).
 *
 * @param state The registry to prune.
 */
export function pruneDisconnectedLayers(state: LayersState): void {
  // oxlint-disable-next-line unicorn/no-useless-spread -- pruning mutates the stack
  for (const record of [...state.stack]) {
    if (record.released) {
      continue;
    }

    const element = resolveElement(record.options.element);
    if (element === null || isConnected(element)) {
      continue;
    }

    warnPrunedLayer(record);
    releaseRecord(state, record);
  }
}

/**
 * Inside region of a layer: its own `element` and `inside` sources plus the
 * regions of every descendant, portaled or not (§4 rule 2, E12).
 *
 * Sources are resolved once per call, which the event handlers do once per
 * event.
 *
 * @param record The layer to collect regions for.
 * @param state The registry the layer belongs to.
 */
export function getRegionElements(record: LayerRecord, state: LayersState): Element[] {
  const elements: Element[] = [];
  collectRegion(record, elements);

  for (const descendant of descendantsDeepestFirst(state, record)) {
    collectRegion(descendant, elements);
  }

  return elements;
}

function collectRegion(record: LayerRecord, target: Element[]): void {
  const element = resolveElement(record.options.element);
  if (element !== null) {
    target.push(element);
  }

  for (const source of record.options.inside) {
    const inside = resolveElement(source);
    if (inside !== null) {
      target.push(inside);
    }
  }
}

/**
 * Whether a composed event path contains one of the layer's region elements
 * (D6). Handles shadow DOM and portaled children because `composedPath()` spans
 * shadow roots.
 *
 * @param record The layer to test.
 * @param path `event.composedPath()` computed once by the caller.
 * @param state The registry the layer belongs to.
 */
export function isInsideLayer(
  record: LayerRecord,
  path: readonly EventTarget[],
  state: LayersState,
  regions: readonly Element[] = getRegionElements(record, state),
): boolean {
  return regions.some((element) => pathContainsElement(path, element));
}

/**
 * Whether a target node is inside a layer's region (D6).
 *
 * Prefer the composed-path variant during events; this one serves callers that
 * only have a target node (focus-outside checks).
 *
 * @param record The layer to test.
 * @param target The event target (or focused node).
 * @param state The registry the layer belongs to.
 * @param regions Precomputed region elements, to avoid resolving twice.
 */
export function isInsideLayerTarget(
  record: LayerRecord,
  target: EventTarget | null,
  state: LayersState,
  regions: readonly Element[] = getRegionElements(record, state),
): boolean {
  if (target === null) {
    return false;
  }

  const node = target as Node;
  if (typeof node.nodeType !== "number") {
    return false;
  }

  // E22: a target inside a layer's shadow tree is still inside the layer.
  return regions.some((element) => composedContains(element, node));
}
