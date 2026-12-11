# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Framework-agnostic kernel shared by Zealakit UI packages: one page-wide runtime that coordinates layer dismissal, focus scopes, scroll locking, and ids for every copy of the engine on the page. Zero runtime dependencies, no framework runtime, no styling.

Status: **`1.0.0-beta.3` — beta pre-release; APIs may change until `1.0.0`.** The technical spec and the decisions taken while implementing it live in [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` is a framework-agnostic kernel and set of utilities for building overlays, menus, and other layered UI. It is not a component library: it ships no components, no CSS, and no framework adapters. Install it once per page; Zealakit packages use it as a peer dependency.

## API reference

Start with the [Integration Guide](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) and the [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Every public export carries TSDoc and is tracked in API reports under [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (with one report per subpath). The page-global contract between engine copies is written down in [`docs/specs/protocol-v1/protocol-v1.en-US.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md).

Public entries: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag`, and `/clipboard`. The `@zealakit/ui-engine/internal` entry is for Zealakit packages only: it has no SemVer promise and is not documented here. It changes only in a **minor** engine release, never a patch, and a package that imports it declares the peer as `~<minor>` (during the beta: exactly `1.0.0-beta.3`).

## Install

In an app, install the engine once next to the Zealakit packages it powers:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

In a package that consumes the engine, declare it as a peer **and** a dev dependency, and never as a regular dependency:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

The app owns the single installed copy. No package may put the engine in `dependencies` or bundle it into its own `dist`. Keep at most one copy installed; see the next section.

## One engine per page

Page-wide state lives on `globalThis` under versioned `Symbol.for` keys, not in module variables. Two copies of the engine (duplicate installs, two micro-frontends) therefore share one layer stack, one focus stack, one scroll-lock count, and one id counter.

The `v1` in each key is the **protocol** version. Copies that share a protocol also share state; the state shape only ever gains optional fields. A protocol bump happens only with an engine major, and then the old and new versions stop seeing each other. If two engine versions share `v1`, the engine warns once in development so a mixed install is easy to spot.

## Trust model

Page-global state under `Symbol.for("@zealakit/ui-engine/v1/...")` is writable by any same-origin script. The validators protect the engine against missing or malformed shapes — including state written by another copy or a stale version — not against hostile code. The protocol therefore assumes same-origin code is trusted; do not run untrusted scripts on the same origin.

## API overview

Everything below is exported from the package root, with TSDoc and examples in the type declarations.

```ts
import {
  announce,
  clearAnnouncements,
  createFocusScope,
  createId,
  createLayer,
  createModalBackground,
  createRegion,
  createScrollLock,
  focusElement,
  getFocusableElements,
  getModality,
  getOwningRegion,
  getTopLayer,
  isFocusable,
  subscribeLayers,
  subscribeModality,
} from "@zealakit/ui-engine";
```

### Layer stack

Every floating surface — popover, menu, dialog, a grid cell being edited — registers one layer on a single page-wide stack. Only the stack decides what Escape and outside presses close, so components never attach their own document listeners.

```ts
const layer = createLayer({
  element: () => panel,       // resolved lazily; the panel may mount later
  inside: [trigger],          // the trigger counts as "inside" (E4)
  parent: parentMenuLayer,    // logical parent, also when portaled (E12)
  onDismiss: (reason, event) => {
    closePanel(reason);
    layer.release();
  },
});

// on unmount, close, or cleanup
layer.release();
```

`onDismiss` is the only signal: the engine never closes a layer for you (§4 rule 5). Escape closes at most one layer per press; an outside press can close several, stopping at the layer under the pointer or at a modal layer.

Dismissal options and the recipe for a parallel (non-modal) overlay:

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | overlay's job, follows `modal` | not applicable |
| `trap` on the linked focus scope | `false`; dialogs turn it on | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (or `true` to close on Escape) |
| `dismiss.focusOutside` | `false` | `false` |

Three rules keep parallel overlays from breaking other layers: `escapeKey: false` swallows Escape (E1) while `"ignore"` passes it down (E15); `outsidePress: false` is skipped, not a stopping point (E16); a modal opened above a parallel overlay locks it (E17).

### Layer stack recipes

Three patterns cover most consumers: a toolbar anchored to an editor, a drag that behaves like a temporary layer, and a panel in the browser's native top layer. Zealakit packages use an internal gesture claim so only one drag runs per page.

```ts
// 1. Toolbar: presses inside the editor are inside the toolbar's layer.
createLayer({
  element: toolbar,
  inside: [editorRoot],
  dismiss: {
    outsidePress: (event) => !editorRoot.contains(event.target as Node),
  },
  onDismiss: () => toolbarLayer.release(),
});

// 2. Drag as a temporary layer: Escape cancels, outside presses do not.
const dragLayer = createLayer({
  element: () => null,
  dismiss: { outsidePress: false, escapeKey: true },
  onDismiss: () => cancelDrag(),
});

// 3. Native top layer: `popover="manual"` avoids competing light dismiss.
panel.setAttribute("popover", "manual");
panel.showPopover();
```

### Focus scope

A focus scope moves focus in when it activates, optionally traps Tab, and returns focus when it deactivates.

```ts
const unlock = createScrollLock();

const scope = createFocusScope({
  container: dialog,
  trap: true,
  initialFocus: "first",
  returnFocus: true,
});

scope.activate();   // pauses the scope below and focuses the first tabbable element
// ...
scope.deactivate(); // resumes the scope below and returns focus (E9 fallbacks)
unlock();
```

Return focus is skipped when the user already moved outside the scope (§5 rule 3). `getModality()` reports the last input kind (`"keyboard"`, `"pointer"`, `"virtual"`) for focus-ring styling; `subscribeModality` observes changes.

`createRegion({ element, parent, label })` and `getOwningRegion(target)` register F6 landmark regions from the root entry (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Reference-counted across the page and across engine copies: the first lock hides overflow on `documentElement` and compensates the scrollbar, the last unlock restores the exact previous inline `overflow` and `padding-right` (including `!important`).

`createModalBackground(roots, { exempt })` is likewise reference-counted per document (`E48`), marking non-exempt `body` siblings `inert` and `aria-hidden="true"` while preserving live regions and restoring prior attributes on cleanup.

### Ids

```ts
input.id = createId("field");   // "zealakit-field-1", page-unique
```

### Announcements

```ts
import { announce, clearAnnouncements } from "@zealakit/ui-engine";

announce("Settings saved");
announce("Upload failed", { politeness: "assertive", clearAfterMs: 10000 });

clearAnnouncements(); // both regions, no timers left behind
```

One pair of visually hidden live regions is created lazily for the whole page and shared by every engine copy. Messages are written with `textContent` only (markup is never interpreted), an identical message is cleared and written again on the next frame so it is re-announced, and the region clears itself after 7 seconds by default (D10). `announce` never moves focus; use real components for interactive content. Known limitation: some screen readers ignore live regions rendered outside an `aria-modal` dialog (checked manually in the browser test plan).

### Pointer utilities (`/pointer`)

```ts
import {
  createLongPress,
  isPointerInside,
  isPrimaryPointer,
  onContextMenu,
} from "@zealakit/ui-engine/pointer";

const stopPress = createLongPress(cell, {
  onLongPress: (event) => openMenuAt(event.clientX, event.clientY),
});

const stopMenu = onContextMenu(grid, ({ clientX, clientY, pointerType }) => {
  openMenu({ x: clientX, y: clientY, source: pointerType });
});

stopPress();
stopMenu();
```

`/pointer` is stateless: it adds per-element listeners and returns a cleanup. Long press defaults to 500 ms and 10 px of movement, for touch and pen only. `onContextMenu` normalizes mouse right-click, the keyboard ContextMenu key / Shift+F10 (element center), and touch long press (iOS Safari), and prevents the browser menu.

### Keyboard utilities (`/keyboard`)

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];

const roving = createRovingFocus({ container: menu, items: getItems });

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (item) => item.focus(),
});

menu.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) event.preventDefault();
});
```

`createRovingFocus` keeps exactly one item tabbable, moves focus with arrows (orientation and RTL aware), wraps, supports Home/End, and skips disabled items. `createTypeahead` is a 500 ms type-to-find buffer that attaches no listeners (pass it each `keydown`), starts after the active item and wraps, cycles repeated characters, and matches case- and accent-insensitively, including Vietnamese `đ` (`"dau"` finds `"Đậu"`). Space continues a query but never starts one.

Both helpers also have an **index mode** for virtualized collections, where only a window of the items is rendered: pass `count` + `getItemAt` (and optionally `ensureRendered`) to `createRovingFocus`, or `count` + `getTextAt` to `createTypeahead`. Movement and typeahead then work on logical indexes, render an item before focusing it, and never scan more than `count` items per key press. The two modes are a discriminated union, so mixing `items` with `count` does not compile.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` tracks one input's IME composition: `composing`, the marked `data`, and `justEnded(event)`, which stays true for the rest of the task after `compositionend` so Safari's committing Enter is not treated as a command. `isImeComposing` is re-exported so every handler shares one definition (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` drives `aria-activedescendant` navigation while keeping DOM focus on `container` (`E43`), supports async `ensureRendered` with stale-move cancellation (`E27`) and nearest scroll-into-view (`E44`), and ignores IME composition (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) provide cross-platform (`Mod`) and non-Latin layout (`event.code`) shortcut matching while filtering AltGr, dead keys, and IME composition. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) implement WAI-ARIA Window Splitter keyboard navigation with RTL support and `aria-value*` updates.

### Positioning (`/position`)

```ts
import { autoUpdate, computePosition } from "@zealakit/ui-engine/position";

const update = () => {
  const { x, y, placement } = computePosition(trigger, panel, {
    placement: "bottom-start",
    offset: 8,
    flip: true,
    shift: true,
  });
  panel.style.transform = `translate(${x}px, ${y}px)`;
  panel.dataset.side = placement.split("-")[0];
};

const stop = autoUpdate(trigger, panel, update);
stop();
```

`computePosition` is synchronous (D19) and returns `x`, `y`, the final `placement`, `strategy`, measured `rects`, and the applied `shift`. Placements are the 12 floating-ui values with RTL-aware alignment; options are `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary`, and `strategy`. It has no middleware array:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | compute from `result.rects` and `result.shift` (D11) |

`autoUpdate` owns per-instance listeners and observers (D20), coalesces updates into one per frame, and removes everything in its cleanup. The engine's own parity harness compares it with `@floating-ui/dom` on Chromium, Firefox, and WebKit.

### Floating (`/floating`)

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: trigger,
  floating: () => panel,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [trigger],
  onOpenChange: (open) => {
    panel.hidden = !open;
  },
});

floating.open();
```

`createFloating` wires positioning, `autoUpdate`, portal target resolution (`resolvePortalTarget`), layer dismissal, and optional focus trapping into one handle (`open()`, `close()`, `setOptions()`, `destroy()`). Use `portal: "auto"` so popovers opened inside a modal dialog stay outside inert ancestors.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` resolves when the element's finite CSS/WAAPI animations settle: immediately when nothing is animating (E32), and only after the safety `timeout` when the element's animations never end (E33). `createPresence` wraps it with `exit()`, `cancel()` (no completion after a cancel, E34) and `destroy()`. The default timeout is 1000 ms; notice passes 10000 ms for its longer toasts. `prefers-reduced-motion` is the package's decision: presence waits for whatever is actually running, and resolves at once when the package removed the animation (E36). `/presence` also exports the timing types shared by components (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): types only, and each component keeps its own defaults (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` claims the page-wide gesture at the threshold before taking pointer capture (E23), respects foreign `data-zealakit-gesture-handle` owners (E25), cancels on native `dragstart` (E26) or Escape via a temporary layer, acquires the interaction lock, batches moves and optional `createAutoScroll` updates into one `requestAnimationFrame` loop (NP9), and suppresses the trailing `click`. Also exports `clampPoint`, `snapToStep`, `snapToGrid`, and `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` extracts raw `files`, `text`, `html`, `uriList` (`parseUriList`), and custom MIME values without ever parsing HTML into the DOM (`E49`, `NS8`), while `isSafeUrlScheme` blocks obfuscated `javascript:`, `vbscript:`, and non-image `data:` URLs (`E50`, `NS9`).

## Server rendering

Importing the package has no side effects: no `window`, `document`, listeners, or timers are touched until an API is called. Page state is created lazily and holds no DOM references while idle.

`createId` uses one page-wide counter and does **not** promise the same value on the server and the client. On SSR, use the framework's mechanism (for example React's `useId`) for markup and reserve `createId` for client-only or vanilla code.

## Browser support

Baseline "widely available". The release matrix runs real-browser tests on Chromium, Firefox, and WebKit, plus unit tests on Node with `happy-dom`; see `docs/specs/` and the CI workflows.

## Security

- No `innerHTML`, `outerHTML`, or `insertAdjacentHTML`; content is written through nodes and
  `textContent`.
- No `eval`, `new Function`, or injected `<style>` elements, and no `setAttribute("style")`.
  Styles are written through the CSSOM (`element.style.setProperty`), so a strict CSP needs no
  `unsafe-inline`, and Trusted Types are unaffected.
- Nothing sensitive is stored on `globalThis`: every script on the page can read `Symbol.for` keys.

## Size

Minified bytes per entry, measured with `pnpm size` (gzip/brotli included). Size is reported, not enforced; a release is never blocked on it.

| Entry | Minified (bytes) | gzip (bytes) | brotli (bytes) |
| --- | ---: | ---: | ---: |
| `createId` | 878 | 497 | 433 |
| `createLayer` | 7,419 | 2,748 | 2,481 |
| `createFocusScope` | 12,575 | 4,154 | 3,746 |
| `createScrollLock` | 2,183 | 966 | 851 |
| `announce` | 2,568 | 1,115 | 991 |
| full root entry | 20,316 | 6,488 | 5,845 |

## License

MIT
