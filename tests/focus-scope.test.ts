import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createLayer } from "../dist/index.js";
import { createFocusScope } from "../dist/internal/focus/index.js";
import {
  ENGINE_VERSION,
  PROTOCOL,
  STATE_META_KEY,
  stateKey,
} from "../dist/internal/global-state.js";
import { getFocusScopesState } from "../dist/internal/focus-scopes.js";
import { captureWarnings, resetGlobalState } from "./support/reset.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const store = globalThis as unknown as Record<symbol, unknown>;

const secondarySpecifier = "../dist/internal/focus/create-focus-scope.js?copy=2";
const secondary = (await import(secondarySpecifier)) as {
  createFocusScope: typeof createFocusScope;
};

beforeEach(() => {
  resetGlobalState();
});

type Panel = {
  container: HTMLElement;
  first: HTMLButtonElement;
  last: HTMLButtonElement;
};

function makePanel(): Panel {
  const container = document.createElement("div");
  container.tabIndex = -1;
  const first = document.createElement("button");
  const last = document.createElement("button");
  container.append(first, last);
  document.body.append(container);
  return { container, first, last };
}

function makeTrigger(): HTMLButtonElement {
  const trigger = document.createElement("button");
  document.body.append(trigger);
  return trigger;
}

test("[§5.1] activating B pauses A; deactivating B resumes A", () => {
  const a = makePanel();
  const b = makePanel();
  const scopeA = createFocusScope({ container: a.container });
  const scopeB = createFocusScope({ container: b.container });

  scopeA.activate();
  const state = getFocusScopesState();
  assert.equal(state.stack.length, 1);

  scopeB.activate();
  assert.equal(state.stack.length, 2);
  assert.equal(state.stack[0]?.paused, true);
  assert.equal(state.stack[1]?.paused, false);

  scopeB.deactivate();
  assert.equal(state.stack.length, 1);
  assert.equal(state.stack[0]?.paused, false);
  assert.equal(scopeA.active, true);

  scopeA.deactivate();
});

test("[§5.1] deactivating a lower scope keeps the top scope unpaused", () => {
  const a = makePanel();
  const b = makePanel();
  const scopeA = createFocusScope({ container: a.container });
  const scopeB = createFocusScope({ container: b.container });

  scopeA.activate();
  scopeB.activate();
  scopeA.deactivate();

  const state = getFocusScopesState();
  assert.equal(state.stack.length, 1);
  assert.equal(state.stack[0]?.handle, scopeB);
  assert.equal(scopeB.active, true);
  assert.equal(state.stack[0]?.paused, false);

  scopeB.deactivate();
});

test("[§5] initialFocus selects first, container, none, a source, or a fallback", () => {
  const trigger = makeTrigger();
  trigger.focus();

  const firstPanel = makePanel();
  const firstScope = createFocusScope({ container: firstPanel.container });
  firstScope.activate();
  assert.equal(document.activeElement, firstPanel.first);
  firstScope.deactivate();

  const containerPanel = makePanel();
  const containerScope = createFocusScope({
    container: containerPanel.container,
    initialFocus: "container",
  });
  containerScope.activate();
  assert.equal(document.activeElement, containerPanel.container);
  containerScope.deactivate();

  trigger.focus();
  const nonePanel = makePanel();
  const noneScope = createFocusScope({ container: nonePanel.container, initialFocus: "none" });
  noneScope.activate();
  assert.equal(document.activeElement, trigger);
  noneScope.deactivate();

  const sourcePanel = makePanel();
  const sourceScope = createFocusScope({
    container: sourcePanel.container,
    initialFocus: () => sourcePanel.last,
  });
  sourceScope.activate();
  assert.equal(document.activeElement, sourcePanel.last);
  sourceScope.deactivate();

  const missingPanel = makePanel();
  const missingScope = createFocusScope({
    container: missingPanel.container,
    initialFocus: () => null,
  });
  missingScope.activate();
  assert.equal(document.activeElement, missingPanel.first);
  missingScope.deactivate();
});

test("[D22] focus already inside the container is left alone", () => {
  const panel = makePanel();
  panel.last.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();

  assert.equal(document.activeElement, panel.last);
  scope.deactivate();
});

test("[§5.4] a container without tabindex warns once in dev", (t) => {
  const warnings = captureWarnings();
  t.after(warnings.restore);

  const container = document.createElement("div");
  document.body.append(container);
  const trigger = makeTrigger();
  trigger.focus();

  const scope = createFocusScope({ container, initialFocus: "container" });
  scope.activate();
  scope.deactivate();
  scope.activate();
  scope.deactivate();

  assert.equal(warnings.warnings.length, 1);
  assert.match(warnings.warnings[0] ?? "", /tabindex="-1"/);
});

test("[§5.2] deactivate returns focus to the element focused before activate", () => {
  const trigger = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();
  assert.equal(document.activeElement, panel.first);

  scope.deactivate();
  assert.equal(document.activeElement, trigger);
});

test("[§5.2] returnFocus as a source focuses that element instead", () => {
  const trigger = makeTrigger();
  const other = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container, returnFocus: () => other });
  scope.activate();
  scope.deactivate();

  assert.equal(document.activeElement, other);
});

test("[§5.3] focus moved outside the scope is not stolen back", () => {
  const trigger = makeTrigger();
  const panel = makePanel();
  const outside = makeTrigger();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();
  outside.focus();

  scope.deactivate();

  assert.equal(document.activeElement, outside);
});

test("[§5.3] focus on body at deactivate still returns", () => {
  const trigger = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();
  (document.activeElement as HTMLElement | null)?.blur();

  scope.deactivate();

  assert.equal(document.activeElement, trigger);
});

test("[E9] a removed trigger falls back to the scope below's container", () => {
  const lower = makePanel();
  const upper = makePanel();

  const lowerScope = createFocusScope({ container: lower.container });
  lowerScope.activate();

  const trigger = makeTrigger();
  trigger.focus();

  const upperScope = createFocusScope({ container: upper.container });
  upperScope.activate();
  trigger.remove();

  upperScope.deactivate();

  assert.equal(document.activeElement, lower.container);
  lowerScope.deactivate();
});

test("[E9] with no scope below, the parent layer's element takes focus", () => {
  const parentElement = document.createElement("div");
  parentElement.tabIndex = -1;
  document.body.append(parentElement);
  const parentLayer = createLayer({ element: parentElement, onDismiss: () => {} });

  const childElement = document.createElement("div");
  document.body.append(childElement);
  const childLayer = createLayer({
    element: childElement,
    parent: parentLayer,
    onDismiss: () => {},
  });

  const trigger = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container, layer: childLayer });
  scope.activate();
  trigger.remove();
  scope.deactivate();

  assert.equal(document.activeElement, parentElement);
});

test("[E9] with no target at all, focus lands on body without throwing", () => {
  const trigger = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();
  trigger.remove();

  assert.doesNotThrow(() => {
    scope.deactivate();
  });
  assert.equal(document.activeElement, document.body);
});

test("[§5] deactivate({ returnFocus: false }) leaves focus where it is", () => {
  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container });
  scope.activate();

  scope.deactivate({ returnFocus: false });

  assert.equal(document.activeElement, panel.first);
});

test("[§5] activate and deactivate are idempotent", () => {
  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container });

  scope.activate();
  scope.activate();
  assert.equal(getFocusScopesState().stack.length, 1);

  scope.deactivate();
  scope.deactivate();
  assert.equal(getFocusScopesState().stack.length, 0);
});

test("[P4] repeated cycles leave an empty stack and no element references", () => {
  const trigger = makeTrigger();
  const panel = makePanel();
  trigger.focus();

  const scope = createFocusScope({ container: panel.container });
  scope.activate();

  const record = getFocusScopesState().stack[0];
  assert.ok(record);
  assert.notEqual(record.restoreTarget, null);

  scope.deactivate();
  assert.equal(record.restoreTarget, null);
  assert.equal(record.lastFocused, null);

  for (let index = 0; index < 10_000; index += 1) {
    scope.activate();
    scope.deactivate();
  }

  assert.equal(getFocusScopesState().stack.length, 0);
});

test("[S3] a wrong-shaped focus-scopes global is replaced", () => {
  const key = stateKey("focus-scopes");
  const foreign = { stack: "not a list" };
  Object.defineProperty(foreign, STATE_META_KEY, {
    value: { protocol: PROTOCOL, version: ENGINE_VERSION },
  });
  store[key] = foreign;

  const panel = makePanel();
  const scope = createFocusScope({ container: panel.container });
  scope.activate();

  assert.notEqual(store[key], foreign);
  assert.equal(getFocusScopesState().stack.length, 1);

  scope.deactivate();
});

test("[§3.1] scopes from two module copies share one stack", () => {
  const a = makePanel();
  const b = makePanel();

  assert.notEqual(secondary.createFocusScope, createFocusScope);

  const scopeA = secondary.createFocusScope({ container: a.container });
  scopeA.activate();

  const scopeB = createFocusScope({ container: b.container });
  scopeB.activate();

  const state = getFocusScopesState();
  assert.equal(state.stack.length, 2);
  assert.equal(state.stack[0]?.paused, true);

  scopeB.deactivate();
  assert.equal(state.stack[0]?.paused, false);
  assert.equal(scopeA.active, true);

  scopeA.deactivate();
});

test("[SSR] activate is a no-op without a document", () => {
  const script = `
    const { createFocusScope } = await import("./dist/internal/focus/index.js");
    const scope = createFocusScope({ container: null });
    scope.activate();
    const active = scope.active;
    scope.deactivate();
    console.log(JSON.stringify({ documentType: typeof document, active }));
  `;

  const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
    cwd: packageRoot,
    encoding: "utf8",
  });

  const result = JSON.parse(output.trim()) as { documentType: string; active: boolean };
  assert.equal(result.documentType, "undefined");
  assert.equal(result.active, false);
});

test("[§5] scenario 1 focus path: nested scopes return focus level by level", () => {
  const editor = makePanel();
  const cell = makePanel();
  const dropdown = makePanel();
  const trigger = makeTrigger();
  trigger.focus();

  const editorScope = createFocusScope({ container: editor.container });
  editorScope.activate();
  assert.equal(document.activeElement, editor.first);
  const editorFocus = document.activeElement;

  const cellScope = createFocusScope({ container: cell.container });
  cellScope.activate();
  assert.equal(document.activeElement, cell.first);
  const cellFocus = document.activeElement;

  const dropdownScope = createFocusScope({ container: dropdown.container });
  dropdownScope.activate();
  assert.equal(document.activeElement, dropdown.first);

  dropdownScope.deactivate();
  assert.equal(document.activeElement, cellFocus);
  assert.equal(cellScope.active, true);

  cellScope.deactivate();
  assert.equal(document.activeElement, editorFocus);
  assert.equal(editorScope.active, true);

  editorScope.deactivate();
  assert.equal(document.activeElement, trigger);
});

test("[TEST-UE-01] open ShadowRoot preserves initialFocus when already inside and restores returnFocus", () => {
  const triggerHost = document.createElement("div");
  const triggerShadow = triggerHost.attachShadow({ mode: "open" });
  const shadowTrigger = document.createElement("button");
  triggerShadow.append(shadowTrigger);
  document.body.append(triggerHost);

  const container = document.createElement("div");
  container.tabIndex = -1;
  const lightBtn = document.createElement("button");
  const innerHost = document.createElement("div");
  const innerShadow = innerHost.attachShadow({ mode: "open" });
  const innerBtn = document.createElement("button");
  innerShadow.append(innerBtn);
  container.append(lightBtn, innerHost);
  document.body.append(container);

  // 1. Focus inside container's open ShadowRoot before activate(): initialFocus short-circuits.
  innerBtn.focus();
  assert.equal(innerShadow.activeElement, innerBtn);
  const preFocusedScope = createFocusScope({ container, initialFocus: "first" });
  preFocusedScope.activate();
  assert.equal(innerShadow.activeElement, innerBtn);
  preFocusedScope.deactivate();

  // 2. Focus on shadowTrigger -> activate scope -> move focus into innerShadow -> deactivate returns to shadowTrigger.
  shadowTrigger.focus();
  assert.equal(triggerShadow.activeElement, shadowTrigger);
  const scope = createFocusScope({ container, trap: true });
  scope.activate();
  assert.equal(document.activeElement, lightBtn);

  innerBtn.focus();
  assert.equal(innerShadow.activeElement, innerBtn);

  scope.deactivate();
  assert.equal(triggerShadow.activeElement, shadowTrigger);
});
