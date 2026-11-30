import { isImeComposing } from "../internal/index.js";

/**
 * Options for {@link createCompositionGuard}.
 */
export type CompositionGuardOptions = {
  /** Called when a composition starts. */
  onStart?: () => void;
  /** Called on every `compositionupdate`, with the marked text. */
  onUpdate?: (text: string) => void;
  /** Called when a composition ends, with the text the IME committed. */
  onEnd?: (text: string) => void;
};

/**
 * One input's composition state (E30, E31).
 *
 * @example
 * const guard = createCompositionGuard(input, { onEnd: (text) => commit(text) });
 * input.addEventListener("keydown", (event) => {
 *   if (guard.composing || guard.justEnded(event)) return;
 *   handle(event);
 * });
 */
export type CompositionGuard = {
  /** Whether a composition is open right now. */
  readonly composing: boolean;
  /** The text the IME has reported so far (the marked text). */
  readonly data: string;
  /**
   * Whether this key belongs to a composition that **just** ended.
   *
   * Safari fires `compositionend` before the `keydown` of the committing Enter,
   * so a naive `isComposing` check lets that Enter submit. The flag stays true
   * for the rest of the current task and clears on the next one.
   */
  justEnded(event?: KeyboardEvent): boolean;
  /** Remove the listeners; later calls are no-ops. */
  destroy(): void;
};

/**
 * Track composition on one element.
 *
 * The guard attaches element-scoped listeners only (`compositionstart`,
 * `compositionupdate`, `compositionend`, `blur`): composition is per input, so
 * this is a stateless utility rather than page-wide state (D20, spec §7).
 * Every engine key path shares one definition of "composing" through
 * `isImeComposing` (E2, E31).
 *
 * A blur during a composition ends it and reports the text once, so the field
 * commits exactly once.
 *
 * @param element The input, textarea, or contenteditable host.
 * @param options An `onEnd` callback for the committed text.
 * @returns The guard.
 */
export function createCompositionGuard(
  element: HTMLElement,
  options: CompositionGuardOptions = {},
): CompositionGuard {
  let composing = false;
  let data = "";
  let ended = false;
  let endedTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const markEnded = (): void => {
    ended = true;
    if (endedTimer !== null) {
      clearTimeout(endedTimer);
    }
    // Clear on the next task: a keydown dispatched in the same task as
    // `compositionend` still belongs to the composition (E30).
    endedTimer = setTimeout(() => {
      ended = false;
      endedTimer = null;
    }, 0);
  };

  const onStart = (): void => {
    composing = true;
    data = "";
    options.onStart?.();
  };

  const onUpdate = (event: Event): void => {
    data = (event as CompositionEvent).data ?? data;
    options.onUpdate?.(data);
  };

  const onEnd = (event: Event): void => {
    composing = false;
    data = (event as CompositionEvent).data ?? data;
    markEnded();
    options.onEnd?.(data);
  };

  const onBlur = (): void => {
    if (!composing) {
      return;
    }
    composing = false;
    markEnded();
    options.onEnd?.(data);
  };

  element.addEventListener("compositionstart", onStart);
  element.addEventListener("compositionupdate", onUpdate);
  element.addEventListener("compositionend", onEnd);
  element.addEventListener("blur", onBlur);

  return {
    get composing() {
      return composing;
    },
    get data() {
      return data;
    },
    justEnded(): boolean {
      // The event argument is accepted for call-site symmetry with
      // `isImeComposing`; the flag is time-based, not event-based.
      return !destroyed && ended;
    },
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      composing = false;
      ended = false;
      if (endedTimer !== null) {
        clearTimeout(endedTimer);
        endedTimer = null;
      }
      element.removeEventListener("compositionstart", onStart);
      element.removeEventListener("compositionupdate", onUpdate);
      element.removeEventListener("compositionend", onEnd);
      element.removeEventListener("blur", onBlur);
    },
  };
}

export { isImeComposing };
