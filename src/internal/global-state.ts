/**
 * Page-global state shared by every copy of the engine loaded on a page.
 *
 * A bundler may inline the engine into more than one package, so a module-level
 * variable would be split per copy. Anything that must be page-global lives on
 * `globalThis` under a `Symbol.for` key that carries the protocol version, and
 * is created lazily on first use.
 *
 * SSR-safe: this module never touches `window` or `document`, and it writes
 * nothing to `globalThis` until `getGlobalState` is called.
 */

/**
 * The closed set of state names.
 *
 * Adding a name is additive. Changing the shape of an existing state means
 * bumping `PROTOCOL`, which changes every key at once.
 */
export type StateName =
  | "layers"
  | "focus-scopes"
  | "scroll-lock"
  | "ids"
  | "announcer"
  | "listeners"
  | "gestures"
  | "regions"
  | "interaction-lock"
  | "modal-background";

/** Shape protocol version. Bump only with an engine major release. */
export const PROTOCOL = 1;

/**
 * Engine version recorded on state so mixed installs can warn in development.
 * Keep in sync with `version` in `package.json` when releasing.
 */
export const ENGINE_VERSION = "1.0.0-rc.1";

/** Non-enumerable marker that stores `{ protocol, version }` on each state. */
export const STATE_META_KEY: unique symbol = Symbol.for("@zealakit/ui-engine/state-meta");

/**
 * Rejects a state object whose protocol metadata is valid but whose value has
 * the wrong shape (for example a foreign `ids` state with `next: "x"`).
 *
 * Validators only run on state read from `globalThis`; freshly created state is
 * trusted because the engine created it.
 */
export type StateValidator<T extends object> = (value: T) => boolean;

type StateMeta = {
  readonly protocol: number;
  readonly version: string;
};

type GlobalStore = Record<symbol, unknown>;

/**
 * The `globalThis` key for a state name.
 *
 * The protocol version is part of the key, so a future `v2` never reads `v1`
 * state even when both copies run on the same page.
 */
export function stateKey(name: StateName): symbol {
  return Symbol.for(`@zealakit/ui-engine/v${PROTOCOL}/${name}`);
}

type WarnOnVersionMismatch = (name: StateName, state: object, meta: StateMeta) => void;

let warnOnVersionMismatch: WarnOnVersionMismatch = () => {};

/*
 * Gate the development warning on the exact `process.env.NODE_ENV` member
 * expression so bundlers can replace it and minifiers can drop the whole block,
 * including its message string. The `typeof` guard keeps a direct browser
 * import (no bundler, no `process`) safe.
 */
if (typeof process === "undefined" ? false : process.env.NODE_ENV !== "production") {
  const STATE_WARNED_KEY = Symbol.for("@zealakit/ui-engine/state-warned");
  const STATE_WARNED_FALLBACK_KEY = Symbol.for("@zealakit/ui-engine/state-warned-fallback");
  const localFallbackWarned = new WeakMap<object, Set<string>>();

  const getFallbackWarned = (): WeakMap<object, Set<string>> => {
    const store = globalThis as unknown as GlobalStore;
    const existing = store[STATE_WARNED_FALLBACK_KEY];
    if (
      typeof existing === "object" &&
      existing !== null &&
      typeof (existing as WeakMap<object, Set<string>>).get === "function" &&
      typeof (existing as WeakMap<object, Set<string>>).set === "function"
    ) {
      return existing as WeakMap<object, Set<string>>;
    }
    if (!Object.isExtensible(globalThis)) {
      return localFallbackWarned;
    }
    const map = new WeakMap<object, Set<string>>();
    store[STATE_WARNED_FALLBACK_KEY] = map;
    return map;
  };

  const readWarnedVersions = (state: object): Set<string> => {
    const existing = (state as Record<symbol, unknown>)[STATE_WARNED_KEY];
    if (
      typeof existing === "object" &&
      existing !== null &&
      typeof (existing as Set<string>).add === "function" &&
      typeof (existing as Set<string>).has === "function" &&
      typeof (existing as Set<string>).delete === "function"
    ) {
      return existing as Set<string>;
    }

    const descriptor = Object.getOwnPropertyDescriptor(state, STATE_WARNED_KEY);
    if (!Object.isExtensible(state) || (descriptor !== undefined && !descriptor.configurable)) {
      const fallback = getFallbackWarned();
      let shared = fallback.get(state);
      if (shared === undefined) {
        shared = new Set<string>();
        fallback.set(state, shared);
      }
      return shared;
    }

    const warned = new Set<string>();
    Object.defineProperty(state, STATE_WARNED_KEY, {
      configurable: false,
      enumerable: false,
      writable: false,
      value: warned,
    });
    return warned;
  };

  /**
   * Warn once per state when two engine versions share a protocol version.
   *
   * The states are compatible by definition (same protocol), but a mixed
   * install is still a bug worth surfacing. The warned set lives on the state
   * object so every copy on the page shares it.
   */
  warnOnVersionMismatch = (name, state, meta) => {
    if (meta.version === ENGINE_VERSION) {
      return;
    }

    const warned = readWarnedVersions(state);
    const pair = `${meta.version} -> ${ENGINE_VERSION}`;
    if (warned.has(pair)) {
      return;
    }

    warned.add(pair);
    console.warn(
      `[@zealakit/ui-engine] Two engine versions share protocol v${PROTOCOL} on "${name}": ` +
        `${meta.version} and ${ENGINE_VERSION}. Install a single engine version per page.`,
    );
  };
}

/**
 * Read page-global state, creating it on first use.
 *
 * If another copy already created the state under the same protocol, that
 * object is returned instead of a second one. State written by an incompatible
 * copy (missing or wrong metadata, or a shape rejected by `validate`) is
 * ignored and replaced rather than trusted, so a bad global can never crash the
 * engine.
 *
 * @param name One of the closed `StateName` values.
 * @param create Factory called only when no usable state exists yet.
 * @param validate Optional shape guard for state read from `globalThis`. It does
 *   not run on the freshly created value.
 */
export function getGlobalState<T extends object>(
  name: StateName,
  create: () => T,
  validate?: StateValidator<T>,
): T {
  const key = stateKey(name);
  const store = globalThis as unknown as GlobalStore;
  const existing = store[key];

  if (isStateObject(existing)) {
    const meta = readMeta(existing);
    if (meta !== null) {
      const state = existing as T;
      if (validate === undefined || validate(state)) {
        warnOnVersionMismatch(name, existing, meta);
        return state;
      }
    }
  }

  const state = create();
  writeMeta(state);
  store[key] = state;
  return state;
}

/** @param value State candidate read from `globalThis`. */
function isStateObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param state A state object that passed `isStateObject`. */
function readMeta(state: object): StateMeta | null {
  const meta = (state as Record<symbol, unknown>)[STATE_META_KEY];
  if (typeof meta !== "object" || meta === null) {
    return null;
  }

  const { protocol, version } = meta as { protocol?: unknown; version?: unknown };
  if (protocol !== PROTOCOL || typeof version !== "string") {
    return null;
  }

  return { protocol: PROTOCOL, version };
}

/** @param state A freshly created state object. */
function writeMeta(state: object): void {
  if (!Object.isExtensible(state)) {
    throw new TypeError("[@zealakit/ui-engine] State factory must return an extensible object.");
  }

  Object.defineProperty(state, STATE_META_KEY, {
    configurable: false,
    enumerable: false,
    writable: false,
    value: { protocol: PROTOCOL, version: ENGINE_VERSION } satisfies StateMeta,
  });
}
