import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { announce, clearAnnouncements } from "../dist/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { resetGlobalState } from "./support/reset.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const store = globalThis as unknown as Record<symbol, unknown>;

const secondarySpecifier = "../dist/announcer/announce.js?copy=2";
const secondary = (await import(secondarySpecifier)) as { announce: typeof announce };

type TimerEntry = { at: number; run: () => void };

type FakeClock = {
  flushFrame: () => void;
  tick: (ms: number) => void;
  pendingTimers: () => number;
  pendingFrames: () => number;
};

type TimerHost = {
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
  requestAnimationFrame?: typeof requestAnimationFrame;
  cancelAnimationFrame?: typeof cancelAnimationFrame;
};

let clock: FakeClock;
let restoreClock: () => void;

function installFakeClock(): { clock: FakeClock; restore: () => void } {
  const host = globalThis as unknown as TimerHost;
  const original = {
    setTimeout: host.setTimeout,
    clearTimeout: host.clearTimeout,
    requestAnimationFrame: host.requestAnimationFrame,
    cancelAnimationFrame: host.cancelAnimationFrame,
  };

  let nextId = 1;
  let now = 0;
  const timers = new Map<number, TimerEntry>();
  const frames = new Map<number, () => void>();

  host.setTimeout = ((run: () => void, ms = 0) => {
    const id = nextId;
    nextId += 1;
    timers.set(id, { at: now + ms, run });
    return id;
  }) as unknown as typeof setTimeout;

  host.clearTimeout = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  host.requestAnimationFrame = ((run: () => void) => {
    const id = nextId;
    nextId += 1;
    frames.set(id, run);
    return id;
  }) as unknown as typeof requestAnimationFrame;

  host.cancelAnimationFrame = ((id: number) => {
    frames.delete(id);
  }) as unknown as typeof cancelAnimationFrame;

  const flushFrame = (): void => {
    const next = [...frames.entries()][0];
    if (next === undefined) {
      return;
    }
    frames.delete(next[0]);
    next[1]();
  };

  const tick = (ms: number): void => {
    now += ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, entry]) => entry.at <= now)
        .sort((left, right) => left[1].at - right[1].at)[0];
      if (due === undefined) {
        return;
      }
      timers.delete(due[0]);
      due[1].run();
    }
  };

  return {
    clock: {
      flushFrame,
      tick,
      pendingTimers: () => timers.size,
      pendingFrames: () => frames.size,
    },
    restore: () => {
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
    },
  };
}

beforeEach(() => {
  const fake = installFakeClock();
  clock = fake.clock;
  restoreClock = fake.restore;
  resetGlobalState();
});

afterEach(() => {
  restoreClock();
  resetGlobalState();
});

function region(politeness: "polite" | "assertive" = "polite"): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-zealakit-announcer="${politeness}"]`);
}

test("[§6.3] the first announce lazily creates one polite region", () => {
  assert.equal(region("polite"), null);
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 0);

  announce("hello");

  const polite = region("polite");
  assert.ok(polite);
  assert.equal(polite.getAttribute("aria-live"), "polite");
  assert.equal(polite.getAttribute("aria-atomic"), "true");
  assert.equal(polite.parentElement, document.body);
  assert.equal(polite.textContent, "");
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 1);

  clock.flushFrame();
  assert.equal(polite.textContent, "hello");
});

test("[§6.3] polite and assertive use separate regions, at most one each", () => {
  announce("polite one");
  announce("assertive one", { politeness: "assertive" });
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 2);

  clock.flushFrame();
  clock.flushFrame();

  assert.equal(region("polite")?.textContent, "polite one");
  assert.equal(region("assertive")?.textContent, "assertive one");

  announce("polite two");
  clock.flushFrame();
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 2);
  assert.equal(region("polite")?.textContent, "polite two");
});

test("[§6.3] the same message is read again: clear, then write next frame", () => {
  announce("again");
  clock.flushFrame();
  assert.equal(region("polite")?.textContent, "again");

  announce("again");
  assert.equal(region("polite")?.textContent, "");
  assert.equal(clock.pendingFrames(), 1);

  clock.flushFrame();
  assert.equal(region("polite")?.textContent, "again");
});

test("[S1] markup is written as text and creates no elements", () => {
  announce('<img src=x onerror="window.__xss = true">');
  clock.flushFrame();

  const polite = region("polite");
  assert.ok(polite);
  assert.equal(polite.textContent, '<img src=x onerror="window.__xss = true">');
  assert.equal(polite.children.length, 0);
  assert.equal(polite.querySelector("img"), null);
});

test("[S2] the region is hidden through CSSOM, not a style attribute string", () => {
  announce("hidden");
  clock.flushFrame();

  const polite = region("polite");
  assert.ok(polite);
  assert.equal(polite.style.getPropertyValue("position"), "absolute");
  assert.equal(polite.style.getPropertyValue("width"), "1px");
  assert.equal(polite.style.getPropertyValue("clip-path"), "inset(50%)");
  assert.equal(polite.style.getPropertyValue("white-space"), "nowrap");

  const moduleSource = [
    readFileSync(fileURLToPath(new URL("../dist/announcer/announce.js", import.meta.url)), "utf8"),
    readFileSync(fileURLToPath(new URL("../dist/internal/announcer.js", import.meta.url)), "utf8"),
  ].join("\n");
  assert.equal(moduleSource.includes('setAttribute("style"'), false);
});

test("[§6.3] announcing never moves focus", () => {
  const button = document.createElement("button");
  document.body.append(button);
  button.focus();

  announce("status");
  clock.flushFrame();

  assert.equal(document.activeElement, button);
});

test("[D10] clearAfterMs overrides and defaults to 7000ms", () => {
  announce("short", { clearAfterMs: 1000 });
  clock.flushFrame();
  assert.equal(region("polite")?.textContent, "short");

  clock.tick(999);
  assert.equal(region("polite")?.textContent, "short");
  clock.tick(1);
  assert.equal(region("polite")?.textContent, "");

  announce("default");
  clock.flushFrame();
  assert.equal(region("polite")?.textContent, "default");

  clock.tick(6999);
  assert.equal(region("polite")?.textContent, "default");
  clock.tick(1);
  assert.equal(region("polite")?.textContent, "");
});

test("[§6.3] clearAnnouncements clears one or both regions", () => {
  announce("polite");
  announce("assertive", { politeness: "assertive" });
  clock.flushFrame();
  clock.flushFrame();

  clearAnnouncements("polite");
  assert.equal(region("polite")?.textContent, "");
  assert.equal(region("assertive")?.textContent, "assertive");

  clearAnnouncements();
  assert.equal(region("polite")?.textContent, "");
  assert.equal(region("assertive")?.textContent, "");
});

test("[P1] after clearing there are no timers and no frames", () => {
  announce("timed", { clearAfterMs: 5000 });
  assert.equal(clock.pendingFrames(), 1);
  assert.equal(clock.pendingTimers(), 0);

  clock.flushFrame();
  assert.equal(clock.pendingFrames(), 0);
  assert.equal(clock.pendingTimers(), 1);

  clearAnnouncements();
  assert.equal(clock.pendingFrames(), 0);
  assert.equal(clock.pendingTimers(), 0);
});

test("[§6.3] a replaced body gets a fresh region on the next announce", () => {
  announce("first");
  clock.flushFrame();
  const first = region("polite");
  assert.ok(first);

  document.body.replaceChildren();
  assert.equal(first.isConnected, false);

  announce("second");
  clock.flushFrame();

  const second = region("polite");
  assert.ok(second);
  assert.notEqual(second, first);
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 1);
  assert.equal(second.textContent, "second");
});

test("[§3.1] a second module copy reuses the primary copy's region", () => {
  assert.notEqual(secondary.announce, announce);

  announce("primary");
  clock.flushFrame();
  const polite = region("polite");
  assert.ok(polite);

  secondary.announce("secondary");
  clock.flushFrame();

  assert.equal(region("polite"), polite);
  assert.equal(document.querySelectorAll("[data-zealakit-announcer]").length, 1);
  assert.equal(polite.textContent, "secondary");
});

test("[S3] a wrong-shaped announcer global is replaced", () => {
  const key = stateKey("announcer");
  const foreign = { regions: "not a record" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  announce("safe");
  clock.flushFrame();

  assert.notEqual(store[key], foreign);
  assert.equal(region("polite")?.textContent, "safe");
});

test("[SSR] announce and clearAnnouncements are inert without a document", () => {
  const script = `
    const before = Object.getOwnPropertySymbols(globalThis);
    const { announce, clearAnnouncements } = await import("./dist/index.js");
    announce("x");
    clearAnnouncements();
    const added = Object.getOwnPropertySymbols(globalThis)
      .filter((key) => !before.includes(key))
      .map(String);
    console.log(JSON.stringify({ documentType: typeof document, added }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as { documentType: string; added: string[] };
  assert.equal(result.documentType, "undefined");
  assert.deepEqual(result.added, []);
});
