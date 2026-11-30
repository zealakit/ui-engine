type AddCall = {
  type: string;
  capture: boolean;
  passive: boolean | undefined;
};

type ListenerSpy = {
  added: AddCall[];
  removed: AddCall[];
  restore: () => void;
};

type AddEventListenerLike = (
  type: string,
  listener: EventListenerOrEventListenerObject,
  options?: AddEventListenerOptions | boolean,
) => void;

function toCall(type: string, options?: AddEventListenerOptions | boolean): AddCall {
  if (typeof options === "boolean") {
    return { type, capture: options, passive: undefined };
  }
  return { type, capture: options?.capture === true, passive: options?.passive };
}

/**
 * Record every `document.addEventListener` / `removeEventListener` call while
 * the spy is active. Used by the P1/P2 listener-lifecycle tests.
 */
export function watchDocumentListeners(): ListenerSpy {
  const documentRef = document;
  const originalAdd = documentRef.addEventListener;
  const originalRemove = documentRef.removeEventListener;
  const added: AddCall[] = [];
  const removed: AddCall[] = [];

  const track =
    (calls: AddCall[]): AddEventListenerLike =>
    (type, _listener, options) => {
      calls.push(toCall(type, options));
    };

  const add = track(added);
  const remove = track(removed);

  Object.defineProperty(documentRef, "addEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      add(type, listener, options as AddEventListenerOptions | boolean | undefined);
      originalAdd.call(documentRef, type, listener, options as AddEventListenerOptions | boolean);
    },
  });
  Object.defineProperty(documentRef, "removeEventListener", {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
      remove(type, listener, options as AddEventListenerOptions | boolean | undefined);
      originalRemove.call(
        documentRef,
        type,
        listener,
        options as AddEventListenerOptions | boolean,
      );
    },
  });

  return {
    added,
    removed,
    restore: () => {
      Reflect.deleteProperty(documentRef, "addEventListener");
      Reflect.deleteProperty(documentRef, "removeEventListener");
    },
  };
}

/** Options for {@link pressKey}. */
export type KeyInit = {
  key?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  composing?: boolean;
  keyCode?: number;
};

/**
 * Dispatch a bubbling, cancelable `keydown` on `target`.
 *
 * `isComposing` and `keyCode` are defined on the instance because happy-dom's
 * `KeyboardEvent` init dictionary does not accept them reliably.
 */
export function pressKey(target: EventTarget = document.body, init: KeyInit = {}): KeyboardEvent {
  const event = new window.KeyboardEvent("keydown", {
    key: init.key ?? "Enter",
    bubbles: true,
    cancelable: true,
    shiftKey: init.shiftKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    metaKey: init.metaKey ?? false,
  });

  Object.defineProperty(event, "isComposing", {
    configurable: true,
    value: init.composing ?? false,
  });

  if (init.keyCode !== undefined) {
    Object.defineProperty(event, "keyCode", {
      configurable: true,
      value: init.keyCode,
    });
  }

  target.dispatchEvent(event);
  return event;
}

/** Options for {@link pressEscape}. */
export type EscapeInit = {
  composing?: boolean;
  keyCode?: number;
  key?: string;
};

/** Dispatch a bubbling, cancelable Escape `keydown` on `target`. */
export function pressEscape(
  target: EventTarget = document.body,
  init: EscapeInit = {},
): KeyboardEvent {
  return pressKey(target, { ...init, key: init.key ?? "Escape" });
}

/** Options for {@link pressPointer}. */
export type PressInit = {
  button?: number;
  isPrimary?: boolean;
  pointerType?: string;
  clientX?: number;
  clientY?: number;
  composed?: boolean;
};

/**
 * Dispatch a bubbling `pointerdown` with the fields the kernel reads.
 *
 * happy-dom ignores most of these in the init dictionary, so they are defined
 * on the event instance before dispatch.
 */
export function pressPointer(
  target: EventTarget = document.body,
  init: PressInit = {},
): PointerEvent {
  const event = new window.PointerEvent("pointerdown", {
    bubbles: true,
    cancelable: true,
    composed: init.composed ?? true,
  });

  const fields: Record<string, unknown> = {
    button: init.button ?? 0,
    isPrimary: init.isPrimary ?? true,
    pointerType: init.pointerType ?? "mouse",
    clientX: init.clientX ?? 10,
    clientY: init.clientY ?? 10,
  };

  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(event, key, { configurable: true, value });
  }

  target.dispatchEvent(event);
  return event;
}
