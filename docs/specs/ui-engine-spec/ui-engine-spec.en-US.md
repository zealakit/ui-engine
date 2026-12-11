# @zealakit/ui-engine — Technical Specification

Nov 23, 2026 · @nqhed

## 1. Overview

`@zealakit/ui-engine` is layer 0 of the Zealakit headless ecosystem: a single runtime per page coordinating floating layers, focus, and announcements for every package. This document is the **target design**, not a description of existing code. Code copied from `overlay-core` has not been verified; during implementation, code must be fixed to match this specification, not the other way around.

Design principles:

1. **Small and stable kernel.** The kernel is the protocol between packages. Every kernel export is a long-term commitment.
2. **Only extract when 2+ packages share the same semantics.** Do not add utilities "to complete a set". No lodash-style generic functions.
3. **Zero-dependency, framework-agnostic, SSR-safe.** No `dependencies`; no React/Vue/Svelte imports; do not touch `window`/`document` at import time.
4. **Agnostic of consumer packages.** The engine does not import any `@zealakit/*` package and has no concept of "popover", "select", or "grid".
5. **Page-wide singleton.** Multiple engine copies and multiple frameworks on the same page still share one state (section 3).

1.0 scope:

| Component | Layer | Included in 1.0.0-beta.1 | Included in 1.0.0 |
| --- | --- | --- | --- |
| Page-wide state protocol | Kernel | Yes | Yes |
| Layer stack & dismissal | Kernel | Yes | Yes |
| Focus scope | Kernel | Yes | Yes |
| Scroll lock | Kernel | Yes | Yes |
| Id | Kernel | Yes | Yes |
| Announcer | Kernel | No | Yes |
| `/pointer`, `/keyboard`, `/position` | Utility | No | Yes |
| `/presence`, `/store` | Utility | No | Post-1.0, as needed |

## 2. Repo & package structure

`zealakit` is an org on GitHub and npm. Each package is a separate repo in the org; `ui-engine` is also a separate repo. No monorepo is used.

### 2.1. Repos in the org

```
github.com/zealakit/
├── ui-engine      → npm: @zealakit/ui-engine
├── overlay        → npm: @zealakit/overlay-core, -react, -vue, -svelte, -vanilla
├── omniselect     → npm: @zealakit/omniselect-*
├── chrono         → npm: @zealakit/chrono-*
├── datagrid       → npm: @zealakit/datagrid-*
├── notice         → npm: @zealakit/notice-*
├── disclosure     → npm: @zealakit/disclosure-*
└── pattern-input  → npm: @zealakit/pattern-input-*
```

Package repos do not contain `ui-engine` code. They consume `ui-engine` from npm like any other library.

### 2.2. Where to declare ui-engine

| Location | Declare in | Why |
| --- | --- | --- |
| Package repo (overlay, omniselect...) using the engine | `devDependencies` | To build and test inside the repo |
| Package repo, same package | `peerDependencies` (`^1`) | Tells the user's app it needs the engine without installing a separate copy |
| User's app | `dependencies` | Installs exactly one copy of the engine for the entire app; all Zealakit packages share this copy |

Packages that do not use the engine declare nothing. No package may put the engine in `dependencies` or bundle the engine into its `dist`.

**Peer range when using `/internal` (D36, X23):** packages using only public entries declare peer `^1.0.0-beta.1`. Packages importing `@zealakit/ui-engine/internal` declare peer `~<minor>` — during beta this is **exact** `1.0.0-beta.1` — because `/internal` may only change in a minor release, never in a patch. This prevents an app from arbitrarily pulling a minor engine release that changes the coordinator underneath an already-published package.

Example `package.json` of `@zealakit/overlay-react`:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

User app:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

When developing the engine and a package simultaneously, the package repo temporarily points to the local engine using `pnpm link`, and must revert to the npm version before release.

### 2.3. ui-engine repo structure

```
ui-engine/
├── src/
│   ├── index.ts         # root entry: kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — not publicly exported
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # shared types: Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

Engine's `package.json`:

```json
{
  "name": "@zealakit/ui-engine",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./pointer": { "types": "./dist/pointer/index.d.ts", "import": "./dist/pointer/index.js" },
    "./keyboard": { "types": "./dist/keyboard/index.d.ts", "import": "./dist/keyboard/index.js" },
    "./position": { "types": "./dist/position/index.d.ts", "import": "./dist/position/index.js" },
    "./package.json": "./package.json"
  }
}
```

Rules:

- The engine has no `dependencies`. CI fails if this field is non-empty.
- Only what is listed in `exports` is public API. No deep imports like `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` never appears in `exports`. The sole exception (D36): subpath `./internal` points to a thin `src/internal-api/` folder exporting only page-wide coordinators (drag/gesture, F6 focus regions) on an allow-list, tagged `@internal`, excluded from the root barrel and public docs, with no SemVer guarantee. The `src/internal/` folder itself is never exported.
- Subpaths do not import one another, except `types/` and `internal/`.

## 3. Page-wide state protocol

All shared state lives on `globalThis` under a versioned `Symbol.for` key. Thus two engine copies (duplicate installs, or bundled across two micro-frontends) still share one layer stack.

```ts
// internal/global-state.ts
const PROTOCOL = 1;

export function getGlobalState<T>(name: StateName, create: () => T): T {
  const key = Symbol.for(`@zealakit/ui-engine/v${PROTOCOL}/${name}`);
  const store = globalThis as Record<symbol, unknown>;
  return (store[key] ??= create()) as T;
}

type StateName =
  | "layers"
  | "focus-scopes"
  | "scroll-lock"
  | "ids"
  | "announcer"
  | "listeners"
  | "gestures"
  | "regions";
```

Rules:

1. **Closed name list.** `StateName` is a fixed union. Adding a new name is allowed in a minor; renaming or removing a name requires incrementing `PROTOCOL`.
2. **State shape is part of the protocol.** An older and a newer engine copy sharing `v1` will read each other's state. Only **adding** optional fields is allowed; never change types, change semantics, or remove fields.
3. **Incrementing `PROTOCOL` only happens with an engine major.** At that point `v1` and `v2` coexist without seeing each other. Release notes must state this clearly.
4. **Lazy and SSR-safe.** State is only created on first use. On the server, per-request DOM state must never be written to `globalThis` (layers and focus are only created when `document` exists).
5. **Listener hub.** The kernel attaches exactly one `keydown` and one `pointerdown` (capture) listener on `document` for the entire page, stored in `listeners`. Listeners are removed when no registered layers remain.
6. **Duplicate version detection.** The `layers` state records the engine version that created it. In dev mode, if two different versions are detected in use together, log a warning once.

## 4. Kernel: Layer stack & dismissal

Every floating layer on the page (popover, menu, dialog, grid cell editor, editor toolbar) registers into **one** stack. Only the stack decides which layer receives Esc or outside clicks; components do not listen to these events directly.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // region belonging to the layer
  parent?: LayerHandle | null;       // logical parent (used when the layer is portaled outside the parent's DOM)
  inside?: ElementSource[];          // other regions considered "inside", e.g., trigger button
  modal?: boolean;                   // default false; true = block outside clicks from passing to lower layers (backdrop inert handled by overlay)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // default true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // default true
    focusOutside?: boolean;          // default false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = bottommost layer
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // called when layer closes or unmounts
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Semantics:

1. **Order.** Layers registered later sit on top. `parent` only indicates parent–child relationship and the "inside" region, without changing order.
2. **Inside region of a layer** = `element` + `inside` + inside regions of all child layers (including portaled child layers).
3. **Esc.** Only the topmost layer receives it. If that layer has `escapeKey: false`, the event is swallowed and no layer closes (E1). If that layer has `escapeKey: "ignore"`, the layer is skipped and Esc continues down to the layer beneath it (E15). Ignored if `event.defaultPrevented` or `event.isComposing` (IME composition).
4. **Outside click.** Walks from the topmost layer downward. Each layer where the press point is outside its inside region receives `outside-press`. Stops at the first layer containing the press point, or at a `modal` layer. Result: clicking blank page space closes the entire menu chain; clicking a parent layer closes only the child layer. A layer with `outsidePress: false` is skipped rather than acting as a stop, so lower layers can still close (E16).
5. **The component owns the close decision.** The engine only calls `onDismiss`. The component updates its own state and calls `release()`. If the component does not close, the layer remains in the stack.
6. **Cascading close.** When a parent layer calls `release()`, all still-open child layers receive `parent-dismissed` first, from deepest child upward.
7. **Listener timing.** `pointerdown` in capture phase on `document`; `keydown` in bubble phase so inner components (e.g., an input) have a chance to `preventDefault` first.

&#91;embedded content: dismissal flow · Esc and outside click\]

Esc never closes more than one layer. Outside click can close multiple layers, stopping immediately at the layer containing the press point or a modal layer.

### Non-modal layers and parallel overlays

By default a modal layer blocks everything else: focus is trapped, outside clicks do not pass through, and the background is inert. Some overlays need to coexist with the page (pinned panels, chat bubbles, toasts with buttons): open while still allowing interaction outside, closed via manual button. This is not the default; devs opt in using the independent options below.

| Option | Default | Parallel overlay |
| --- | --- | --- |
| modal | false for popover, true for dialog | false |
| background inert (handled by overlay, not engine) | follows modal | not applicable |
| focus scope trap | false, enabled for dialog | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (or true if Esc should close it) |

Three rules so parallel overlays do not break other layers:

- `escapeKey: false` remains E1 (swallows Esc, layer has unfinished work). To mean "Esc is unrelated to this layer", use `"ignore"`.
- `outsidePress: false` means the layer is not a stop when walking outside clicks, so a popover beneath it still closes when clicking outside.
- A modal opening above a parallel overlay locks that layer too (inert applies to all siblings). A parallel overlay opening while a modal is active must live inside the modal's tree, otherwise it remains interactive while everything else is locked (E17).

## 5. Kernel: Focus scope

Focus scope keeps focus within the active region and returns focus to the right place on close. Scopes also form a page-wide stack, separate from the layer stack, though a scope can be linked to a layer.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab wraps inside; default false
  initialFocus?: ElementSource | "first" | "container" | "none"; // default "first"
  returnFocus?: boolean | ElementSource;            // default true: element focused at activate time
  layer?: LayerHandle;                              // focus leaving scope -> layer receives "focus-outside" if enabled
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// Stateless utilities
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// Most recent input modality (for focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Semantics:

1. **Stack.** The newly activated scope sits on top and pauses the scope beneath it. Only the topmost scope traps focus. On deactivate, the scope immediately beneath is restored.
2. **Return focus.** The element is saved on activate. On deactivate, if that element is still in the DOM and focusable, focus moves to it; otherwise, fallback rules in section 8 apply.
3. **Do not steal focus if the user already moved away.** If on deactivate focus is on another element outside the scope (e.g., the user clicked into another input), do not return focus.
4. **Trap.** Tab on the last element wraps to the first, and vice versa. If no focusable element exists, keep focus on `container` (`container` needs `tabindex="-1"`).
5. **Modality.** Updated from `keydown` (keyboard), `pointerdown` (pointer), and focus with no preceding input event (virtual, e.g., screen reader). Shares the listener hub from section 3.

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // returns unlock function
```

- Page-wide reference counting: only the first lock modifies styles, and only the final unlock restores them. Two nested dialogs do not make the page scrollable when the inner dialog closes.
- Saves and restores the exact prior `overflow` and `padding-right` values of `document.documentElement`; compensates for scrollbar width so the page does not jump.
- Calling the unlock function twice must not make the count negative.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- Page-wide counter shared across all packages so ids never collide even when mixing frameworks.
- No guarantee of server–client match. Adapters use their framework's own mechanism when SSR is needed (e.g., React's `useId`) and only use `createId` on the client or in vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- A single page-wide pair of live regions (`polite` and `assertive`), lazily created on the first `announce` call, hidden with visually-hidden CSS, appended to `document.body`.
- Repeating the exact same message as the previous announcement must still be read aloud: clear the content and re-write it on the next frame.
- `announce` must never steal focus. Do not use for interactive content (that is the component's job, e.g., a toast with buttons).

## 7. Utilities

Utilities do not hold page-wide state and can evolve faster than the kernel. Each subpath is only added when 2 or more packages need it.

| Subpath | Planned API | Needed by | Milestone |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — normalizes right-click and touch long-press | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (arrows, Home/End, wrap, orientation, RTL), `createActiveDescendant(opts)` (moves `aria-activedescendant` without stealing DOM focus, async `ensureRendered` + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (fast typing to search, resets after timeout), `createCompositionGuard(el, { onEnd })` (composition state of a single input: `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (cross-platform `Mod` shortcut, `code` fallback, ignores AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (APG Window Splitter). Both `createRovingFocus` and `createTypeahead` have an **index mode** for virtualized collections: `{ count, getItemAt, ensureRendered? }` for roving and `{ count, getTextAt, onMatch(item \| null, index) }` for typeahead; only one of the two modes may be passed (union, `exactOptionalPropertyTypes` rejects mixing) | omniselect, overlay menu, disclosure, chrono, treeview (virtualized), quill (mention menu) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — replaces `@floating-ui/dom`. `autoUpdate` follows the virtual reference's `contextElement` for scroll/resize and additionally listens to visual viewport `scroll` (A.1, D11) | overlay, omniselect, chrono-picker, quill toolbar | 1.0 (required for overlay to drop `@floating-ui/dom`) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` and `waitForExit(el, { timeout?, subtree? })`; waits for animation/transition completion before DOM removal, with a safe timeout, plus the animation timing types (E37). **Built in beta.1** per X14 (user OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, plus `claimGesture` / `acquireInteractionLock` re-exports | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (raw `DataTransfer` extraction without DOM HTML parsing + URL scheme validation) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` with `get`, `set`, `subscribe` | `*-core` packages | Post-1.0, only if packages agree on semantics |

Out of engine scope: datagrid's grid navigation, chrono's drag engine, pattern-input's lexer, and any generic helpers unrelated to browser interaction.

## 8. Edge behavior rules

The scenarios below are where packages tend to diverge. Each row is a proposal; once decided, that row becomes a mandatory test case (section 9).

| # | Scenario | Proposed rule |
| --- | --- | --- |
| E1 | Topmost layer has `escapeKey: false` | Esc is swallowed, no layer closes, not passed to lower layers (decided) |
| E2 | Esc while composing IME (Vietnamese, Japanese) | Ignored if `isComposing` or `keyCode === 229` |
| E3 | Input inside layer handles Esc itself (e.g., clearing search box) | Input calls `preventDefault`; engine ignores already-prevented events |
| E4 | Click on the open layer's own trigger | Does not count as outside click if trigger is in `inside`; component toggles itself. Prevents close-then-reopen bug |
| E5 | Outside click with right or middle mouse button | Only primary button (`button === 0`) or touch counts as outside click. Right-click outside opens a new menu; the new menu registers its layer and the old menu closes via `parent-dismissed` or by the component |
| E6 | Press starts inside layer, drags and releases outside (text selection) | Does not close: only `pointerdown` position is evaluated |
| E7 | Click on page scrollbar | Does not close if press point is outside `documentElement`'s `clientWidth`/`clientHeight` |
| E8 | Click into a cross-origin iframe | No `pointerdown` received. Only layers with `focusOutside: true` close (via blur) |
| E9 | Target element for returning focus was removed from DOM | Try in order: `container` of scope immediately below, `container` of parent layer, `document.body`. Never throws |
| E10 | Layer unmounts without calling `release()` | During event handling, engine automatically removes layers whose `element` is no longer `isConnected` and warns in dev |
| E11 | Two layers registered in the same frame | Ordered by `createLayer` call order, not DOM order |
| E12 | Child layer portaled to `body` | Still inside parent via `parent`. Clicking child does not close parent |
| E13 | Datagrid editing cell is a "layer" even though not floating | Allowed: any state dismissible by Esc registers a layer. Required for the 3-level Esc scenario to work |
| E14 | Two engine copies with different versions sharing `v1` | Share state; warn in dev (section 3) |
| E15 | Topmost layer has `escapeKey: "ignore"` (parallel overlay) | Layer is skipped when evaluating Esc; Esc continues down to the next layer that handles Esc. Differs from E1: does not swallow |
| E16 | Topmost layer has `outsidePress: false` | Skipped during outside-click walk, does not act as a stop; lower layer still receives `outside-press` if press point is outside its region |
| E18 | Two places cross the movement threshold on the same `pointermove` | Listener running first wins (§13.3); the other receives `null` and must not start dragging (decided) |
| E19 | Gesture owner's element is removed mid-drag without `release()` | Pruned per §13.6; next claim succeeds, dev warns once (decided) |
| E20 | F6 while focus is inside a cross-origin iframe | Parent page does not receive the key so nothing happens; no workaround (decided) |
| E21 | Region's element is removed without `release()` | Pruned on the next F6, `getOwningRegion`, or `update()`, dev warns once (E10 style, decided); unmounted regions are never pruned (awaits portal or lazy render) |
| E17 | Parallel overlay opens while a modal layer is active | Must live inside the modal's tree (or be excluded from inert list); otherwise it remains interactive while the background is locked. A modal opening above a parallel overlay locks it too |
| E22 | Focus region inside shadow root, and F6 order across shadow hosts | Ownership and F6 order follow the **composed tree**. A target inside a shadow root belongs to the innermost region whose element contains the target's host chain. Regions in different shadow trees are ordered by the outermost host where they share a tree, then by position within that host (decided) |
| E23 | `setPointerCapture` before claiming gesture | Capture only **after** `claimGesture` succeeds. Capturing early breaks §13.3 because subsequent `pointermove` events retarget to it, so inner elements never see the threshold (decided) |
| E24 | Where movement threshold is detected | Listen on the **gesture's own element** (bubble phase) or on the capture target, never on `window`/`document`. `window` is only used for `blur` as a cancel signal (decided) |
| E25 | Handle priority in nested gestures | An element with `data-zealakit-gesture-handle="<owner>"` belongs to component `<owner>`. A session ignores `pointerdown` whose `composedPath()` encounters another owner's handle **before** its own root. Thus dashboard title bars or pane separators win over inner content (decided) |
| E26 | Browser native drag interferes with pointer session | Pointer drag handles set `draggable="false"` on themselves and inner images. A native `dragstart` occurring during a session cancels the session with reason `"native-drag"` (decided) |
| E27 | A new move arrives while the previous `ensureRendered` has not finished | Latest move wins: pending focus from the old move is canceled, only the latest index is focused after render (decided) |
| E28 | Collection `count` shrinks below the active index | Active index clamps to the last enabled item; if `count === 0` there is no active index (`-1`) (decided) |
| E32 | `waitForExit` when element has no animations | Resolves immediately in the same task, without waiting for timeout (decided) |
| E33 | `waitForExit` when animation runs infinitely (`iteration-count: infinite`) | Infinite animations are ignored (no finite `endTime`); only the safety timeout resolves (decided) |
| E34 | `cancel()` in `createPresence` while exit is pending | `onExitComplete` is not called; a subsequent `exit()` starts fresh (decided) |
| E35 | Element removed from DOM mid-exit wait | Safety timeout resolves; `onExitComplete` runs exactly once. Do not read layout after element disconnects (decided) |
| E36 | `prefers-reduced-motion: reduce` | Presence does not alter its behavior: the package decides animations (usually skips them), presence simply waits for whatever is running. If animation ends immediately, resolves immediately (E32) (decided) |
| E37 | Animation timing types shared by components | `/presence` exports `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` and `ResolvedAnimationTiming` as types only (no runtime code). Each component sets its own defaults and extends them with its own fields |
| E30 | Key arrives right after `compositionend` (Safari sends `compositionend` before the confirming Enter `keydown`) | `justEnded(event)` returns `true` for the rest of the **current task** and clears on the next task. Consumers ignore that key when `composing` or `justEnded` is true (decided) |
| E31 | Multiple places need the definition of "IME composing" | A single definition in `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), used for Escape (E2), typeahead, and `createCompositionGuard`; no place reimplements the check (decided) |
| E29 | Typeahead in index mode | Searches from `activeIndex + 1`, wraps exactly once, scans at most `count` items per key; `onMatch` receives `item === null` because the element may not be rendered yet. When the active item is unrendered, roving keeps `tabindex="0"` on the container so Tab can return (decided) |
| E38 | Pure drag helpers (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Work in Node/SSR without DOM and handle negative coordinates and RTL deterministically |
| E39 | `getDropZone` partitioning | Splits `"before"` / `"after"` (50/50 when `inside: false`) or `"before"` / `"inside"` / `"after"` (middle `insideRatio`, default `0.5`, when `inside: true`), flipping `"before"` / `"after"` on horizontal axis in RTL |
| E40 | `createAutoScroll` stateless frame behavior | Never starts its own `requestAnimationFrame` loop (`NP9`); scrolls nearest scrollable ancestor or explicit container by edge distance and stops on `stop()` |
| E41 | Scale-corrected drag deltas and click suppression | Divides pointer deltas by CSS transform scale on `element` and suppresses the trailing `click` after a completed drag |
| E42 | Drag cancel triggers | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape on the temporary layer, native `dragstart` (E26), or element disconnect cancels the session, releases claim/lock/layer, and calls `onCancel(reason)` once |
| E43 | `createActiveDescendant` keeps DOM focus on container | Moving active index updates `container.setAttribute("aria-activedescendant", id)` and removes it when cleared (`index === -1`) while `document.activeElement` stays on `container` |
| E44 | `createActiveDescendant` scroll-into-view | Scrolls `getItemAt(index)` into view with `block: "nearest"` / `inline: "nearest"` without stealing DOM focus, and respects `scrollIntoView: false` |
| E45 | `createActiveDescendant` IME composition guard | Keys during active IME composition (`isImeComposing(event)`) are ignored without changing `aria-activedescendant` |
| E46 | Cross-layout `matchShortcut` | Matches letters case-insensitively, falls back to `event.code` for digits/punctuation on non-Latin layouts, maps `Mod` to `metaKey` on macOS or `ctrlKey` otherwise, ignores Windows/Linux `AltGr`, dead keys, and `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | Handles `ArrowUp`/`ArrowDown` (`horizontal`) or `ArrowLeft`/`ArrowRight` with RTL swap (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, optional `Enter` toggle, updates `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ignores IME, and prevents default only when handled |
| E48 | `createModalBackground` ref-counted inert manager | Marks non-exempt top-level `document.body` siblings with `inert` and `aria-hidden="true"`, exempts live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), non-visual tags (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`), and optional `exempt` elements; nested modals stack boundaries and restore prior attributes cleanly (idempotent release) |
| E49 | `readDataTransfer` raw payload extraction | Returns `{ files, text, html, uriList, custom, truncated }` from `DataTransfer` (deduplicating `files` vs `items` `getAsFile()`), caps text/html at `maxTextLength` (default 10 MB), and never parses HTML in DOM (`NS8`) |
| E50 | `isSafeUrlScheme` URL validation | Strips ASCII whitespace/control chars, decodes HTML entities and percent-encoding once, allows `http`/`https`/`mailto`/`tel`/relative/`#hash`, allows `data:image/(png\|jpeg\|gif\|webp)` only when `allowDataImage: true`, and rejects `javascript:`/`vbscript:`/`data:text/html` (`NS9`) |

## 9. Required tests

Tests are the living documentation of this specification: every rule in sections 4, 5, 6 and every decided row in section 8 has at least one test bearing the same code.

| Layer | Tool | Scope |
| --- | --- | --- |
| Unit | `node:test` + happy-dom (like overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state; rows E1–E14 |
| Real browser | Playwright: Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), scrollbar (E7), iframe (E8) — things happy-dom does not simulate accurately |
| Protocol | Unit | Two separately loaded engine copies (two module instances) share one stack; `v1` and `v2` do not see each other |
| SSR | Node without DOM | Importing every entry throws no errors and writes nothing to `globalThis` |
| Package | CI script | Empty `dependencies`; `exports` does not expose `src/internal/` (only `./internal` → `src/internal-api/` per D36); per-entry size budget; no unused exports (knip) |
| Tree-shake | Test bundle with esbuild | Importing only `createId` produces a bundle containing no layer or focus code |

Integration scenarios (run in the engine repo using mock components, no dependency on real packages):

1. Three nested layers (editor → editing cell → dropdown): 3 Esc presses close in exact order, focus returns to the right place after each.
2. Clicking the middle layer closes only the topmost layer; clicking blank space closes all three.
3. Modal dialog nested inside modal dialog: scroll lock holds until the outermost dialog closes; Tab does not escape to the outer dialog while the inner dialog is open.

## 10. Quality requirements

Each requirement has a concrete verification so CI blocks automatically. Numbers marked "proposed" will be finalized after measuring the first clean build.

### 10.1. Security

| Code | Requirement | Verification |
| --- | --- | --- |
| S1 | No `innerHTML`, `outerHTML`, `insertAdjacentHTML`. Announcer writes only via `textContent` (prevents XSS when apps pass user content into announcements) | Lint bans these APIs |
| S2 | No `eval`, `new Function`, no `<style>` tag injection. Styles are only set via CSSOM (`el.style.overflow = ...`), never via `setAttribute('style')`. Thus the engine runs under strict CSP (no `unsafe-inline` needed) and Trusted Types | E2e tests run under strict CSP headers |
| S3 | State on `globalThis` uses `Map` or `Object.create(null)`. Reading state written by another engine copy must validate its shape before use. Never store sensitive data there, because any script on the page can read `Symbol.for` | Unit tests with malformed state shapes |
| S4 | Supply chain: zero dependencies, no `postinstall` script, publish from GitHub Actions with `--provenance`, 2FA enabled for npm org | CI checks `package.json`; org configuration |

### 10.2. Performance

| Code | Requirement | Verification |
| --- | --- | --- |
| P1 | When no layers are registered, the engine runs nothing: no listeners, no timers | Test counts listeners back to 0 after all `release` calls |
| P2 | Each event type has only one listener per page. Listeners not needing `preventDefault` are marked `passive` | Listener hub unit test |
| P3 | Hot paths (`keydown`, `pointerdown`) do not read layout in a loop. At most one read (scrollbar check, E7), and all reads happen before writes | Code review; Performance panel on large datagrid |
| P4 | No memory leaks: registering and releasing 10,000 layers leaves an empty stack with no retained element references | Unit test and heap snapshot in e2e |
| P5 | Imports have no side effects; tree-shakeable per subpath | Test bundle with esbuild (section 9) |
| P6 | Measure and track per-entry bundle size to catch unexpected growth. Do not block releases on size; prioritize fewer bugs over size | `size-limit` or `size-budgets.json` in CI |
| P7 | Datagrid benchmark does not regress after migrating to the engine | Existing benchmark in datagrid repo |

### 10.3. Quality

| Code | Requirement | Verification |
| --- | --- | --- |
| Q1 | TypeScript `strict` plus `exactOptionalPropertyTypes`. No `any` in public API. Consistently use `type`, not `interface` | `tsc`, lint |
| Q2 | Locked public API: every signature change appears in the PR | API Extractor generates API report file; CI fails if file changes without a changeset |
| Q3 | Valid `exports` and `.d.ts` for ESM, TypeScript, and bundlers | `publint` and `@arethetypeswrong/cli` in CI |
| Q4 | Every rule in the spec has a test with the same code. Kernel line coverage ≥ 90% (proposed) | `node --test --experimental-test-coverage` |
| Q5 | Works across Chromium, Firefox, WebKit. Supported browsers clearly documented (e.g., Baseline "widely available") | Playwright matrix |
| Q6 | Dev warnings are completely stripped from production builds | Test bundle in production mode, verify no warning strings remain |
| Q7 | No unused exports | knip in CI |
| Q8 | Every export has TSDoc; API reference auto-generated | Lint TSDoc |
| Q9 | Every release has a changeset, following semver | changesets |

## 11. Release criteria

**1.0.0-beta.1: trial kernel.** API is still allowed to change.

- [ ] Kernel code matches sections 3–6 (code copied from `overlay-core` has been audited and fixed per spec).
- [ ] Clean build, clean typecheck, no leftover files (positioning, animation types).
- [ ] Unit tests for layer stack, focus scope, scroll lock, id, global-state pass.
- [ ] `package.json` has `private` removed, short README and LICENSE present.
- [ ] Published to npm under the `next` tag.

**1.0.0: lock protocol.** After this milestone every kernel API change is breaking.

- [ ] Every row in section 8 is decided and tested.
- [ ] Announcer, `/pointer`, `/keyboard`, `/position` present; overlay has dropped `@floating-ui/dom`.
- [ ] Real-browser tests pass on Chromium, Firefox, WebKit.
- [ ] Three integration scenarios in section 9 pass.
- [ ] At least one real package (overlay) has migrated to the `next` engine release without requiring kernel API changes.
- [ ] Size of each entry has been measured and documented in README.
- [ ] API reference generated from TSDoc.

## 12. Design decisions

| Topic | Decision | Status |
| --- | --- | --- |
| `/position` and zero-dependency | Ensure ecosystem-wide zero-dependency. `/position` belongs to 1.0; overlay must drop `@floating-ui/dom` before engine reaches 1.0 | Decided |
| Id prefix | `zealakit-` (explicitly named to minimize collisions with other libraries) | Decided |
| E1: topmost layer disables Esc | Swallow the event, do not pass down to lower layers. Reason: a child layer disables Esc usually because it has unfinished work (unsaved form, drag operation); if Esc fell through and closed the parent, the child would be lost too, the exact thing it wanted to prevent | Decided |
| Bundle size | As small as possible, but quality and fewer bugs take priority. Measure and track, do not block releases on size | Decided |
| Function naming | Standardize `create*` prefix for functions creating resources that need release: `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. Action or query functions keep verbs: `announce`, `getTopLayer`, `subscribeLayers` | Decided |
| Background inert for modals | Keep in overlay, with internal ref-counting, because currently only overlay creates modals (2+ packages rule). Move into engine when a second package needs modals; that is an additive minor change, non-breaking. Inert applies only to modal layers | Decided |

## 13. Internal coordinator: gesture (D26, D36)

`@zealakit/ui-engine/internal` holds the `gestures` state so the entire page has at most one active gesture (drag-and-drop, column resize, block drag). Packages use it through the internal subpath, without reading `globalThis`.

```ts
type GestureRecord = {
  id: string;
  kind: string;
  element: ElementSource;
  pointerId: number | null;
  cancel: (reason: string) => void;
};
type GesturesState = { owner: GestureRecord | null };
```

Rules:

1. **`§13.1` One owner per page.** State lives on `globalThis` under protocol key `v1`, so all engine copies on the page share one owner.
2. **`§13.2` `claimGesture(options)` returns a claim when there is no owner, otherwise `null`.** First to claim wins; no preemption.
3. **`§13.3` Claim on the event that crossed the movement threshold, from a bubble listener.** Thus the innermost interactive element (a resize handle inside an editor block) claims first, and outer gestures receive `null`.
4. **`§13.4` `claim.release()` is idempotent.** Releasing a stale claim (owner already changed) does nothing.
5. **`§13.5` `cancelActiveGesture(reason)` calls the owner's `cancel` once then clears the owner.** If `cancel` throws, report via `reportLayerError` and still clear the owner.
6. **`§13.6` A claim whose `element` was once connected and later disconnected is pruned on the next `claimGesture`, `getActiveGesture`, or `cancelActiveGesture`** (E10 style, dev warns once). A claim that has never mounted remains owner: it only ends via `release()` or `cancelActiveGesture`, because the element may mount later (portal, lazy render).

The coordinator **adds no listeners and no timers** (P1). Pointer events, Escape (via a temporary layer), and `pointercancel` belong to the drag session in the package.

### `§13.7` Page-wide interaction lock

While a gesture runs, the cursor and text selection are **page-wide** effects. If each package saves and restores `body.style` on its own, two nested gestures (or two engine copies) will overwrite each other's values and leave the page locked. Therefore it is internal engine state, ref-counted like scroll lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // e.g., "grabbing", "col-resize"
  userSelect?: string | null;  // default "none"
  gestureId?: string | null;   // claim this lock belongs to
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

Rules:

1. First `acquireInteractionLock` saves existing values of `document.documentElement` (cursor) and `body` (`user-select`, `-webkit-user-select`); subsequent calls only increment the counter. Each lock keeps its request in `owners`; later `update`/`acquire` wins when writing styles.
2. Styles are only written via CSSOM `style.setProperty(name, value, "important")`. No `setAttribute("style")`, no `cssText` (S2).
3. Final `release()` restores the **exact** saved values, including empty values and original priority. `release()` is idempotent; extra calls never make the count negative.
4. A lock may declare `gestureId`. When `cancelActiveGesture` runs, or §13.6 prunes an owner, locks for that gesture are released along with it.
5. No listeners, no timers (P1). SSR: never touch `document` when unavailable.
6. Validator (S3) for state read from `globalThis`; malformed state is replaced with a dev warning.

## 14. Internal coordinator: F6 focus regions (D26, D36)

The `regions` state holds the focus region tree and which region owns the keyboard. Packages use it through `@zealakit/ui-engine/internal`.

```ts
type RegionRecord = {
  id: string;
  element: ElementSource;
  parent: string | null;
  label: string | null;
};
type RegionsState = {
  records: Map<string, RegionRecord>;
  lastFocused: WeakMap<Element, Element>;
  detach: (() => void) | null;
};
```

Rules:

1. **`§14.1` `createRegion({ element, parent?, label? })` registers a region and returns `{ id, update(), release() }`.** `release()` is idempotent and reparents child regions to the removed region's parent (same idea as D4). `update()` re-resolves `element` (calls getter once): if the region was previously connected and the element is now gone, the region is removed with one dev warning (E21); a region that has never mounted is kept; `update()` is a no-op after `release()` and after removal.
2. **`§14.2` `getOwningRegion(target)` returns the innermost registered region whose element contains `target`.** Portaled child regions are still found via their own element, so `parent` does not participate in determining ownership. Returns `null` when none exists.
3. **`§14.3` F6 moves focus to the next region, Shift+F6 to the previous region, in document order of region elements** (spatial, unlike layer order E11), wrapping around. Nested regions live in the same flat cycle. Exception: a region declaring `parent` (when the parent region is registered and in the same document) is visited immediately after its parent, in document order among children of that same parent, instead of at its own document position; this keeps a region portaled to `body` adjacent to the region that opened it. When the parent region calls `release()`, child `parent` links move up (§14.1), and if no parent remains, the child returns to document order.
4. **`§14.4` The focus target inside a region is the last focused element if still focusable, otherwise the first tabbable element, otherwise the region element itself** (requires `tabindex="-1"`).
5. **`§14.5` When a modal layer is open, F6 cycles only within regions inside the topmost modal's element.**
6. **`§14.6` F6 is ignored when `defaultPrevented`, during IME composition (`isImeComposing`), and when no regions exist.** When handled, it calls `preventDefault` (so the browser does not move focus to its own UI). This is the only place the engine prevents default, noted alongside D2.
7. **`§14.7` The coordinator uses the existing hub: one `keydown` subscription and one `focusin` (for `lastFocused`), attached on the first region and detached on the last** (P1, P2). Does not alter the `listeners` protocol.
8. **`§14.8` Regions in different documents (iframes) are independent: each `Document` has its own cycle.** The hub only listens on the document where the engine copy runs, so an iframe cycles its own regions via the engine copy inside the iframe and the parent page never sees that key (matches E20). Regions whose element belongs to another document are skipped during cycling.

## 15. `/floating`: panel anchored to an element (00-E3, FQ1–FQ7)

Public subpath `@zealakit/ui-engine/floating`. `createFloating` places a panel beside an anchor, moves it to a portal target while open, dismisses it through one non-modal layer, and closes it after its exit animation. Its implementation lives in `src/internal/` and `src/floating/` (the subpath imports only its own files, `types/` and `internal/`).

| Code | Rule |
| --- | --- |
| F1 | Nothing listens while closed. `destroy()` leaves no listener, layer or observer |
| F2 | `open()` moves the panel to the portal target (`"auto"`: the innermost open modal layer that contains the anchor, else `document.body`; `null`: in place; an element: as given), starts `autoUpdate` and creates one non-modal layer. A repeated `open()` does nothing |
| F3 | Escape closes only this panel, reporting `escape-key`. `escapeKey: "ignore"` lets Escape pass to the layer below |
| F4 | An outside press closes this panel with `outside-press`. A press inside the anchor, the panel or `inside` does not |
| F5 | `close()` waits for the exit animation, then moves the panel back to its place. It resolves after the restore. A second `close()` while closing returns the same pending exit, also when called from inside `onOpenChange(false)`; the wait for the animation starts after that callback returns |
| F6 | `open()` during an exit cancels the pending restore; the panel stays in the portal |
| F7 | `parent` links a child floating panel to a parent `FloatingHandle` or `LayerHandle`. Closing or releasing the parent closes open children with `"parent-dismissed"`, and presses inside a child count as inside the parent (E12) |
| F8 | `restoreFocus` returns focus after a close by Escape or outside press, or when focus was inside the panel |
| F9 | `destroy()` while open releases everything, restores the panel and does not call `onOpenChange` |
| F10 | `onOpenChange` is called once per change of open state; a closed panel reports its reason once |
| F11 | `resolvePortalTarget(anchor)` returns the target `"auto"` uses: the content of the innermost open modal layer containing the anchor, else `document.body`; `null` without a document. A framework renders into it and passes `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` names a static `body`, `td`, `th` or `table`, which contain no absolute child. These are skipped; an unpositioned document element stands for the initial containing block (viewport rect plus page scroll). The page scroll is never added on top of a body or html rect, which already includes it.
