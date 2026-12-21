# @zealakit/ui-engine — Technical Specification

Dec 21, 2026 · `@zealakit/ui-engine@1.0.0-rc.1`

## 1. Overview

`@zealakit/ui-engine` is layer 0 of the Zealakit headless UI ecosystem: a zero-dependency, framework-agnostic, SSR-safe runtime that coordinates floating layers, focus, scroll locking, announcements, gestures, and focus regions across packages on the same page.

**Problem Statement.** Each Zealakit package lives in its own repository and may be installed alongside other packages or multiple frameworks on the same page. Without a shared page-wide coordinator, independent packages fight over Escape handling, outside-click dismissal, focus trapping, scroll locking, cursor/selection locks, and DOM IDs.

**Goals & Non-Goals:**
- **Goals:** One page-wide `v1` state protocol (`Symbol.for` on `globalThis`), 8 SemVer-frozen public entries, zero runtime dependencies, strict tree-shaking, SSR safety, and cross-framework compatibility.
- **Non-Goals:** Component libraries, styling/CSS injection, framework adapters, package-specific semantics (e.g., datagrid navigation, chrono drag logic, pattern-input lexing), and speculative post-1.0 utilities such as `/store`.

**Document Boundaries:** To avoid multi-document drift, each repository artifact owns one contract:
- **This document (`ui-engine-spec.en-US.md`):** architecture, invariants, behavioral rules (`E1`–`E50`, `F1`–`F11`), test expectations, and quality gates.
- **`etc/*.api.md` (CI-enforced via `pnpm api:check`):** authoritative TypeScript API surface and exact signatures for all 8 public entries.
- **`docs/specs/protocol-v1/protocol-v1.en-US.md` (test-enforced via `tests/protocol.test.ts`):** authoritative `globalThis` state schemas and compatibility rules.
- **`docs/specs/decisions/decisions.en-US.md`:** binding architectural decision log (`D1`–`D37`).

**Design Principles:**
1. **Small and stable kernel.** Every root export is a long-term SemVer commitment.
2. **Only extract when 2+ packages share the same semantics.** Do not add utilities merely to complete a set.
3. **Zero-dependency, framework-agnostic, SSR-safe.** Empty `dependencies`; no React/Vue/Svelte imports; never touch `window` or `document` at import time.
4. **Agnostic of consumer packages.** Never imports any `@zealakit/*` package and has no concept of "popover", "select", or "grid".
5. **Page-wide singleton.** Multiple engine copies and multiple frameworks on the same page share one runtime state (`§3`).

**1.0 Scope:**

| Component | Entry / Layer | Status in `1.0.0` |
| --- | --- | --- |
| Page-wide state protocol (`v1`) | Kernel (internal) | Included |
| Layer stack & dismissal (`createLayer`, `getTopLayer`, `subscribeLayers`) | Root (`.`) | Included |
| Focus scope (`createFocusScope`, `getFocusableElements`, `isFocusable`, `focusElement`, `getModality`, `subscribeModality`) | Root (`.`) | Included |
| Scroll lock (`createScrollLock`) | Root (`.`) | Included |
| Id (`createId`) | Root (`.`) | Included |
| Announcer (`announce`, `clearAnnouncements`) | Root (`.`) | Included |
| Focus regions (`createRegion`, `getOwningRegion`, `D30`) | Root (`.`) | Included |
| Modal background inertness (`createModalBackground`, `D31`) | Root (`.`) | Included |
| Pointer utilities | `/pointer` | Included |
| Keyboard utilities | `/keyboard` | Included |
| Positioning engine | `/position` | Included |
| Anchored floating panel coordinator | `/floating` | Included |
| Exit animation / presence timing | `/presence` | Included |
| Drag sessions, auto-scroll, geometry, gesture & interaction lock (`D32`) | `/drag` | Included |
| Raw `DataTransfer` & safe URL validation | `/clipboard` | Included |

## 2. Repo & package structure

`zealakit` is an org on GitHub and npm. Each package is maintained in its own repository without a monorepo.

### 2.1. Repos in the org (illustrative)

```text
github.com/zealakit/
├── ui-engine       → npm: @zealakit/ui-engine
├── overlay         → npm: @zealakit/overlay-{core,react,vue,svelte,vanilla}
├── omniselect      → npm: @zealakit/omniselect-*
├── chrono          → npm: @zealakit/chrono-*
├── datagrid        → npm: @zealakit/datagrid-*
├── notice          → npm: @zealakit/notice-*
├── disclosure      → npm: @zealakit/disclosure-*
├── pattern-input   → npm: @zealakit/pattern-input-*
├── quill           → npm: @zealakit/quill-*
└── treeview / resizable / dashboard-grid
```

Package repos do not vendor `ui-engine` code; they consume `@zealakit/ui-engine` from npm.

### 2.2. Where to declare `@zealakit/ui-engine`

| Location | Declare in | Why |
| --- | --- | --- |
| Consuming package repo | `devDependencies` | To build and test inside the package repo |
| Consuming package repo | `peerDependencies` (`^1.0.0` once stable; `^1.0.0-beta.4` during pre-release) | Declares the engine without installing a duplicate copy |
| User's app | `dependencies` | Installs one copy shared by all Zealakit packages |

No package may place `@zealakit/ui-engine` in `dependencies` or bundle it into its `dist`. Per `D37`, `@zealakit/ui-engine/internal` and exact/tilde minor peer pins (`D36`) were removed before `1.0.0`; all 8 public entries share standard SemVer peer ranges.

Example `package.json` for a consuming package:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

### 2.3. `ui-engine` repo structure

```text
ui-engine/
├── src/
│   ├── index.ts          # root entry: layer, focus, scroll-lock, id, announcer, regions, modal-background
│   ├── internal/         # unexported: global-state, listener-hub, layer/, focus/, gestures, interaction-lock, regions, modal-background, position/, presence/
│   ├── announcer/        # root announce / clearAnnouncements wrapper
│   ├── id/               # root createId wrapper
│   ├── scroll-lock/      # root createScrollLock wrapper
│   ├── types/            # shared types (Cleanup, DismissReason, ElementSource, ...)
│   ├── pointer/          # @zealakit/ui-engine/pointer
│   ├── keyboard/         # @zealakit/ui-engine/keyboard
│   ├── position/         # @zealakit/ui-engine/position
│   ├── floating/         # @zealakit/ui-engine/floating
│   ├── presence/         # @zealakit/ui-engine/presence
│   ├── drag/             # @zealakit/ui-engine/drag
│   └── clipboard/        # @zealakit/ui-engine/clipboard
├── etc/                  # API Extractor reports (authoritative public signatures)
├── tests/                # node:test + happy-dom unit, protocol, SSR, and tree-shake tests
├── e2e/                  # Playwright real-browser tests
├── scripts/              # check-package, check-source (oxc-parser), check-size, api, check-publish
├── size-budgets.json
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

Public `package.json` `exports` (all 8 public entries include `"types"`, `"import"`, and `"default"` conditions):

```json
{
  "name": "@zealakit/ui-engine",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js", "default": "./dist/index.js" },
    "./pointer": { "types": "./dist/pointer/index.d.ts", "import": "./dist/pointer/index.js", "default": "./dist/pointer/index.js" },
    "./keyboard": { "types": "./dist/keyboard/index.d.ts", "import": "./dist/keyboard/index.js", "default": "./dist/keyboard/index.js" },
    "./position": { "types": "./dist/position/index.d.ts", "import": "./dist/position/index.js", "default": "./dist/position/index.js" },
    "./floating": { "types": "./dist/floating/index.d.ts", "import": "./dist/floating/index.js", "default": "./dist/floating/index.js" },
    "./presence": { "types": "./dist/presence/index.d.ts", "import": "./dist/presence/index.js", "default": "./dist/presence/index.js" },
    "./drag": { "types": "./dist/drag/index.d.ts", "import": "./dist/drag/index.js", "default": "./dist/drag/index.js" },
    "./clipboard": { "types": "./dist/clipboard/index.d.ts", "import": "./dist/clipboard/index.js", "default": "./dist/clipboard/index.js" },
    "./package.json": "./package.json"
  }
}
```

Rules:
- `dependencies` must stay empty; CI fails if non-empty.
- Only paths listed in `exports` are public API. `src/internal/` is never exported, and `scripts/check-package.mjs` fails CI if any export key/target contains `internal` or if `src/internal-api/` exists (`D37`).
- Subpaths do not import one another directly; shared primitives live in unexported `src/internal/` and `src/types/` (enforced by `scripts/check-source.mjs` via `oxc-parser`).

## 3. Page-wide state protocol (`v1`)

All shared state lives on `globalThis` under versioned `Symbol.for` keys so multiple engine copies on a page share one runtime state. Exact record shapes and validators are defined in [`protocol-v1.en-US.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md).

```ts
const PROTOCOL = 1;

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

export function getGlobalState<T extends object>(
  name: StateName,
  create: () => T,
  validate?: StateValidator<T>,
): T;
```

Rules:
1. **Closed name list.** `StateName` has 10 members. Adding a name is additive in a minor release; renaming or removing a name requires incrementing `PROTOCOL`.
2. **Additive shape evolution.** Copies sharing `v1` read each other's state. Only adding optional fields is permitted; never change types, change semantics, or remove fields.
3. **Major-only protocol bump.** `PROTOCOL` increments only with an engine major release, at which point `v1` and `v2` coexist without seeing each other.
4. **Lazy and SSR-safe.** State is created lazily on first call. Importing any entry never writes to `globalThis`. See `protocol-v1.en-US.md` Rule 4 for server behavior of `layers` and `focus-scopes`.
5. **Listener hub.** `src/internal/listener-hub.ts` manages 4 event types (`keydown` bubble, `pointerdown` capture, `focusin` capture, `focusout` capture) keyed per `Document` in a `WeakMap`. It negotiates `passive` dynamically based on active subscribers and detaches each listener when its last subscriber (across layers, focus scopes, and regions) unsubscribes (`D8`).
6. **Version-mismatch detection.** Every state object carries non-enumerable `STATE_META_KEY` (`Symbol.for("@zealakit/ui-engine/state-meta")`) storing `{ protocol, version }`. Non-extensible state factory results throw `TypeError`. In development builds only (`process.env.NODE_ENV !== "production"`), mismatched versions sharing `v1` warn once per state object (`S3`/`Q6`).

## 4. Kernel: Layer stack & dismissal

Every dismissible layer on the page registers into a single stack. Components do not attach independent Escape or outside-click listeners. Authoritative TypeScript signatures live in `etc/ui-engine.api.md`.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";
type ElementSource<T extends Element = HTMLElement> = T | null | (() => T | null);

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Semantics:
1. **Order.** Layers registered later sit on top. `parent` defines the parent–child relationship and "inside" containment without changing stack order.
2. **Inside region** = `element` + `inside` + inside regions of all child layers (including portaled children, `E12`).
3. **Esc.** Only the topmost layer receives Escape. `escapeKey: false` swallows Escape and closes nothing (`E1`). `escapeKey: "ignore"` skips the layer and continues down (`E15`). Ignored when `event.defaultPrevented` or `isImeComposing(event)` (`event.isComposing || event.keyCode === 229`, `E2`, `E31`).
4. **Outside click.** Walks from topmost layer downward against a snapshot of active layers. Each layer where the press landed outside its inside region receives `outside-press`. Precedence:
   - Stops at the first layer containing the press point.
   - Stops at a `modal: true` layer even when `outsidePress: false` (`D3`).
   - A boolean `outsidePress: false` on a non-modal layer skips that layer without stopping (`E16`).
   - A predicate `outsidePress: (event) => false` stops the walk (`D16`).
5. **Component owns closing.** The engine only invokes `onDismiss`. The component updates state and calls `release()`. Callbacks run against snapshot state so synchronous `release()`/`createLayer()` calls inside `onDismiss` stay safe.
6. **Cascading close.** Calling `parent.release()` notifies still-open child layers with `parent-dismissed` from deepest child upward. A child that ignores `parent-dismissed` is reparented upward with a dev warning (`D4`).
7. **Focus-outside linkage.** `dismiss.focusOutside: true` fires when focus leaves a linked `FocusScope` (`§5`) or blurs into a cross-origin iframe (`E8`).
8. **Listener timing.** `pointerdown` runs in capture phase; `keydown` runs in bubble phase so inner inputs can call `preventDefault()` first (`E3`).

```text
Escape keydown (bubble)   -> top layer -> if "ignore": skip; if false: swallow; else onDismiss("escape-key") & stop
Outside pointerdown (cap) -> top..0    -> if inside or modal or predicate=false: stop; if false (non-modal): skip; else onDismiss("outside-press")
```

### 4.1. Non-modal layers and parallel overlays

`createLayer({ modal: true })` blocks lower outside clicks; it does **not** automatically mark background elements `inert`. Consumers opt into background inertness explicitly via `createModalBackground` (`§6.4`, `D31`). Parallel overlays (pinned panels, chat bubbles, interactive toasts) opt in with independent options:

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` for popover, `true` for dialog | `false` |
| background inert (`createModalBackground`) | opt-in for modal dialogs | not applicable |
| focus scope `trap` | `false` (enabled for modal dialog) | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` |

## 5. Kernel: Focus scope

Focus scopes form a page-wide stack separate from the layer stack, optionally linked to a `LayerHandle`. Authoritative signatures live in `etc/ui-engine.api.md`.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;
  initialFocus?: ElementSource | "first" | "container" | "none";
  returnFocus?: boolean | ElementSource;
  layer?: LayerHandle;
};

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
};

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element | null | undefined): boolean;
export function focusElement(element: Element | null | undefined): boolean;

export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Semantics:
1. **Stack.** The newly activated scope pauses the scope beneath it. Only the topmost scope traps focus.
2. **Initial & return focus.** `activate()` skips `initialFocus` if focus is already inside `container` (`D22`). The previously focused element is saved on activate and restored on deactivate when still connected and focusable; otherwise `E9` fallback applies.
3. **Respect user navigation.** If focus already moved outside the scope before `deactivate()`, do not steal it back.
4. **Trap.** `Tab` / `Shift+Tab` wraps inside the container; if no focusable child exists, focus stays on `container` (requires `tabindex="-1"`).
5. **Modality.** Defaults to `"keyboard"` before any input (`D7`). Updated via the shared listener hub (`keydown` → `"keyboard"`, `pointerdown` → `"pointer"`, focus without preceding input in the same task → `"virtual"`, `D17`).

## 6. Kernel: Scroll lock, Id, Announcer, Modal background, Regions

Authoritative signatures live in `etc/ui-engine.api.md`.

### 6.1. Scroll lock

`createScrollLock(): () => void` uses page-wide reference counting: only the first lock modifies `document.documentElement` (`overflow`, `padding-right` compensating for scrollbar width), and only the final idempotent unlock restores the exact saved `{ value, priority }` values.

### 6.2. Id

`createId(prefix?: string): string` returns `"zealakit-<prefix>-<n>"` (or `"zealakit-<n>"`) from a page-wide counter. It does not guarantee SSR/CSR parity; framework adapters should use native ID hooks (e.g., React `useId`) when hydration matching is required.

### 6.3. Announcer

`announce(message, { politeness?, clearAfterMs? })` and `clearAnnouncements(politeness?)` manage a single page-wide pair of live regions (`polite`, `assertive`), lazily created on first use, marked with `data-zealakit-announcer` (required for `E48` exemption), `aria-live`, and `aria-atomic="true"` (no `role`). Messages are written strictly through `textContent` (`S1`), repeated messages clear and rewrite on the next frame, `clearAfterMs` defaults to `7000` ms (`D10`), and announcements never steal focus.

### 6.4. Modal background (`D31`, `E48`)

`createModalBackground(options: ModalBackgroundOptions): Cleanup` is a ref-counted manager exported from the root barrel. It marks non-exempt top-level `document.body` siblings with `inert` and `aria-hidden="true"`, exempts live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"|"alert"|"log"`), non-visual tags (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`), and caller-supplied `exempt` elements. Empty/null roots return a no-op cleanup without hiding `document.body`. Release is idempotent and restores exact prior attributes.

### 6.5. F6 focus regions (`D30`, `D37`)

`createRegion({ element, parent?, label? })` and `getOwningRegion(target)` are exported from the root barrel (promoted from the removed `./internal` subpath). See `§14` for ordering, modal scoping, and iframe rules.

## 7. Utilities

All 7 utility subpaths are public, tree-shakeable, and tracked in `etc/ui-engine-*.api.md`.

| Subpath | Key Public Exports | Primary Consumers | Milestone |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer`, `isPointerInside`, `createLongPress`, `onContextMenu` | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus` (`dir` / `direction` alias), `createActiveDescendant`, `createTypeahead`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` | omniselect, overlay menu, disclosure, chrono, treeview, quill | 1.0 |
| `/position` | `computePosition` (`strategy: "fixed" \| "absolute"`, `offset`, `flip`, `shift`), `autoUpdate` | overlay, omniselect, chrono, quill | 1.0 |
| `/floating` | `createFloating`, `resolvePortalTarget` (`§15`) | overlay, omniselect, chrono, quill | 1.0 |
| `/presence` | `createPresence`, `waitForExit`, `DEFAULT_EXIT_TIMEOUT_MS`, animation timing types (`E37`) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, `claimGesture`, `cancelActiveGesture`, `getActiveGesture`, `acquireInteractionLock`, `releaseInteractionLocksFor` (`§13`, `D32`) | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` | datagrid, quill, pattern-input | 1.0 |

**`/position` note (`strategy: "absolute"`):** `offsetParent` names a static `body`, `td`, `th`, or `table`, which do not form an absolute containing block. These are skipped; an unpositioned document element stands for the initial containing block (viewport rect plus page scroll), and page scroll is never added twice.

## 8. Edge behavior rules

All rows `E1`–`E50` are accepted behavioral contracts verified by automated tests (`§9`).

| # | Scenario | Rule |
| --- | --- | --- |
| E1 | Topmost layer has `escapeKey: false` | Esc is swallowed; no layer closes and Esc is not passed to lower layers. |
| E2 | Esc while composing IME (Vietnamese, Japanese) | Ignored if `isComposing` or `keyCode === 229`. |
| E3 | Input inside layer handles Esc itself | Input calls `preventDefault()`; engine ignores already-prevented events. |
| E4 | Click on the open layer's own trigger | Treated as inside when trigger is in `inside`; prevents close-then-reopen bugs. |
| E5 | Outside click with right or middle mouse button | Only primary button (`button === 0`) or touch counts as outside click. |
| E6 | Press starts inside layer, drags and releases outside | Does not close; only `pointerdown` position is evaluated. |
| E7 | Click on page scrollbar | Does not close if press point is outside `documentElement`'s `clientWidth`/`clientHeight`. |
| E8 | Click into a cross-origin iframe | No `pointerdown` received; only layers with `focusOutside: true` close via blur. |
| E9 | Focus return target removed from DOM | Try `container` of scope below, `container` of parent layer, then `document.body`. Never throws. |
| E10 | Layer unmounts without calling `release()` | Pruned during event handling when no longer `isConnected`; warns once in dev. |
| E11 | Two layers registered in the same frame | Ordered by `createLayer` call order, not DOM order. |
| E12 | Child layer portaled to `body` | Remains inside parent via `parent`; clicking child does not close parent. |
| E13 | Datagrid editing cell acts as a layer | Any Escape-dismissible state may register a layer (enables the 3-level Esc scenario in `§9`). |
| E14 | Two engine copies with different versions share `v1` | Share state; warn once in dev (`§3`). |
| E15 | Topmost layer has `escapeKey: "ignore"` | Layer is skipped and Esc continues to the next layer below. |
| E16 | Topmost non-modal layer has `outsidePress: false` | Skipped during outside-click walk without stopping; lower layers may still close (`modal: true` still stops per `D3`). |
| E17 | Parallel overlay open while a modal layer is active | Must live inside the modal tree or be exempted; a modal opening above a parallel overlay locks it too. |
| E18 | Two gestures cross threshold on same `pointermove` | Listener running first wins (`§13.3`); the other receives `null`. |
| E19 | Gesture owner element removed mid-drag without `release()` | Pruned per `§13.6`; next claim succeeds, dev warns once. |
| E20 | F6 while focus is inside a cross-origin iframe | Parent page does not receive the key; no workaround. |
| E21 | Region element removed without `release()` | Pruned on next F6, `getOwningRegion`, or `update()` with one dev warning; unmounted regions are kept. |
| E22 | Focus region inside shadow root / across shadow hosts | Ownership and F6 order follow the composed tree. |
| E23 | `setPointerCapture` before claiming gesture | Capture only after `claimGesture` succeeds so inner elements still see the threshold. |
| E24 | Where movement threshold is detected | Listen on the gesture's own element (bubble phase) or capture target; `window` is used only for `blur` cancel. |
| E25 | Handle priority in nested gestures | `data-zealakit-gesture-handle="<owner>"` reserves ownership over outer/inner content along `composedPath()`. |
| E26 | Browser native drag interferes with pointer session | Handles set `draggable="false"`; native `dragstart` cancels the session with `"native-drag"`. |
| E27 | New move arrives while previous `ensureRendered` is pending | Latest move wins; stale pending focus is canceled. |
| E28 | Collection `count` shrinks below active index | Active index clamps to last enabled item, or `-1` when `count === 0`. |
| E29 | Typeahead in index mode | Searches from `activeIndex + 1`, wraps once, scans at most `count` items; `onMatch` may receive `item === null`. |
| E30 | Key arrives right after `compositionend` (Safari) | `justEnded(event)` returns `true` for the rest of the current task and clears on the next task. |
| E31 | Shared IME composing check | Single definition `isImeComposing(event)` (`isComposing \|\| keyCode === 229`) reused across Escape, typeahead, F6, and composition guard. |
| E32 | `waitForExit` when element has no animations | Resolves immediately in the same task without waiting for timeout. |
| E33 | `waitForExit` with infinite animation | Infinite animations are ignored; only the safety timeout resolves. |
| E34 | `cancel()` in `createPresence` while exit is pending | `onExitComplete` is not called; subsequent `exit()` starts fresh. |
| E35 | Element removed from DOM mid-exit wait | Safety timeout resolves once; never reads layout after disconnect. |
| E36 | `prefers-reduced-motion: reduce` | Presence waits for whatever animation runs; if none runs, resolves immediately (`E32`). |
| E37 | Shared animation timing types | `/presence` exports `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, and `ResolvedAnimationTiming` as types only. |
| E38 | Pure drag helpers (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Work in Node/SSR without DOM; handle negative coordinates and RTL deterministically. |
| E39 | `getDropZone` partitioning | Splits `"before"`/`"after"` (50/50 when `inside: false`) or `"before"`/`"inside"`/`"after"` (middle `insideRatio`, default `0.5`); flips horizontally in RTL. |
| E40 | `createAutoScroll` stateless frame behavior | Never starts its own `requestAnimationFrame` loop (`P1`); scrolls nearest scrollable ancestor or explicit container by edge distance. |
| E41 | Scale-corrected drag deltas and click suppression | Divides pointer deltas by CSS transform scale on `element` and suppresses trailing `click` after completed drag. |
| E42 | Drag cancel triggers | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape on temporary layer, native `dragstart`, or disconnect cancels once and releases claim/lock/layer. |
| E43 | `createActiveDescendant` focus retention | Updates `aria-activedescendant` (removes on `-1`) while `document.activeElement` stays on `container`. |
| E44 | `createActiveDescendant` scroll-into-view | Scrolls mounted item with `block: "nearest"` / `inline: "nearest"` without stealing focus; respects `scrollIntoView: false`. |
| E45 | `createActiveDescendant` IME guard | Ignores keys during `isImeComposing(event)`. |
| E46 | Cross-layout `matchShortcut` | Matches letters case-insensitively, falls back to `event.code` on non-Latin layouts, maps `Mod` per platform, ignores AltGr, dead keys, and IME. |
| E47 | `createSeparatorKeys` WAI-ARIA Window Splitter | Handles Arrow keys (RTL swap on vertical), `Shift+Arrow`, `Home`/`End`, optional `Enter`, updates ARIA value attrs, ignores IME, prevents default only when handled. |
| E48 | `createModalBackground` ref-counted inert manager | Marks non-exempt top-level `document.body` siblings `inert` + `aria-hidden="true"`; exempts `[data-zealakit-announcer]`, `[aria-live]`, `role="status"|"alert"|"log"`, non-visual tags, and `exempt` elements; empty/null roots are no-ops. |
| E49 | `readDataTransfer` raw payload extraction | Returns `{ files, text, html, uriList, custom, truncated }`, deduplicates files, caps text/html at `maxTextLength` (default 10 MB), never parses HTML in DOM (`S1`). |
| E50 | `isSafeUrlScheme` URL validation | Strips whitespace/control chars, decodes HTML entities and percent-encoding once, allows `http`/`https`/`mailto`/`tel`/relative/`#hash` (and `data:image/*` when `allowDataImage: true`), rejects `javascript:`/`vbscript:`/`data:text/html` (`S1`). |

## 9. Required tests

Every rule in `§4`–`§6` and `E1`–`E50`, `F1`–`F11` has at least one test carrying its rule code (verified by `scripts/check-spec-coverage.mjs`).

| Layer | Tool | Scope |
| --- | --- | --- |
| Unit | `node:test` + happy-dom | Kernel (`layers`, `focus-scopes`, `scroll-lock`, `id`, `announcer`, `regions`, `modal-background`, `global-state`), all 7 utility subpaths, `E1`–`E50`, `F1`–`F11` |
| Real browser | Playwright (Chromium, Firefox, WebKit) | Focus, Tab trap, IME (`E2`), scrollbar (`E7`), iframe (`E8`), strict CSP (`S2`), `/position` parity |
| Protocol | Unit | Multiple module instances share `v1` state; `v1` and `v2` are isolated; malformed state replaced (`S3`) |
| SSR | Node without DOM | Importing every public entry throws no errors and writes nothing to `globalThis` |
| Package | `check-package`, `check-source`, `check-publish`, `knip`, `api:check` | Empty `dependencies`; no `./internal` or `src/internal-api/` (`D37`); `"default"` export conditions; `publint` & `attw`; zero unused exports (`knip@6`); zero API Extractor warnings |
| Tree-shake | esbuild bundle tests | Importing leaf exports pulls in no unrelated kernel code; dev warnings stripped in production (`Q6`) |

Integration scenarios:
1. Three nested layers (editor → editing cell → dropdown): 3 Esc presses close in exact order, restoring focus at each step.
2. Clicking the middle layer closes only the topmost layer; clicking blank space closes all three.
3. Nested modal dialogs: scroll lock holds until the outermost dialog closes; Tab does not escape to the outer dialog.

## 10. Quality requirements

### 10.1. Security

| Code | Requirement | Verification |
| --- | --- | --- |
| S1 | No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `srcdoc`, `createContextualFragment`, or `DOMParser`. Announcer writes only via `textContent`. | `scripts/check-source.mjs` (`oxc-parser`) + unit tests |
| S2 | No `eval`, `new Function`, `<style>` injection, `setAttribute("style")`, or `cssText`. Styles use CSSOM only for strict CSP compatibility. | `scripts/check-source.mjs` + CSP e2e |
| S3 | `globalThis` state validates shape before use; never stores secrets (any same-origin script can read `Symbol.for`). | Unit tests with malformed shapes |
| S4 | Zero runtime dependencies, no `postinstall` script, CI OIDC `--provenance` publish. | `check-package.mjs` + release workflow |

### 10.2. Performance

| Code | Requirement | Verification |
| --- | --- | --- |
| P1 | Zero active listeners and timers when idle. | Unit tests asserting listener/timer counts return to `0` |
| P2 | Shared `ListenerHub` attaches at most one listener per event type per `Document`, marking listeners `passive` when no subscriber needs `preventDefault`. | `tests/listener-hub.test.ts` |
| P3 | Hot paths avoid layout reads inside loops; reads occur before writes. | Code review & profiling |
| P4 | No memory leaks across 10,000 register/release cycles. | Unit test & heap check |
| P5 | `sideEffects: false`; tree-shakeable per subpath and leaf export. | `tests/tree-shake.test.ts` |
| P6 | Track per-entry minified/gzip/brotli sizes in `size-budgets.json` (including granular `/keyboard` probes); report growth without blocking releases. | `scripts/check-size.mjs` |
| P7 | Datagrid benchmark does not regress after migration. | Benchmark in `datagrid` repo |

### 10.3. Quality

| Code | Requirement | Verification |
| --- | --- | --- |
| Q1 | TypeScript `strict`, `exactOptionalPropertyTypes`, `isolatedDeclarations: true`. No `any` in public API; `type` over `interface`. | `tsc` + `oxlint` |
| Q2 | Locked public API with zero warnings; changes appear in `etc/*.api.md`. | `pnpm api:check` + `pnpm check:api-changeset` |
| Q3 | Valid `exports` and `.d.ts` for ESM, TypeScript, and bundlers. | `publint` + `@arethetypeswrong/cli` |
| Q4 | Every rule has a matching test. Line coverage gates (`D24`): **≥ 89%** kernel/non-subpath `dist/**`, **≥ 75%** `{pointer,keyboard,position}`. | `pnpm test:coverage` |
| Q5 | Works across Chromium, Firefox, and WebKit. | Playwright matrix |
| Q6 | Dev warnings are stripped from production builds. | `tests/dev-warnings.test.ts` |
| Q7 | Zero unused exports or config hints. | `knip@6` (`pnpm check:unused`) |
| Q8 | Every export has TSDoc; API reference generated cleanly with zero warnings. | `pnpm api:docs:check` |
| Q9 | Changes consolidated into `CHANGELOG.md` with SemVer discipline. | Release workflow |

### 10.4. Known limits & trust boundaries

- **Same-origin trust model:** Any script executing in the same origin can read or mutate `Symbol.for` state; validators defend against shape mismatches, not hostile code.
- **Cross-major coexistence:** `v1` and `v2` protocols do not see each other; install a single major version per page.
- **Multi-document boundaries:** `listeners` and `modal-background` are keyed per `Document` via `WeakMap`, while `scroll-lock`, `announcer`, and `interaction-lock` operate on the hosting `document`.
- **Browser/SR limits:** `aria-modal` suppresses external live regions in some screen readers; `virtual` modality detection relies on same-task event sequencing (`D17`).
- **Lazy pruning:** Unmounted layers, gestures, or regions that omit `release()` are pruned on the next relevant interaction event (`E10`, `E19`, `E21`).

## 11. Release criteria

### 11.1. `1.0.0-rc.1` (pre-release candidate)

- [x] `./internal` and `src/internal-api/` removed (`D37`); `@zealakit/quill-*` migrated to `/drag`.
- [x] All 8 public subpaths exported with `"default"` conditions and zero API Extractor / `api-documenter` warnings.
- [x] `isolatedDeclarations: true` enabled; `src/internal/index.ts` dissolved; `knip@6` clean.
- [x] `scripts/check-source.mjs` migrated to `oxc-parser`; `size-budgets.json` reset with granular `/keyboard` probes.
- [x] `pnpm check`, `pnpm check:publish`, and `pnpm test:coverage` green (403/403 tests).
- [ ] Playwright `pnpm test:e2e` verified in browser-enabled environment.
- [ ] Published under `--tag rc` (never overwriting `latest`) and smoke-tested in `@zealakit/overlay` and `@zealakit/quill-*`.

### 11.2. `1.0.0` (SemVer freeze)

- [ ] `1.0.0-rc.1` smoke tests passed with zero blockers.
- [ ] 4-way version lockstep bumped to `1.0.0` with zero functional code diff.
- [ ] Full verification gates re-run (`pnpm check`, `pnpm check:publish`, `pnpm test:coverage`, `pnpm test:e2e`).
- [ ] Published from CI with OIDC `--provenance` and verified `dist-tags.latest === "1.0.0"`.

## 12. Design decisions & alternatives considered

### 12.1. Key decisions

| Topic | Decision | Status |
| --- | --- | --- |
| `/position` and zero-dependency | Ship `/position` in `1.0` so `overlay` can drop `@floating-ui/dom`. | Decided |
| Id prefix | `zealakit-` to minimize collisions with other libraries. | Decided |
| `E1`: topmost layer disables Esc | Swallow Escape so a child with unsaved work cannot accidentally dismiss its parent. | Decided |
| Bundle size policy | Track per-entry sizes in `size-budgets.json`; report drift without blocking releases (`P6`). | Decided |
| Function naming | `create*` for stateful resources requiring release; verbs for actions/queries. | Decided |
| Background inertness (`D31`) | `createLayer({ modal: true })` does not auto-inert; `createModalBackground` is exported from root as a ref-counted utility. | Decided |
| Subpath surface (`D37`) | Drop `./internal` before `1.0.0`; ship 8 SemVer-frozen public entries (`root` hosts regions/modal-background, `/drag` hosts gestures/interaction-lock). | Decided |

### 12.2. Alternatives considered

| Rejected Alternative | Why Rejected |
| --- | --- |
| DOM custom events / `data-*` registry instead of `Symbol.for` on `globalThis` | Loses typed synchronous stack ordering, complicates cross-framework/MFE coordination, and weakens `S3` validation. |
| Depending on `@floating-ui/dom` at runtime instead of shipping `/position` | Violates the ecosystem-wide zero-runtime-dependency contract (`S4`). |
| Unified single stack merging layers and focus scopes | Couples non-modal layers (menus, editing cells) to focus trapping; separate linked stacks keep both concerns orthogonal. |
| Mandatory monorepo or bundling the kernel into each package | Bundling defeats single-copy coordination; `Symbol.for` + `peerDependencies` preserves independent multi-repo publishing. |
| Retaining `@zealakit/ui-engine/internal` with exact/tilde peer pins (`D36`) | Causes peer-resolution deadlocks across sibling packages (`D37`). |

## 13. Gesture & interaction-lock coordinator (`/drag`, `D26`, `D32`, `D37`)

Publicly exported from `@zealakit/ui-engine/drag` (promoted from the removed `./internal` subpath per `D32`/`D37`). Exact types live in `etc/ui-engine-drag.api.md` and `protocol-v1.en-US.md`.

- **`§13.1` One owner per page:** `gestures` state lives on `globalThis` under `v1`.
- **`§13.2` First-claim-wins:** `claimGesture(options)` returns a claim if idle, otherwise `null` (no preemption).
- **`§13.3` Threshold timing:** Claim from a bubble listener when crossing movement threshold so innermost handles win.
- **`§13.4` Idempotent release:** `claim.release()` on a stale claim is a no-op.
- **`§13.5` Cancel isolation:** `cancelActiveGesture(reason)` invokes the owner's `cancel` once and clears the owner; thrown errors are reported via `src/internal/report.ts` (`reportLayerError`, which forwards via `queueMicrotask` / `reportError` or dev warning without crashing the caller).
- **`§13.6` Disconnect pruning:** A claim whose previously connected `element` disconnects is pruned on the next `claimGesture`, `getActiveGesture`, or `cancelActiveGesture` (`E19`); never-mounted claims are kept.
- **`§13.7` Page-wide interaction lock (`"interaction-lock"` state):** `acquireInteractionLock(options?)` ref-counts `documentElement` `cursor` and `body` `user-select`/`-webkit-user-select` via CSSOM `!important` (`S2`), links optional `gestureId` for automatic release on cancel/prune, adds no listeners or timers (`P1`), is SSR-safe, and silently replaces malformed `globalThis` state per `getGlobalState` validator rules (`S3`).

## 14. F6 focus regions (root entry, `D26`, `D30`, `D37`)

`createRegion({ element, parent?, label? })` and `getOwningRegion(target)` are publicly exported from the root `@zealakit/ui-engine` entry (promoted from the removed `./internal` subpath per `D30`/`D37`). Exact types live in `etc/ui-engine.api.md` and `protocol-v1.en-US.md`.

- **`§14.1`** `createRegion` returns `{ id, update(), release() }`. `release()` is idempotent and reparents children upward (`D4`). `update()` prunes a previously connected element that is now gone with one dev warning (`E21`).
- **`§14.2`** `getOwningRegion(target)` returns the innermost registered region containing `target` across the composed tree (`E22`).
- **`§14.3`** `F6` / `Shift+F6` cycles in document order, keeping parented regions adjacent to their parent regardless of portaling.
- **`§14.4`** Focus lands on the last focused element if still focusable, else the first tabbable element, else the region element (`tabindex="-1"`).
- **`§14.5`** When a modal layer is open, F6 cycles only within regions inside the topmost modal element.
- **`§14.6`** Ignored when `defaultPrevented`, during `isImeComposing(event)`, or when no regions exist. Calls `preventDefault()` when handled (alongside Tab focus trapping in `§5` and `createSeparatorKeys` in `E47`, which also prevent default only when handled; Escape/outside-press dismissal never calls `preventDefault()` per `D2`).
- **`§14.7`** Subscribes to the shared `ListenerHub` (`keydown` + `focusin`), attaching on first region and detaching on last (`P1`, `P2`).
- **`§14.8`** Regions in different documents (iframes) cycle independently (`E20`).

## 15. `/floating`: panel anchored to an element

Public subpath `@zealakit/ui-engine/floating`. `createFloating` places a panel beside an anchor, portals it while open, coordinates one non-modal layer, and waits for exit animations before restoring the panel. Authoritative signatures live in `etc/ui-engine-floating.api.md`.

| Code | Rule |
| --- | --- |
| F1 | Nothing listens while closed. `destroy()` leaves no listener, layer, or observer. |
| F2 | `open()` moves the panel to the portal target (`"auto"`: innermost open modal layer containing anchor, else `document.body`; `null`: in place; element: as given), starts `autoUpdate`, and registers one non-modal layer. Repeated `open()` is a no-op. |
| F3 | Escape closes only this panel with `"escape-key"`. `escapeKey: "ignore"` passes Escape to the layer below. |
| F4 | An outside press closes this panel with `"outside-press"`. Presses inside anchor, panel, or `inside` do not. |
| F5 | `close()` waits for the exit animation, then restores the panel and resolves. Repeated `close()` returns the same pending promise, including when called from `onOpenChange(false)`. |
| F6 | `open()` during an exit cancels the pending restore; the panel stays in the portal. |
| F7 | `parent` links a child floating panel to a parent `FloatingHandle` or `LayerHandle`. Closing/releasing the parent closes open children with `"parent-dismissed"`; presses inside a child count as inside the parent (`E12`). |
| F8 | `restoreFocus` returns focus after close by Escape, outside press, or when focus was inside the panel. |
| F9 | `destroy()` while open releases everything, restores the panel, and does not call `onOpenChange`. |
| F10 | `onOpenChange` is called once per open-state change; a closed panel reports its reason once. |
| F11 | `resolvePortalTarget(anchor)` returns the target used by `"auto"` (or `null` without a document) so frameworks can portal natively with `portal: null`. |
