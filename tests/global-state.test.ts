import assert from "node:assert/strict";
import { test } from "node:test";
import type { StateName } from "../dist/internal/global-state.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  getGlobalState,
  stateKey,
} from "../dist/internal/global-state.js";

const store = globalThis as unknown as Record<symbol, unknown>;

function reset(name: StateName): void {
  delete store[stateKey(name)];
}

test("[§3.1] state names are a closed union", () => {
  const known = (name: StateName): object => getGlobalState(name, () => ({}));
  // @ts-expect-error -- "unknown" is not a StateName
  const unknown = (): object => getGlobalState("unknown", () => ({}));

  assert.equal(typeof known, "function");
  assert.equal(typeof unknown, "function");
});

test("[§3.4] state is created lazily and only once", () => {
  reset("announcer");
  assert.equal(stateKey("announcer") in store, false);

  let created = 0;
  const create = (): { queue: string[] } => {
    created += 1;
    return { queue: [] };
  };

  assert.equal(created, 0);
  const state = getGlobalState("announcer", create);
  assert.equal(created, 1);
  assert.deepEqual(state, { queue: [] });
  assert.equal(store[stateKey("announcer")], state);

  assert.equal(getGlobalState("announcer", create), state);
  assert.equal(created, 1);
});

test("[S3] foreign state with the wrong shape is replaced without throwing", () => {
  reset("scroll-lock");

  store[stateKey("scroll-lock")] = "not a state";
  assert.doesNotThrow(() => {
    assert.deepEqual(
      getGlobalState("scroll-lock", () => ({ count: 0 })),
      { count: 0 },
    );
  });
  assert.deepEqual(store[stateKey("scroll-lock")], { count: 0 });

  store[stateKey("scroll-lock")] = { count: 99 };
  assert.deepEqual(
    getGlobalState("scroll-lock", () => ({ count: 1 })),
    { count: 1 },
  );
  assert.deepEqual(store[stateKey("scroll-lock")], { count: 1 });

  const wrongProtocol = {};
  Object.defineProperty(wrongProtocol, STATE_META_KEY, {
    value: { protocol: PROTOCOL + 1, version: ENGINE_VERSION },
  });
  store[stateKey("scroll-lock")] = wrongProtocol;
  assert.deepEqual(
    getGlobalState("scroll-lock", () => ({ count: 2 })),
    { count: 2 },
  );
});

test("[S3] valid metadata with the wrong shape is replaced by the validator", () => {
  reset("focus-scopes");

  const foreign: { scopes: unknown } = { scopes: "not a list" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("focus-scopes")] = foreign;

  const state = getGlobalState(
    "focus-scopes",
    () => ({ scopes: [] as string[] }),
    (value) => Array.isArray(value.scopes),
  );

  assert.notEqual(state, foreign);
  assert.deepEqual(state, { scopes: [] });
  assert.equal(store[stateKey("focus-scopes")], state);
});

test("[§3.6] [E14] two versions on the same protocol warn once in dev", () => {
  reset("layers");

  const currentVersion: string = ENGINE_VERSION;
  const otherVersion = currentVersion === "0.0.1" ? "0.0.2" : "0.0.1";
  const older: { stack: string[] } = { stack: [] };
  Object.defineProperty(older, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: otherVersion },
  });
  store[stateKey("layers")] = older;

  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]): void => {
    warnings.push(args);
  };

  try {
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      older,
    );
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      older,
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 1);
  assert.ok(String(warnings[0]?.[0]).includes(`protocol v${PROTOCOL}`));
});

test("[S3] state written by another same-protocol copy is reused", () => {
  reset("ids");

  const shared: { next: number } = { next: 7 };
  Object.defineProperty(shared, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[stateKey("ids")] = shared;

  assert.equal(
    getGlobalState("ids", () => ({ next: 1 })),
    shared,
  );
  assert.equal(store[stateKey("ids")], shared);
});

test("[S3] a cross-realm warned-versions set is reused", () => {
  reset("layers");
  const warnedKey = Symbol.for("@zealakit/ui-engine/state-warned");
  const pairs = new Set<string>();
  const warnedLike = {
    add: (pair: string) => pairs.add(pair),
    has: (pair: string) => pairs.has(pair),
    delete: (pair: string) => pairs.delete(pair),
  };

  const currentVersion: string = ENGINE_VERSION;
  const otherVersion = currentVersion === "0.0.1" ? "0.0.2" : "0.0.1";
  const older: { stack: string[] } = { stack: [] };
  Object.defineProperty(older, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: otherVersion },
  });
  Object.defineProperty(older, warnedKey, { value: warnedLike });
  store[stateKey("layers")] = older;

  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]): void => {
    warnings.push(args);
  };
  try {
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      older,
    );
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      older,
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 1);
  assert.deepEqual([...pairs], [`${otherVersion} -> ${currentVersion}`]);
});

test("[S3] frozen foreign state does not throw when warning on version mismatch", () => {
  reset("layers");
  const currentVersion: string = ENGINE_VERSION;
  const otherVersion = currentVersion === "0.0.1" ? "0.0.2" : "0.0.1";
  const frozen: { stack: string[] } = { stack: [] };
  Object.defineProperty(frozen, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: otherVersion },
  });
  Object.freeze(frozen);
  store[stateKey("layers")] = frozen;

  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]): void => {
    warnings.push(args);
  };
  try {
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      frozen,
    );
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      frozen,
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 1);
});

test("[S3] extensible foreign state with non-configurable invalid warned marker does not throw", () => {
  reset("layers");
  const currentVersion: string = ENGINE_VERSION;
  const otherVersion = currentVersion === "0.0.1" ? "0.0.2" : "0.0.1";
  const foreign: { stack: string[] } = { stack: [] };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: otherVersion },
  });
  Object.defineProperty(foreign, Symbol.for("@zealakit/ui-engine/state-warned"), {
    configurable: false,
    enumerable: false,
    writable: false,
    value: "corrupted",
  });
  store[stateKey("layers")] = foreign;

  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]): void => {
    warnings.push(args);
  };
  try {
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      foreign,
    );
    assert.equal(
      getGlobalState("layers", () => ({ stack: [] as string[] })),
      foreign,
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 1);
});

test("[S3] create() returning a non-extensible object fails fast instead of breaking singleton", () => {
  reset("layers");
  assert.throws(
    () => getGlobalState("layers", () => Object.freeze({ stack: [] as string[] })),
    TypeError,
  );
  assert.equal(store[stateKey("layers")], undefined);
});
