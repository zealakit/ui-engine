import type { Cleanup } from "../types/index.js";
import { getGlobalState } from "./global-state.js";
import { reportLayerError } from "./report.js";

/**
 * Options for a listener-hub subscription.
 */
export type ListenerOptions = {
  /**
   * `true` (the default) when the handler never calls
   * `event.preventDefault()`. Set `false` when it may need to cancel the
   * browser's default action; the hub then reattaches the shared listener as
   * non-passive for as long as a non-passive subscriber exists.
   */
  passive?: boolean;
};

type KeydownHandler = (event: KeyboardEvent) => void;
type PointerdownHandler = (event: PointerEvent) => void;
type FocusHandler = (event: FocusEvent) => void;

type ListenerType = "keydown" | "pointerdown" | "focusin" | "focusout";
type Listener = (event: Event) => void;

type Subscription = {
  handler: Listener;
  passive: boolean;
};

type ListenerHub = {
  subscriptions: Set<Subscription>;
  listener: Listener | null;
  passive: boolean;
};

type DocumentListeners = {
  keydown: ListenerHub;
  pointerdown: ListenerHub;
  /**
   * Optional so a document record written by an engine copy that predates focus
   * events stays usable (§3 rule 2, D8). `getDocumentListeners` adds them in
   * place instead of replacing the entry.
   */
  focusin?: ListenerHub;
  focusout?: ListenerHub;
};

type ListenersState = WeakMap<Document, DocumentListeners>;

const CAPTURE: Record<ListenerType, boolean> = {
  keydown: false,
  pointerdown: true,
  focusin: true,
  focusout: true,
};

const noop: Cleanup = () => {};

function createHub(): ListenerHub {
  return { subscriptions: new Set(), listener: null, passive: true };
}

function resolveDocument(): Document | null {
  return typeof document === "undefined" ? null : document;
}

/**
 * Cross-realm check for the page-global listener state.
 *
 * `instanceof WeakMap` fails when the state was created in an iframe realm;
 * `toStringTag` does not. The tag is spoofable, so the three methods the hub
 * actually calls must also be present. Rejecting a bad shape here means a
 * foreign global can never make `listeners.get` or `listeners.set` throw.
 */
function isListenersState(value: ListenersState): boolean {
  return (
    Object.prototype.toString.call(value) === "[object WeakMap]" &&
    typeof value.get === "function" &&
    typeof value.set === "function" &&
    typeof value.has === "function"
  );
}

/**
 * The `listeners` state is a `WeakMap` keyed by `Document`.
 *
 * One page normally has one document, so this is one hub per page. Keying by
 * document keeps iframes independent and lets detached documents be collected;
 * a plain `Map` would retain them forever.
 */
function getListenersState(): ListenersState {
  return getGlobalState<ListenersState>(
    "listeners",
    () => new WeakMap<Document, DocumentListeners>(),
    isListenersState,
  );
}

function getDocumentListeners(documentRef: Document): DocumentListeners {
  const listeners = getListenersState();
  const documentListeners = listeners.get(documentRef);
  if (documentListeners === undefined) {
    const created: DocumentListeners = {
      keydown: createHub(),
      pointerdown: createHub(),
      focusin: createHub(),
      focusout: createHub(),
    };
    listeners.set(documentRef, created);
    return created;
  }

  // Additive state shape (D8): an entry created before focus events existed
  // gains the two hubs without losing its existing subscribers.
  documentListeners.focusin ??= createHub();
  documentListeners.focusout ??= createHub();
  return documentListeners;
}

function getHub(documentRef: Document, type: ListenerType): ListenerHub {
  const listeners = getDocumentListeners(documentRef);

  switch (type) {
    case "keydown":
      return listeners.keydown;
    case "pointerdown":
      return listeners.pointerdown;
    case "focusin":
      listeners.focusin ??= createHub();
      return listeners.focusin;
    case "focusout":
      listeners.focusout ??= createHub();
      return listeners.focusout;
  }
}

function detach(documentRef: Document, type: ListenerType, hub: ListenerHub): void {
  if (hub.listener === null) {
    return;
  }

  documentRef.removeEventListener(type, hub.listener, CAPTURE[type]);
  hub.listener = null;
}

/**
 * Keep exactly one DOM listener per type, and choose its passivity from the
 * current subscribers. The listener is attached for the first subscriber and
 * detached after the last one leaves.
 */
function sync(documentRef: Document, type: ListenerType, hub: ListenerHub): void {
  if (hub.subscriptions.size === 0) {
    detach(documentRef, type, hub);
    return;
  }

  const passive = [...hub.subscriptions].every((subscription) => subscription.passive);
  if (hub.listener !== null && hub.passive === passive) {
    return;
  }

  detach(documentRef, type, hub);

  const listener: Listener = (event) => {
    // oxlint-disable-next-line unicorn/no-useless-spread -- handlers may unsubscribe mid-dispatch
    for (const subscription of [...hub.subscriptions]) {
      // A handler may unsubscribe itself or another handler during dispatch.
      if (!hub.subscriptions.has(subscription)) {
        continue;
      }
      try {
        subscription.handler(event);
      } catch (error) {
        reportLayerError(error);
      }
    }
  };

  hub.listener = listener;
  hub.passive = passive;
  documentRef.addEventListener(type, listener, { capture: CAPTURE[type], passive });
}

function subscribe(
  type: ListenerType,
  handler: Listener,
  options: ListenerOptions | undefined,
): Cleanup {
  const documentRef = resolveDocument();
  if (documentRef === null) {
    return noop;
  }

  const hub = getHub(documentRef, type);
  const subscription: Subscription = { handler, passive: options?.passive !== false };
  hub.subscriptions.add(subscription);
  sync(documentRef, type, hub);

  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    hub.subscriptions.delete(subscription);
    sync(documentRef, type, hub);
  };
}

/**
 * Receive every `keydown` on the page through one shared, bubble-phase
 * document listener.
 *
 * @param handler Called in subscription order for each `keydown`.
 * @param options Set `passive: false` only if the handler may prevent default.
 * @returns Idempotent cleanup that removes the subscription.
 *
 * @example
 * const stop = addKeydownListener((event) => {
 *   if (event.key === "Escape") dismiss();
 * });
 * stop();
 */
export function addKeydownListener(handler: KeydownHandler, options?: ListenerOptions): Cleanup {
  return subscribe("keydown", (event) => handler(event as KeyboardEvent), options);
}

/**
 * Receive every `pointerdown` on the page through one shared,
 * capture-phase document listener.
 *
 * Capture phase means the hub sees the press before any handler in the tree
 * can stop propagation.
 *
 * @param handler Called in subscription order for each `pointerdown`.
 * @param options Set `passive: false` only if the handler may prevent default.
 * @returns Idempotent cleanup that removes the subscription.
 */
export function addPointerdownListener(
  handler: PointerdownHandler,
  options?: ListenerOptions,
): Cleanup {
  return subscribe("pointerdown", (event) => handler(event as PointerEvent), options);
}

/**
 * Receive every `focusin` on the page through one shared, capture-phase
 * document listener.
 *
 * Spec §3 rule 5 names only `keydown` and `pointerdown`, but focus events follow
 * the same one-listener-per-type rule (P2, D8). Capture phase means a scope sees
 * the focus move before any component handler can stop it. The listener is
 * passive: focus events cannot be cancelled, and moving focus is done by
 * calling `focus()`, not by preventing the event.
 *
 * @param handler Called in subscription order for each `focusin`.
 * @returns Idempotent cleanup that removes the subscription.
 */
export function addFocusInListener(handler: FocusHandler): Cleanup {
  return subscribe("focusin", (event) => handler(event as FocusEvent), undefined);
}

/**
 * Receive every `focusout` on the page through one shared, capture-phase
 * document listener.
 *
 * Used to detect focus leaving the page (§8 E8, cross-origin iframes). Same
 * shared-listener rule as {@link addFocusInListener}.
 *
 * @param handler Called in subscription order for each `focusout`.
 * @returns Idempotent cleanup that removes the subscription.
 */
export function addFocusOutListener(handler: FocusHandler): Cleanup {
  return subscribe("focusout", (event) => handler(event as FocusEvent), undefined);
}
