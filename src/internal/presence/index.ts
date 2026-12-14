/**
 * Exit presence: wait for the CSS/WAAPI animations on an element, then tear it
 * down.
 *
 * Consumers (overlay, notice, disclosure, omniselect, and the new packages) all
 * need the same three answers: when does an exit finish, what if nothing is
 * animating, and what if an animation never ends. The rules are E32–E36.
 *
 * Stateless utility (D20): no page-global state, no listeners beyond the calling
 * element, and nothing is touched at import time.
 */

/** Default safety timeout: a stuck animation must never keep a node forever. */
export const DEFAULT_EXIT_TIMEOUT_MS = 1000;

/**
 * Options for {@link waitForExit}.
 */
export type WaitForExitOptions = {
  /**
   * Safety net in milliseconds. Defaults to {@link DEFAULT_EXIT_TIMEOUT_MS}.
   * Notice passes 10 000 because its toast animations are long.
   */
  timeout?: number;
  /**
   * Also watch animations on descendants, not only on the element itself.
   * Defaults to `false`.
   */
  subtree?: boolean;
  /**
   * Run the consumer's own exit animation instead of measuring CSS/WAAPI
   * animations. Notice uses this for its JavaScript animation engine; the
   * promise it returns is raced against the same safety timeout.
   */
  run?: () => Promise<void>;
};

/**
 * Options for {@link createPresence}.
 */
export type PresenceOptions = {
  /** Called exactly once when the exit finishes (not after `cancel()`). */
  onExitComplete: () => void;
  /** Safety net in milliseconds. Defaults to {@link DEFAULT_EXIT_TIMEOUT_MS}. */
  timeout?: number;
  /** Watch descendant animations too. Defaults to `false`. */
  subtree?: boolean;
  /** Run the consumer's own exit animation instead of measuring animations. */
  run?: () => Promise<void>;
};

/**
 * A handle over one element's exit.
 */
export type Presence = {
  /** Start waiting; a no-op while an exit is already pending. */
  exit(): void;
  /** Abandon a pending exit: `onExitComplete` will not be called (E34). */
  cancel(): void;
  /** Cancel and drop the handle; idempotent. */
  destroy(): void;
};

/** Whether a running animation has a finite end time (E33). */
function isFiniteAnimation(animation: Animation): boolean {
  const timing = animation.effect?.getComputedTiming();
  if (timing === undefined) {
    return false;
  }
  // An infinite iteration count reports `Infinity` as its end time.
  return timing.endTime !== undefined && Number.isFinite(timing.endTime);
}

/** Resolve when every finite animation on the element settles (E32, E33). */
function animationsSettled(element: Element, subtree: boolean): Promise<unknown> | null {
  const getAnimations = (
    element as Element & { getAnimations?: (options?: { subtree?: boolean }) => Animation[] }
  ).getAnimations;
  if (typeof getAnimations !== "function") {
    return null;
  }
  const running = getAnimations.call(element, { subtree });
  if (running.length === 0) {
    // Nothing is animating at all: resolve in the same task without a timer (E32).
    return null;
  }
  const finite = running.filter(isFiniteAnimation);
  if (finite.length === 0) {
    // Only infinite animations: they never settle, so the safety timeout is
    // what ends the wait (E33).
    return new Promise<unknown>(() => {});
  }
  return Promise.allSettled(finite.map((animation) => animation.finished));
}

function waitForExitInternal(
  element: Element,
  options: WaitForExitOptions = {},
): { promise: Promise<void>; cancel: () => void } {
  const timeout = options.timeout ?? DEFAULT_EXIT_TIMEOUT_MS;
  if (options.run !== undefined) {
    let runPromise: Promise<unknown>;
    try {
      runPromise = Promise.resolve(options.run());
    } catch {
      return { promise: Promise.resolve(), cancel: () => {} };
    }
    return withTimeout(
      runPromise.then(
        () => undefined,
        () => undefined,
      ),
      timeout,
    );
  }
  const work = animationsSettled(element, options.subtree ?? false);
  if (work === null) {
    return { promise: Promise.resolve(), cancel: () => {} };
  }
  return withTimeout(
    work.then(
      () => undefined,
      () => undefined,
    ),
    timeout,
  );
}

/**
 * Wait for an element's exit animations.
 *
 * - No animation at all: resolves in the same task (E32), no timer.
 * - Finite animations: resolves when they all settle.
 * - Infinite animations: ignored; the safety timeout is what ends the wait (E33).
 * - The element is removed mid-wait: the timeout still resolves, once (E35).
 * - `prefers-reduced-motion` is the package's decision; presence only waits for
 *   whatever is actually running (E36).
 *
 * @param element The element that is leaving.
 * @param options Safety timeout and whether descendant animations count.
 * @returns A promise that never rejects.
 */
export function waitForExit(element: Element, options: WaitForExitOptions = {}): Promise<void> {
  return waitForExitInternal(element, options).promise;
}

/** Race a promise against the safety timeout, never leaving a timer behind. */
function withTimeout(
  work: Promise<void>,
  timeout: number,
): { promise: Promise<void>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolveRace: (() => void) | undefined;
  const capped = new Promise<void>((resolve) => {
    resolveRace = resolve;
    timer = setTimeout(resolve, timeout);
  });
  const cancel = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    resolveRace?.();
  };
  const promise = Promise.race([work, capped]).finally(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  });
  return { promise, cancel };
}

/**
 * Track one element's exit and call `onExitComplete` once.
 *
 * @param element The element that is leaving.
 * @param options The completion callback and the same timeout/subtree options.
 * @returns The presence handle.
 *
 * @example
 * const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
 * presence.exit();
 */
export function createPresence(element: Element, options: PresenceOptions): Presence {
  let pending = false;
  let destroyed = false;
  /** Bumped on cancel so an older wait cannot report a completion (E34). */
  let generation = 0;
  let cancelActiveWait: (() => void) | null = null;

  return {
    exit(): void {
      if (destroyed || pending) {
        return;
      }
      pending = true;
      const ticket = ++generation;
      const { promise, cancel } = waitForExitInternal(element, options);
      cancelActiveWait = cancel;
      void promise.then(() => {
        if (cancelActiveWait === cancel) {
          cancelActiveWait = null;
        }
        if (destroyed || ticket !== generation) {
          return;
        }
        pending = false;
        options.onExitComplete();
      });
    },
    cancel(): void {
      if (!pending) {
        return;
      }
      pending = false;
      generation += 1;
      cancelActiveWait?.();
      cancelActiveWait = null;
    },
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      pending = false;
      generation += 1;
      cancelActiveWait?.();
      cancelActiveWait = null;
    },
  };
}

export type {
  AnimationEasing,
  AnimationTiming,
  AnimationTimingFunction,
  ResolvedAnimationTiming,
} from "./animation.js";
