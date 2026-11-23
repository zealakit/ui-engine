import { Window } from "happy-dom";

/**
 * Register a DOM before the built engine is imported.
 *
 * `node --import ./tests/setup.ts` runs this file ahead of the test modules, so
 * production imports still see no browser globals. The registration is
 * process-wide, which is why the SSR test imports the engine in a child
 * process instead.
 */
const window = new Window({ url: "http://localhost/" });

const values: Record<string, unknown> = {
  window,
  document: window.document,
  navigator: window.navigator,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  Node: window.Node,
  Event: window.Event,
  KeyboardEvent: window.KeyboardEvent,
  PointerEvent: window.PointerEvent,
  Document: window.Document,
  getComputedStyle: window.getComputedStyle.bind(window),
};

for (const [key, value] of Object.entries(values)) {
  try {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  } catch {
    // Some Node globals may be non-configurable; the value is not needed there.
  }
}
