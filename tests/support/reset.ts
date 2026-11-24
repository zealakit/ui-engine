import { stateKey } from "../../dist/internal/index.js";

type ListenerCleanups = {
  keydown?: (() => void) | null;
  pointerdown?: (() => void) | null;
};

type LayersLike = {
  listeners?: ListenerCleanups;
};

type FocusScopesLike = {
  stack?: { focusOutTimer?: ReturnType<typeof setTimeout> | null }[];
  tracking?: {
    keydown?: (() => void) | null;
    pointerdown?: (() => void) | null;
    focusin?: (() => void) | null;
    resetTimer?: ReturnType<typeof setTimeout> | null;
  };
  listeners?: {
    keydown?: (() => void) | null;
    focusin?: (() => void) | null;
    focusout?: (() => void) | null;
  };
};

const store = globalThis as unknown as Record<symbol, unknown>;

/**
 * Reset the page-global kernel state between tests.
 *
 * Shared listeners are detached before their state is dropped, otherwise a
 * leftover `document` listener from an unreleased layer would keep firing
 * against a state object no test can reach. The `ids` counter is deliberately
 * **not** reset: dev warnings deduplicate by layer id, and keeping the counter
 * monotonic keeps those keys unique across the tests in one file.
 */
export function resetGlobalState(): void {
  detachLayerListeners();
  detachFocusScopeListeners();
  delete store[stateKey("announcer")];
  delete store[stateKey("layers")];
  delete store[stateKey("focus-scopes")];
  delete store[stateKey("scroll-lock")];
  delete store[stateKey("listeners")];
  document.body.replaceChildren();
}

function detachFocusScopeListeners(): void {
  const state = store[stateKey("focus-scopes")] as FocusScopesLike | undefined;
  if (typeof state !== "object" || state === null) {
    return;
  }

  const cleanups = [
    state.listeners?.keydown,
    state.listeners?.focusin,
    state.listeners?.focusout,
    state.tracking?.keydown,
    state.tracking?.pointerdown,
    state.tracking?.focusin,
  ];

  for (const cleanup of cleanups) {
    if (typeof cleanup !== "function") {
      continue;
    }
    try {
      cleanup();
    } catch {
      // A cleanup from a foreign copy may throw; the state is dropped anyway.
    }
  }

  const timer = state.tracking?.resetTimer;
  if (timer !== null && timer !== undefined) {
    clearTimeout(timer);
  }

  for (const record of state.stack ?? []) {
    if (record.focusOutTimer !== null && record.focusOutTimer !== undefined) {
      clearTimeout(record.focusOutTimer);
    }
  }
}

/**
 * Reset the page-global id counter.
 *
 * Kept separate from {@link resetGlobalState} so dev-warning keys stay unique
 * across tests; id-focused tests call this themselves.
 */
export function resetIds(): void {
  delete store[stateKey("ids")];
}

function detachLayerListeners(): void {
  const state = store[stateKey("layers")] as LayersLike | undefined;
  const listeners = state?.listeners;
  if (typeof listeners !== "object" || listeners === null) {
    return;
  }

  for (const cleanup of [listeners.keydown, listeners.pointerdown]) {
    if (typeof cleanup !== "function") {
      continue;
    }
    try {
      cleanup();
    } catch {
      // A cleanup from a foreign copy may throw; the state is dropped anyway.
    }
  }
}

/** Collected warning output with a restore hook. */
export type WarningCapture = {
  warnings: string[];
  restore: () => void;
};

/**
 * Capture `console.warn` calls made during a test.
 *
 * Always restore: `t.after(capture.restore)`.
 */
export function captureWarnings(): WarningCapture {
  const original = console.warn;
  const warnings: string[] = [];

  console.warn = (...args: unknown[]): void => {
    warnings.push(args.map((value) => String(value)).join(" "));
  };

  return {
    warnings,
    restore: () => {
      console.warn = original;
    },
  };
}
