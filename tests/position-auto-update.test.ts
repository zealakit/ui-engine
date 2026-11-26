import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { autoUpdate } from "../dist/internal/position/auto-update.js";
import type { Cleanup } from "../dist/types/index.js";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

let pendingTimers: Map<number, () => void>;
let pendingFrames: Array<() => void>;
let restoreTimers: () => void;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  callback: () => void;

  constructor(callback: () => void) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }

  observe(element: Element): void {
    this.observed.push(element);
  }

  disconnect(): void {
    this.disconnected = true;
  }

  trigger(): void {
    this.callback();
  }
}

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  disconnected = false;
  callback: () => void;
  options: IntersectionObserverInit | undefined;
  observed: Element[] = [];

  constructor(callback: () => void, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }

  observe(element: Element): void {
    this.observed.push(element);
  }

  disconnect(): void {
    this.disconnected = true;
  }

  trigger(): void {
    this.callback();
  }
}

function installFakes(): void {
  pendingTimers = new Map();
  pendingFrames = [];
  let nextId = 1;

  const host = globalThis as unknown as {
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
    requestAnimationFrame?: typeof requestAnimationFrame;
    cancelAnimationFrame?: typeof cancelAnimationFrame;
    ResizeObserver?: typeof ResizeObserver;
    IntersectionObserver?: typeof IntersectionObserver;
  };
  const original = {
    setTimeout: host.setTimeout,
    clearTimeout: host.clearTimeout,
    requestAnimationFrame: host.requestAnimationFrame,
    cancelAnimationFrame: host.cancelAnimationFrame,
    ResizeObserver: host.ResizeObserver,
    IntersectionObserver: host.IntersectionObserver,
  };

  host.setTimeout = ((run: () => void) => {
    const id = nextId;
    nextId += 1;
    pendingTimers.set(id, run);
    return id;
  }) as unknown as typeof setTimeout;
  host.clearTimeout = ((id: number) => {
    pendingTimers.delete(id);
  }) as unknown as typeof clearTimeout;
  host.requestAnimationFrame = ((run: () => void) => {
    const id = nextId;
    nextId += 1;
    pendingFrames.push(run);
    return id;
  }) as unknown as typeof requestAnimationFrame;
  host.cancelAnimationFrame = (id: number) => {
    void id;
  };
  host.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
  host.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver;

  FakeResizeObserver.instances = [];
  FakeIntersectionObserver.instances = [];

  restoreTimers = () => {
    host.setTimeout = original.setTimeout;
    host.clearTimeout = original.clearTimeout;
    if (original.requestAnimationFrame === undefined) {
      Reflect.deleteProperty(host, "requestAnimationFrame");
    } else {
      host.requestAnimationFrame = original.requestAnimationFrame;
    }
    if (original.cancelAnimationFrame === undefined) {
      Reflect.deleteProperty(host, "cancelAnimationFrame");
    } else {
      host.cancelAnimationFrame = original.cancelAnimationFrame;
    }
    if (original.ResizeObserver === undefined) {
      Reflect.deleteProperty(host, "ResizeObserver");
    } else {
      host.ResizeObserver = original.ResizeObserver;
    }
    if (original.IntersectionObserver === undefined) {
      Reflect.deleteProperty(host, "IntersectionObserver");
    } else {
      host.IntersectionObserver = original.IntersectionObserver;
    }
  };
}

function flushNextFrame(): void {
  const next = pendingFrames.shift();
  next?.();
}

function makePair(): { reference: HTMLElement; floating: HTMLElement; cleanup: Cleanup[] } {
  const reference = document.createElement("button");
  const floating = document.createElement("div");
  document.body.append(reference, floating);
  return { reference, floating, cleanup: [] };
}

beforeEach(() => {
  document.body.replaceChildren();
  installFakes();
});

afterEach(() => {
  restoreTimers();
});

test("[§7] update runs once immediately on start", () => {
  const { reference, floating } = makePair();
  let calls = 0;
  const stop = autoUpdate(reference, floating, () => {
    calls += 1;
  });

  assert.equal(calls, 1);
  stop();
});

test("[§7] ancestor scroll and window resize coalesce into one update per frame", () => {
  const container = document.createElement("div");
  const { reference, floating } = makePair();
  container.append(reference);
  document.body.append(container);

  let calls = 0;
  const stop = autoUpdate(reference, floating, () => {
    calls += 1;
  });
  assert.equal(calls, 1);

  container.dispatchEvent(new window.Event("scroll"));
  container.dispatchEvent(new window.Event("scroll"));
  window.dispatchEvent(new window.Event("resize"));

  assert.equal(calls, 1);
  flushNextFrame();
  assert.equal(calls, 2);

  stop();
});

test("[§7] ResizeObserver callbacks trigger an update", () => {
  const { reference, floating } = makePair();
  let calls = 0;
  const stop = autoUpdate(reference, floating, () => {
    calls += 1;
  });

  const observer = FakeResizeObserver.instances[0];
  assert.ok(observer);
  assert.deepEqual(observer.observed, [floating, reference]);

  observer.trigger();
  flushNextFrame();
  assert.equal(calls, 2);

  stop();
});

test("[§7] animationFrame mode updates only when the rect changes", () => {
  const { reference, floating } = makePair();
  let rect = { x: 0, y: 0, width: 10, height: 10 };
  reference.getBoundingClientRect = () =>
    ({
      ...rect,
      top: rect.y,
      left: rect.x,
      right: rect.x + rect.width,
      bottom: rect.y + rect.height,
    }) as DOMRect;

  let calls = 0;
  const stop = autoUpdate(
    reference,
    floating,
    () => {
      calls += 1;
    },
    {
      ancestorScroll: false,
      ancestorResize: false,
      elementResize: false,
      layoutShift: false,
      animationFrame: true,
    },
  );
  assert.equal(calls, 1);

  flushNextFrame();
  assert.equal(calls, 2);

  flushNextFrame();
  assert.equal(calls, 2);

  rect = { x: 4, y: 0, width: 10, height: 10 };
  flushNextFrame();
  assert.equal(calls, 3);

  stop();
});

test("[P1] [P4] cleanup removes listeners, observers, and frames; it is idempotent", () => {
  const container = document.createElement("div");
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);
  container.append(reference);
  document.body.append(container);

  let calls = 0;
  const stop = autoUpdate(reference, floating, () => {
    calls += 1;
  });

  container.dispatchEvent(new window.Event("scroll"));
  const observer = FakeResizeObserver.instances[0];
  assert.ok(observer);
  const intersection = FakeIntersectionObserver.instances[0];
  assert.ok(intersection);

  stop();
  assert.equal(observer.disconnected, true);
  assert.equal(intersection.disconnected, true);

  window.dispatchEvent(new window.Event("resize"));
  container.dispatchEvent(new window.Event("scroll"));
  flushNextFrame();
  assert.equal(calls, 1);

  stop();
  assert.equal(calls, 1);
});

test("[SSR] without a window autoUpdate is a no-op cleanup", () => {
  const script = `
    const before = Object.getOwnPropertySymbols(globalThis);
    const { autoUpdate } = await import("./dist/internal/position/auto-update.js");
    const stop = autoUpdate({}, {}, () => {});
    stop();
    stop();
    const added = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !before.includes(key)).map(String);
    console.log(JSON.stringify({ added, cleanup: typeof stop }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as { added: string[]; cleanup: string };
  assert.deepEqual(result.added, []);
  assert.equal(result.cleanup, "function");
});

test("[§7] only the reference's scroll subtree schedules an update", () => {
  const container = document.createElement("div");
  const reference = document.createElement("button");
  const unrelated = document.createElement("div");
  const floating = document.createElement("div");
  container.append(reference);
  document.body.append(container, unrelated, floating);

  let calls = 0;
  const stop = autoUpdate(
    reference,
    floating,
    () => {
      calls += 1;
    },
    { ancestorScroll: true, ancestorResize: false, elementResize: false, layoutShift: false },
  );
  assert.equal(calls, 1);

  unrelated.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 0);
  assert.equal(calls, 1);

  container.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 1);
  flushNextFrame();
  assert.equal(calls, 2);

  stop();
  container.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 0);
});

test("[§7] layoutShift uses thresholds and a reference-sized root margin", () => {
  const reference = document.createElement("button");
  const floating = document.createElement("div");
  document.body.append(reference, floating);
  reference.getBoundingClientRect = () =>
    ({ x: 10, y: 20, width: 30, height: 40, top: 20, left: 10, right: 40, bottom: 60 }) as DOMRect;

  const stop = autoUpdate(reference, floating, () => {}, {
    ancestorScroll: false,
    ancestorResize: false,
    elementResize: false,
    layoutShift: true,
    animationFrame: false,
  });

  const observer = FakeIntersectionObserver.instances[0];
  assert.ok(observer);
  const thresholds = observer.options?.threshold;
  assert.ok(Array.isArray(thresholds));
  assert.ok(thresholds.length > 2);
  assert.match(String(observer.options?.rootMargin), /px/);
  stop();
});

function pinRootClientSize(width: number, height: number): () => void {
  const root = document.documentElement;
  Object.defineProperty(root, "clientWidth", { configurable: true, value: width });
  Object.defineProperty(root, "clientHeight", { configurable: true, value: height });
  return () => {
    Reflect.deleteProperty(root, "clientWidth");
    Reflect.deleteProperty(root, "clientHeight");
  };
}

function setRect(element: HTMLElement, x: number, y: number, width: number, height: number): void {
  element.getBoundingClientRect = () =>
    ({
      x,
      y,
      width,
      height,
      top: y,
      left: x,
      right: x + width,
      bottom: y + height,
    }) as DOMRect;
}

const liveIntersectionObservers = (): FakeIntersectionObserver[] =>
  FakeIntersectionObserver.instances.filter((observer) => !observer.disconnected);

test("[P1] the layout-shift observer uses documentElement size and thresholds", (t) => {
  const restore = pinRootClientSize(800, 600);
  t.after(restore);
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);

  const stop = autoUpdate(reference, floating, () => {}, {
    ancestorScroll: false,
    ancestorResize: false,
    elementResize: false,
    layoutShift: true,
  });

  const observer = FakeIntersectionObserver.instances[0];
  assert.ok(observer);
  assert.equal(observer.options?.rootMargin, "-20px -760px -540px -10px");
  const thresholds = observer.options?.threshold as number[] | undefined;
  assert.ok(Array.isArray(thresholds));
  assert.equal(thresholds.length, 11);
  assert.deepEqual(observer.observed, [reference]);

  stop();
});

test("[§7] a shift rebuilds the layout-shift observer with a new margin", (t) => {
  const restore = pinRootClientSize(800, 600);
  t.after(restore);
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);

  let calls = 0;
  const stop = autoUpdate(
    reference,
    floating,
    () => {
      calls += 1;
    },
    {
      ancestorScroll: false,
      ancestorResize: false,
      elementResize: false,
      layoutShift: true,
    },
  );

  const first = FakeIntersectionObserver.instances[0];
  assert.ok(first);
  setRect(reference, 10, 100, 30, 40);
  first.trigger();

  assert.equal(first.disconnected, true);
  assert.equal(pendingFrames.length, 1);

  const second = FakeIntersectionObserver.instances[1];
  assert.ok(second);
  assert.equal(second.options?.rootMargin, "-100px -760px -460px -10px");

  flushNextFrame();
  assert.equal(calls, 2);
  stop();
});

test("[P4] repeated shifts keep exactly one live layout-shift observer", (t) => {
  const restore = pinRootClientSize(800, 600);
  t.after(restore);
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);

  const stop = autoUpdate(reference, floating, () => {}, {
    ancestorScroll: false,
    ancestorResize: false,
    elementResize: false,
    layoutShift: true,
  });

  for (let step = 1; step <= 3; step += 1) {
    const observer = FakeIntersectionObserver.instances[step - 1];
    assert.ok(observer);
    setRect(reference, 10, 20 + step * 10, 30, 40);
    observer.trigger();
    assert.equal(liveIntersectionObservers().length, 1);
  }

  stop();
});

test("[P1] cleanup disconnects the rebuilt observer and old callbacks create none", (t) => {
  const restore = pinRootClientSize(800, 600);
  t.after(restore);
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);

  const stop = autoUpdate(reference, floating, () => {}, {
    ancestorScroll: false,
    ancestorResize: false,
    elementResize: false,
    layoutShift: true,
  });

  const first = FakeIntersectionObserver.instances[0];
  assert.ok(first);
  setRect(reference, 10, 100, 30, 40);
  first.trigger();
  const rebuilt = FakeIntersectionObserver.instances[1];
  assert.ok(rebuilt);

  stop();
  assert.equal(liveIntersectionObservers().length, 0);
  const created = FakeIntersectionObserver.instances.length;
  rebuilt.trigger();
  assert.equal(FakeIntersectionObserver.instances.length, created);
});

test("[§7] the first callback with an unchanged rect does not update", (t) => {
  const restore = pinRootClientSize(800, 600);
  t.after(restore);
  const { reference, floating } = makePair();
  setRect(reference, 10, 20, 30, 40);

  let calls = 0;
  const stop = autoUpdate(
    reference,
    floating,
    () => {
      calls += 1;
    },
    {
      ancestorScroll: false,
      ancestorResize: false,
      elementResize: false,
      layoutShift: true,
    },
  );

  const observer = FakeIntersectionObserver.instances[0];
  assert.ok(observer);
  observer.trigger();

  assert.equal(calls, 1);
  assert.equal(pendingFrames.length, 0);
  assert.equal(FakeIntersectionObserver.instances.length, 1);
  stop();
});

test("[§7] a virtual reference follows scrolls of its contextElement's ancestors", () => {
  const container = document.createElement("div");
  const context = document.createElement("div");
  const unrelated = document.createElement("div");
  const floating = document.createElement("div");
  container.append(context);
  document.body.append(container, unrelated, floating);

  let calls = 0;
  const stop = autoUpdate(
    {
      getBoundingClientRect: () => ({ x: 0, y: 0, width: 10, height: 10 }),
      contextElement: context,
    },
    floating,
    () => {
      calls += 1;
    },
    { ancestorScroll: true, ancestorResize: false, elementResize: false, layoutShift: false },
  );
  assert.equal(calls, 1);

  unrelated.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 0);

  container.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 1);
  flushNextFrame();
  assert.equal(calls, 2);

  stop();
});

test("[§7] a virtual reference observes contextElement and skips layout shift", () => {
  const context = document.createElement("div");
  const floating = document.createElement("div");
  document.body.append(context, floating);

  const stop = autoUpdate(
    {
      getBoundingClientRect: () => ({ x: 0, y: 0, width: 10, height: 10 }),
      contextElement: context,
    },
    floating,
    () => {},
    { ancestorScroll: false, ancestorResize: false, elementResize: true, layoutShift: false },
  );

  const observer = FakeResizeObserver.instances[0];
  assert.ok(observer);
  assert.deepEqual(observer.observed, [floating, context]);
  // A virtual rect is not an element, so there is nothing for the
  // IntersectionObserver to observe.
  assert.equal(FakeIntersectionObserver.instances.length, 0);

  stop();
});

test("[§7] a virtual reference without contextElement keeps the floating-only scope", () => {
  const container = document.createElement("div");
  const floating = document.createElement("div");
  document.body.append(container, floating);

  let calls = 0;
  const stop = autoUpdate(
    { getBoundingClientRect: () => ({ x: 0, y: 0, width: 10, height: 10 }) },
    floating,
    () => {
      calls += 1;
    },
    { ancestorScroll: true, ancestorResize: false, elementResize: false, layoutShift: false },
  );

  container.dispatchEvent(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 0);
  assert.equal(calls, 1);

  stop();
});

test("[§7] [P1] visualViewport scroll schedules an update and is removed on cleanup", (t) => {
  const view = window as unknown as { visualViewport?: EventTarget };
  const original = Object.getOwnPropertyDescriptor(view, "visualViewport");
  const listeners = new Map<string, EventListener>();
  const fakeViewport = {
    addEventListener: (type: string, listener: EventListener) => {
      listeners.set(type, listener);
    },
    removeEventListener: (type: string) => {
      listeners.delete(type);
    },
  };
  Object.defineProperty(view, "visualViewport", {
    configurable: true,
    value: fakeViewport,
  });
  t.after(() => {
    if (original === undefined) {
      Reflect.deleteProperty(view, "visualViewport");
    } else {
      Object.defineProperty(view, "visualViewport", original);
    }
  });

  const { reference, floating } = makePair();
  let calls = 0;
  const stop = autoUpdate(
    reference,
    floating,
    () => {
      calls += 1;
    },
    { ancestorScroll: false, ancestorResize: true, elementResize: false, layoutShift: false },
  );

  assert.ok(listeners.has("scroll"));
  assert.ok(listeners.has("resize"));

  listeners.get("scroll")?.(new window.Event("scroll"));
  assert.equal(pendingFrames.length, 1);
  flushNextFrame();
  assert.equal(calls, 2);

  stop();
  assert.equal(listeners.size, 0);
});
