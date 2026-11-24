import { getGlobalState } from "./global-state.js";
import { nextId } from "./ids.js";

/**
 * A CSS property captured before the first lock and restored exactly on the
 * last release.
 */
type SavedProperty = {
  value: string;
  priority: string;
};

/** The page values saved when the first lock is acquired (§13.7). */
type SavedInteractionStyles = {
  cursor: SavedProperty;
  userSelect: SavedProperty;
  webkitUserSelect: SavedProperty;
};

/** What one held lock currently asks for. */
type InteractionLockRequest = {
  cursor: string | null;
  userSelect: string | null;
  gestureId: string | null;
};

/** Protocol v1 `interaction-lock` state (§13.7, X24). */
type InteractionLockState = {
  count: number;
  cursor: string | null;
  saved: SavedInteractionStyles | null;
  owners: Map<string, InteractionLockRequest>;
};

/**
 * Options for {@link acquireInteractionLock}.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type InteractionLockOptions = {
  /** Cursor to apply while the gesture runs, e.g. `"grabbing"`. */
  cursor?: string | null;
  /**
   * `user-select` value to apply on `body`. Defaults to `"none"` so a drag does
   * not select text.
   */
  userSelect?: string | null;
  /**
   * The gesture claim this lock belongs to (§13). Cancelling or pruning that
   * gesture releases the lock automatically, so a lost pointer can never leave
   * the page locked.
   */
  gestureId?: string | null;
};

/**
 * A held page-wide interaction lock (§13.7).
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export type InteractionLock = {
  /** Page-unique id, `zealakit-lock-<n>`. */
  readonly id: string;
  /** Change what this lock requests; later requests win while they are held. */
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  /** Release the lock; idempotent, and the last release restores the page. */
  release(): void;
};

function isSavedProperty(value: unknown): value is SavedProperty {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const property = value as Partial<SavedProperty>;
  return typeof property.value === "string" && typeof property.priority === "string";
}

function isSavedStyles(value: unknown): value is SavedInteractionStyles {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const styles = value as Partial<SavedInteractionStyles>;
  return (
    isSavedProperty(styles.cursor) &&
    isSavedProperty(styles.userSelect) &&
    isSavedProperty(styles.webkitUserSelect)
  );
}

function isRequest(value: unknown): value is InteractionLockRequest {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const request = value as Partial<InteractionLockRequest>;
  return (
    (request.cursor === null || typeof request.cursor === "string") &&
    (request.userSelect === null || typeof request.userSelect === "string") &&
    (request.gestureId === null || typeof request.gestureId === "string")
  );
}

function isLockState(state: InteractionLockState): boolean {
  const candidate = state as Partial<InteractionLockState>;
  if (typeof candidate.count !== "number" || !Number.isFinite(candidate.count)) {
    return false;
  }
  if (candidate.count < 0) {
    return false;
  }
  if (candidate.cursor !== null && typeof candidate.cursor !== "string") {
    return false;
  }
  if (candidate.saved !== null && !isSavedStyles(candidate.saved)) {
    return false;
  }
  if (!(candidate.owners instanceof Map)) {
    return false;
  }
  for (const request of candidate.owners.values()) {
    if (!isRequest(request)) {
      return false;
    }
  }
  return true;
}

function createLockState(): InteractionLockState {
  return { count: 0, cursor: null, saved: null, owners: new Map() };
}

/** The page-wide interaction-lock state. */
function getLockState(): InteractionLockState {
  return getGlobalState<InteractionLockState>("interaction-lock", createLockState, isLockState);
}

/** Read one inline style property the way it must be restored later. */
function readProperty(element: HTMLElement, property: string): SavedProperty {
  return {
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  };
}

/** Restore one inline style property exactly: empty value means "absent". */
function restoreProperty(element: HTMLElement, property: string, saved: SavedProperty): void {
  if (saved.value === "") {
    element.style.removeProperty(property);
    return;
  }
  element.style.setProperty(property, saved.value, saved.priority);
}

/** The request that wins the write: the most recently added or updated lock. */
function winningRequest(state: InteractionLockState): InteractionLockRequest | null {
  let winner: InteractionLockRequest | null = null;
  for (const request of state.owners.values()) {
    winner = request;
  }
  return winner;
}

/**
 * Apply the current winner to the page with CSSOM only (S2).
 *
 * Writes go to `documentElement` (cursor) and `body` (user-select) with
 * `important` so an app rule cannot win a specificity fight mid-drag.
 */
function applyStyles(state: InteractionLockState): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  const body = document.body ?? root;
  const winner = winningRequest(state);

  if (winner?.cursor === null || winner === null) {
    root.style.removeProperty("cursor");
  } else {
    root.style.setProperty("cursor", winner.cursor, "important");
  }

  if (winner?.userSelect === null || winner === null) {
    body.style.removeProperty("user-select");
    body.style.removeProperty("-webkit-user-select");
  } else {
    body.style.setProperty("user-select", winner.userSelect, "important");
    body.style.setProperty("-webkit-user-select", winner.userSelect, "important");
  }
}

/** Put the page back exactly as it was before the first acquire. */
function restoreStyles(state: InteractionLockState): void {
  if (typeof document === "undefined") {
    return;
  }
  const saved = state.saved;
  if (saved === null) {
    return;
  }
  const root = document.documentElement;
  const body = document.body ?? root;
  restoreProperty(root, "cursor", saved.cursor);
  restoreProperty(body, "user-select", saved.userSelect);
  restoreProperty(body, "-webkit-user-select", saved.webkitUserSelect);
}

/**
 * Acquire the page-wide cursor and text-selection lock (§13.7).
 *
 * The first acquire saves `documentElement`'s cursor and `body`'s
 * `user-select`/`-webkit-user-select`; later acquires only increase the count.
 * The last release restores those exact values, including an empty value and
 * the original priority, so nested drags from two packages (or two engine
 * copies) can never leave the page locked or unlocked by mistake.
 *
 * Adds no listener and no timer (P1), and never touches `document` during SSR.
 *
 * @param options The cursor, the user-select value and the owning gesture.
 * @returns The lock; `release()` is idempotent.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function acquireInteractionLock(options: InteractionLockOptions = {}): InteractionLock {
  const state = getLockState();

  if (state.count === 0 || state.saved === null) {
    state.saved = {
      cursor:
        typeof document === "undefined"
          ? { value: "", priority: "" }
          : readProperty(document.documentElement, "cursor"),
      userSelect:
        typeof document === "undefined"
          ? { value: "", priority: "" }
          : readProperty(document.body ?? document.documentElement, "user-select"),
      webkitUserSelect:
        typeof document === "undefined"
          ? { value: "", priority: "" }
          : readProperty(document.body ?? document.documentElement, "-webkit-user-select"),
    };
  }

  const id = nextId("lock");
  const request: InteractionLockRequest = {
    cursor: options.cursor ?? null,
    userSelect: options.userSelect === undefined ? "none" : options.userSelect,
    gestureId: options.gestureId ?? null,
  };
  state.owners.set(id, request);
  state.count += 1;
  state.cursor = request.cursor;
  applyStyles(state);

  let released = false;
  return {
    id,
    update(next): void {
      if (released || !state.owners.has(id)) {
        return;
      }
      const current = state.owners.get(id);
      if (current === undefined) {
        return;
      }
      const updated: InteractionLockRequest = {
        cursor: next.cursor === undefined ? current.cursor : next.cursor,
        userSelect: next.userSelect === undefined ? current.userSelect : next.userSelect,
        gestureId: current.gestureId,
      };
      // Re-insert so "last request wins" tracks the update order.
      state.owners.delete(id);
      state.owners.set(id, updated);
      state.cursor = updated.cursor;
      applyStyles(state);
    },
    release(): void {
      if (released) {
        return;
      }
      released = true;
      if (!state.owners.delete(id)) {
        return;
      }
      state.count = Math.max(0, state.count - 1);
      if (state.count === 0) {
        restoreStyles(state);
        state.saved = null;
        state.cursor = null;
        return;
      }
      const winner = winningRequest(state);
      state.cursor = winner?.cursor ?? null;
      applyStyles(state);
    },
  };
}

/**
 * Release every lock that belongs to a gesture (§13.7 rule 4).
 *
 * Called by the gesture coordinator when a claim is cancelled or pruned, so a
 * crashed drag cannot leave the cursor and text selection locked.
 *
 * @param gestureId The claim id whose locks should be released.
 *
 * @internal Internal to Zealakit packages; no SemVer guarantee (D36).
 */
export function releaseInteractionLocksFor(gestureId: string): void {
  const state = getLockState();
  let released = false;
  // oxlint-disable-next-line unicorn/no-useless-spread -- the loop deletes while iterating
  for (const [id, request] of [...state.owners.entries()]) {
    if (request.gestureId !== gestureId) {
      continue;
    }
    state.owners.delete(id);
    released = true;
  }
  if (!released) {
    return;
  }
  // `count` mirrors `owners.size` by construction (one entry per held lock).
  state.count = state.owners.size;
  if (state.count === 0) {
    restoreStyles(state);
    state.saved = null;
    state.cursor = null;
    return;
  }
  state.cursor = winningRequest(state)?.cursor ?? null;
  applyStyles(state);
}
