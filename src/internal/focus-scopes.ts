import type {
  Cleanup,
  ElementSource,
  FocusInitialTarget,
  FocusScopeHandle,
  FocusScopeOptions,
  LayerHandle,
  Modality,
} from "../types/index.js";
import { getGlobalState } from "./global-state.js";
import { reportLayerError } from "./report.js";
import { addFocusInListener, addKeydownListener, addPointerdownListener } from "./listener-hub.js";

/**
 * One focus scope. Internal: components only see the {@link FocusScopeHandle}.
 */
export type FocusScopeRecord = {
  id: string;
  handle: FocusScopeHandle;
  options: NormalizedFocusScopeOptions;
  active: boolean;
  paused: boolean;
  /**
   * The saved or explicit return target. `ElementSource` covers both forms: a
   * captured element and a getter passed as `returnFocus`. Cleared on
   * deactivate so no element reference survives (P4).
   */
  restoreTarget: ElementSource | null;
  /** Last element focused inside the container; used by the trap guard. */
  lastFocused: HTMLElement | null;
  /** Pending E8 iframe check; cancelled on deactivate (P1). */
  focusOutTimer: ReturnType<typeof setTimeout> | null;
};

/** Focus scope options with defaults applied. */
export type NormalizedFocusScopeOptions = {
  container: ElementSource;
  trap: boolean;
  initialFocus: FocusInitialTarget;
  returnFocus: boolean | ElementSource;
  layer: LayerHandle | null;
};

/** Receives every modality change. */
export type ModalitySubscriber = (modality: Modality) => void;

/**
 * Built-in modality listeners. Kept apart from `listeners` because they belong
 * to modality tracking, which stops when the last subscriber leaves (P1).
 */
export type ModalityTrackingState = {
  keydown: Cleanup | null;
  pointerdown: Cleanup | null;
  focusin: Cleanup | null;
  /** Pending D17 reset timer; cleared with the tracking. */
  resetTimer: ReturnType<typeof setTimeout> | null;
};

/** Shared page listeners owned by focus scopes; filled by plan 02 part 3. */
export type FocusScopeListenerCleanups = {
  keydown: Cleanup | null;
  focusin: Cleanup | null;
  focusout: Cleanup | null;
};

/**
 * Focus scope registry, protocol v1 (spec §3 rule 2).
 *
 * Additive-only after 1.0: `stack` is ordered bottom → top of activation,
 * `modality` is the last input kind (D7), `tracking*` drives the shared modality
 * listeners, and `listeners` holds the trap/focus listener cleanups so copies
 * share one owner.
 */
export type FocusScopesState = {
  stack: FocusScopeRecord[];
  modality: Modality;
  modalitySubscribers: Set<ModalitySubscriber>;
  trackingRetainers: number;
  tracking: ModalityTrackingState;
  /** D17: whether an input event happened in the current task. */
  hadInputInTask: boolean;
  listeners: FocusScopeListenerCleanups;
};

/** Create an empty registry; used as the `getGlobalState` factory. */
export function createFocusScopesState(): FocusScopesState {
  return {
    stack: [],
    modality: "keyboard",
    modalitySubscribers: new Set<ModalitySubscriber>(),
    trackingRetainers: 0,
    tracking: { keydown: null, pointerdown: null, focusin: null, resetTimer: null },
    hadInputInTask: false,
    listeners: { keydown: null, focusin: null, focusout: null },
  };
}

/**
 * Cross-realm shape guard for the `focus-scopes` state (S3).
 *
 * Same pattern as the layer and listener states: method checks instead of
 * `instanceof`, so state written by another realm or a buggy build is replaced
 * rather than trusted. Extra fields stay allowed for additive changes.
 */
function isFocusScopesState(state: FocusScopesState): boolean {
  const candidate = state as Partial<FocusScopesState>;

  if (!Array.isArray(candidate.stack)) {
    return false;
  }

  if (
    candidate.modality !== "keyboard" &&
    candidate.modality !== "pointer" &&
    candidate.modality !== "virtual"
  ) {
    return false;
  }

  const subscribers = candidate.modalitySubscribers;
  if (
    subscribers === undefined ||
    typeof subscribers.add !== "function" ||
    typeof subscribers.delete !== "function" ||
    typeof subscribers.has !== "function"
  ) {
    return false;
  }

  if (typeof candidate.trackingRetainers !== "number") {
    return false;
  }

  const tracking = candidate.tracking;
  if (typeof tracking !== "object" || tracking === null) {
    return false;
  }
  if (
    !("keydown" in tracking) ||
    !("pointerdown" in tracking) ||
    !("focusin" in tracking) ||
    !("resetTimer" in tracking)
  ) {
    return false;
  }

  const listeners = candidate.listeners;
  if (typeof listeners !== "object" || listeners === null) {
    return false;
  }

  return "keydown" in listeners && "focusin" in listeners && "focusout" in listeners;
}

/**
 * Read the page-wide focus scope registry, creating it on first use.
 *
 * SSR-safe: it only touches `globalThis`; the empty registry holds no DOM
 * references.
 */
export function getFocusScopesState(): FocusScopesState {
  return getGlobalState<FocusScopesState>(
    "focus-scopes",
    createFocusScopesState,
    isFocusScopesState,
  );
}

/**
 * Merge defaults into new focus scope options.
 *
 * Used by `createFocusScope`; every optional field defaults to its §5 value
 * (`trap: false`, `initialFocus: "first"`, `returnFocus: true`, no `layer`).
 *
 * @param options New options.
 * @param previous Previously normalized options, when reusing a record.
 * @returns Options with every default applied.
 * @throws TypeError When no `container` is provided. `null` is valid (not
 *   mounted yet); `undefined` is a programming error.
 */
export function normalizeFocusScopeOptions(
  options: Partial<FocusScopeOptions>,
  previous?: NormalizedFocusScopeOptions,
): NormalizedFocusScopeOptions {
  const container = options.container === undefined ? previous?.container : options.container;
  if (container === undefined) {
    throw new TypeError("[@zealakit/ui-engine] createFocusScope requires a container.");
  }

  return {
    container,
    trap: options.trap ?? previous?.trap ?? false,
    initialFocus: options.initialFocus ?? previous?.initialFocus ?? "first",
    returnFocus: options.returnFocus ?? previous?.returnFocus ?? true,
    layer: options.layer === undefined ? (previous?.layer ?? null) : options.layer,
  };
}

/** The top of the scope stack, or `null` when nothing is active. */
export function getTopScope(state: FocusScopesState): FocusScopeRecord | null {
  const top = state.stack[state.stack.length - 1];
  return top === undefined || !top.active ? null : top;
}

/**
 * Change the page-wide modality, notifying subscribers only when the value
 * actually changes.
 *
 * @param state The registry to update.
 * @param modality The new modality.
 */
export function setModality(state: FocusScopesState, modality: Modality): void {
  if (state.modality === modality) {
    return;
  }

  state.modality = modality;
  // oxlint-disable-next-line unicorn/no-useless-spread -- subscribers may unsubscribe mid-dispatch
  for (const subscriber of [...state.modalitySubscribers]) {
    try {
      subscriber(modality);
    } catch (error) {
      reportLayerError(error);
    }
  }
}

/**
 * Start modality tracking if it is not already running (P1).
 *
 * The first retainer subscribes the three shared listeners; later retainers only
 * bump a counter.
 */
export function retainModalityTracking(): void {
  const state = getFocusScopesState();
  state.trackingRetainers += 1;
  if (state.trackingRetainers > 1) {
    return;
  }

  state.tracking.keydown = addKeydownListener((event) => trackingKeydown(state, event), {
    passive: true,
  });
  state.tracking.pointerdown = addPointerdownListener(
    (event) => trackingPointerdown(state, event),
    {
      passive: true,
    },
  );
  state.tracking.focusin = addFocusInListener(() => trackingFocusIn(state));
}

/**
 * Stop modality tracking when the last retainer leaves.
 *
 * Detaches the shared listeners, clears the pending D17 timer, and resets the
 * in-task flag, so an idle engine owns no listeners and no timers (P1).
 */
export function releaseModalityTracking(): void {
  const state = getFocusScopesState();
  if (state.trackingRetainers === 0) {
    return;
  }

  state.trackingRetainers -= 1;
  if (state.trackingRetainers > 0) {
    return;
  }

  state.tracking.keydown?.();
  state.tracking.keydown = null;
  state.tracking.pointerdown?.();
  state.tracking.pointerdown = null;
  state.tracking.focusin?.();
  state.tracking.focusin = null;
  clearInputResetTimer(state);
  state.hadInputInTask = false;
}

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta"]);

/**
 * D17/§5.5: a key press means keyboard input, except modifier-only presses and
 * shortcuts, which must not flip the ring mode (a `Ctrl`+click stays pointer).
 */
function trackingKeydown(state: FocusScopesState, event: KeyboardEvent): void {
  markInputInTask(state);

  if (MODIFIER_KEYS.has(event.key) || event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }

  setModality(state, "keyboard");
}

/** §5.5: any pointer press means pointer input. */
function trackingPointerdown(state: FocusScopesState, event: PointerEvent): void {
  if (event.isPrimary === false) {
    return;
  }

  markInputInTask(state);
  setModality(state, "pointer");
}

/** D17: focus with no input in the same task comes from the virtual cursor. */
function trackingFocusIn(state: FocusScopesState): void {
  if (state.hadInputInTask) {
    return;
  }

  setModality(state, "virtual");
}

/**
 * Record that input happened in this task, and reset the flag on a later task.
 *
 * One pending reset at a time: several events in the same task share it. The
 * timer is stored so releasing tracking can cancel it (P1).
 */
function markInputInTask(state: FocusScopesState): void {
  state.hadInputInTask = true;

  if (state.tracking.resetTimer !== null) {
    return;
  }

  state.tracking.resetTimer = setTimeout(() => {
    state.tracking.resetTimer = null;
    state.hadInputInTask = false;
  }, 0);
}

function clearInputResetTimer(state: FocusScopesState): void {
  if (state.tracking.resetTimer === null) {
    return;
  }

  clearTimeout(state.tracking.resetTimer);
  state.tracking.resetTimer = null;
}
