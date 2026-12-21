---
name: ui-engine
description: >-
  Use for any Zealakit UI Engine code, test, or documentation work: deciding
  where logic belongs, implementing the shared kernel, keeping page-global
  state and listeners safe, and validating behavior against the spec.
---

# Zealakit UI Engine

Read `.agents/AGENTS.md` first. Keep this file compact.

## Map

- **Kernel** (stateful protocol): page-global state, layer stack, focus scopes, scroll lock,
  dismissal, and the shared listener hub. These modules coordinate across copies on one page.
- **Utilities** (public subpaths): tree-shakeable subpaths (`/pointer`, `/keyboard`, `/position`,
  `/floating`, `/presence`, `/drag`, `/clipboard`). All 8 public entries follow SemVer (`D37`).

```text
src/
├── index.ts          # public root barrel (layer, focus, scroll-lock, id, announcer, regions, modal-background)
├── types/            # shared contracts (leaf)
├── internal/         # never exported (no src/internal/index.ts barrel)
│   ├── global-state.ts
│   ├── listener-hub.ts
│   ├── element-source.ts
│   ├── layers.ts     # layer registry state (protocol v1), regions, cascade
│   ├── layer/        # createLayer, handles, Esc and outside-press dismissal
│   ├── focus-scopes.ts # focus scope state, modality tracking (protocol v1)
│   ├── focus/        # focus helpers, modality, createFocusScope, trap
│   ├── scroll-lock.ts # scroll lock state (protocol v1)
│   ├── announcer.ts  # live-region state (protocol v1)
│   ├── focusable.ts  # shared focusability/focusElement helpers
│   ├── pointer.ts    # isPrimaryPointer, pathContainsElement, getComposedPath
│   ├── ids.ts        # nextId
│   ├── dev.ts        # devWarn (guarded at call sites for DCE)
│   ├── gestures.ts   # page-wide gesture claim (protocol v1, exported via /drag)
│   ├── interaction-lock.ts # page-wide cursor/selection lock (protocol v1, exported via /drag)
│   ├── regions.ts    # focus regions + F6 cycle (protocol v1, exported via root)
│   ├── modal-background.ts # ref-counted inertness (protocol v1, exported via root)
│   ├── position/     # sync computePosition + autoUpdate internals
│   ├── presence/     # createPresence + waitForExit internals
│   ├── report.ts     # reportLayerError for throwing app code
│   ├── ime.ts        # isImeComposing (E2/E31, one place)
│   └── env.d.ts      # ambient process for the inlined dev gates
├── scroll-lock/      # createScrollLock
├── announcer/        # announce, clearAnnouncements
├── id/               # createId
├── pointer/          # public subpath /pointer
├── keyboard/         # public subpath /keyboard
├── position/         # public subpath /position
├── floating/         # public subpath /floating
├── presence/         # public subpath /presence
├── drag/             # public subpath /drag
└── clipboard/        # public subpath /clipboard
```

## Where does this belong?

The engine only gets logic that **two or more packages** use with **the same semantics**
(spec principle 2). The default answer is "not in the engine".

- One component's behavior → that package.
- Framework lifecycle, refs, rendering → the adapter package.
- Shared page state, dismissal ordering, focus/modality, scroll locking, id sequences, and the
  same accessibility contract in several packages → here.
- Styling, positioning engine internals, portals, animation → not here.

## Protocol rules (spec §3)

- The exact v1 field list lives in `docs/specs/protocol-v1/protocol-v1.en-US.md` (and its translations); `tests/protocol.test.ts` (`[§3.2]`)
  compares every state shape against it. Update both in the same commit as any shape change.

1. State names are a closed union (`StateName`). Adding names is additive.
2. The state shape is additive-only. Changing an existing shape bumps `PROTOCOL`, which only
   happens with an engine major.
3. Each state is created lazily by `getGlobalState` and lives on `globalThis` under
   `Symbol.for("@zealakit/ui-engine/v1/<name>")`.
4. Reading foreign state checks its shape first: missing or wrong metadata is replaced, not
   trusted. Shared collections are `Map` / `WeakMap` / `Object.create(null)`.
5. Every page event listener is shared: one `keydown` (bubble), one `pointerdown` (capture) and one
   `focusin`/`focusout` (capture, D8) per document, attached on the first subscriber and detached
   after the last. Mark a subscription
   non-passive only when it may call `preventDefault`. The `listeners` state is a
   `WeakMap<Document, …>`: one hub per document, so a normal page has one, iframes get their own,
   and detached documents are not retained (a plain `Map` would leak them).
6. The engine version is recorded on state; in development two versions sharing one protocol warn
   once. In a browser import with no bundler and no `process`, the dev-only version-mismatch
   warning (E14) is not emitted; this is intentional. Production bundles drop the warning: keep
   the exact `process.env.NODE_ENV` member expression so bundlers can replace and fold it, and
   keep the bundle test passing.

## Dismissal order (§4, §8)

- Escape goes to the stack top only, regardless of where focus sits. `escapeKey: false` swallows
  it (E1); `"ignore"` passes it to the next lower layer (E15). A component may `preventDefault`
  first (E3); IME composition is ignored (E2).
- Outside press walks top → bottom, dismissing each layer until one contains the press or one is
  `modal`. `outsidePress: false` is skipped, not a stopping point (E16); a modal with `false`
  still stops (D3); a predicate returning `false` stops (D16).
- The engine only calls `onDismiss`; it never releases the layer, never calls `preventDefault`,
  and the listeners are passive (D2, §4.5).
- Layers with a disconnected element are pruned at the start of each event (E10, D5).
- Inside region = `element` + `inside` + descendant regions, matched through `composedPath()`
  (`isInsideLayer`, `isPrimaryPress` in `internal/`).

## Focus and modality (§5)

- Modality starts as `"keyboard"` (D7). `keydown` → keyboard (not modifier-only or shortcuts),
  `pointerdown` → pointer, focus with no input in the same task → virtual (D17); tracking
  listeners and its reset timer exist only while a scope or subscriber retains them (P1).
- Focus helpers: `isFocusable` accepts `tabindex="-1"`; `getFocusableElements` is the Tab
  sequence (DOM order, no positive-`tabindex` reordering); `focusElement` reports whether focus
  actually moved. Visibility uses `checkVisibility()`.
- Tab-trap visibility checks only the ends (D9); the trap is the only non-passive engine listener.
- Return focus on `deactivate()`: skip if the user moved outside the scope (§5 rule 3); otherwise try
  the saved/explicit target, then the scope below's container, then the linked layer's parent
  layer element, then blur to `body` (E9). Out-of-order deactivation is allowed.
- Announcements use one pair of lazily created live regions for the page, written only with
  `textContent`; the region is cleared and rewritten on the next frame, and auto-clears after 7s by
  default (D10). `announce` never moves focus and is not for interactive content (§6).
- Scroll lock is reference-counted across copies: the first lock saves
  `documentElement`'s inline `overflow`/`padding-right` (value + priority) and the last unlock
  restores them; scrollbar width is `innerWidth - clientWidth`, added to the computed
  `padding-right` unless `scrollbar-gutter` is `stable` (§6).
- Only the top scope traps. The trap's `keydown` subscription is the single non-passive engine
  listener; focus-outside (`dismiss.focusOutside`) runs after the trap guard and never from a
  trapping scope. E8 iframes are detected one task after a `focusout` with no `relatedTarget`.

## Spec-first workflow

1. Find the spec section and the rule code that applies.
2. Write the test first, with the code in the title (`[E1]`, `[S3]`, `[P1]`, `[§3.4]`).
3. Implement until the test passes.
4. If code and spec disagree, change the code. Do not change the test to match a shortcut.
5. Run `pnpm check`.

Behaviour rows in spec §8 are either **decided** (a test is mandatory) or **proposed** (ask
before implementing).

## Naming rules (spec §12)

- `create*` for functions that return a disposable resource (`createId` today; `createLayer`,
  `createFocusScope`, `createScrollLock` later).
- Verbs for actions (`addKeydownListener`, `resolveElement`, `isConnected`).
- `type`, never `interface`.
- Public ids use the `zealakit-` prefix; the counter is page-global.
- Files and folders are `kebab-case`.

## Browser-only rules

Real browsers are the only place these are proven (`pnpm test:e2e`, Chromium/Firefox/WebKit):

- Tab wrapping in a focus trap and focus return (§5.2/§5.4), modality after real key/mouse input.
- IME: Escape during composition does not dismiss (E2; Chromium uses CDP, other browsers a
  synthetic `isComposing` event and say so in the title).
- Scrollbar presses do not dismiss (E7; skipped where the platform has overlay scrollbars).
- Cross-origin iframe focus-outside (E8).
- Zero CSP/Trusted Types violations with a strict header (S2).

## Verification

```bash
pnpm check
```

- `tests/setup.ts` registers happy-dom through `node --import`. The SSR test must run in a child
  process so it sees no DOM.
- Tests import the built `dist/`, because Node cannot resolve `.js` specifiers to `.ts` files.
  Always run `pnpm build` (or `pnpm check`) before debugging a test.
- `scripts/check-source.mjs` guards banned DOM/CSS sinks (`innerHTML` family, `document.write`,
  `srcdoc`, `createContextualFragment`, `DOMParser`, `cssText`), import-time `window`/`document`
  access, bare
  imports, and subpath crossing. `scripts/check-package.mjs` guards the published surface
  (`files`, `publishConfig`, `sideEffects`, zero dependencies, `exports`).
- `pnpm readme:check` verifies the root `README.md` symlink (`README.md`), all 9 localized
  overviews (`docs/overview/overview.<locale>.md`), all 9 guides (`docs/guide/guide.<locale>.md`), and
  all 36 spec translations (`docs/specs/<spec>/<spec>.<locale>.md`): links, the canonical Note,
  the switcher, heading/code-block/table-shape parity, fixed table values (numbers, defaults,
  inline code), and status-line inline code against English.
- `pnpm check:publish` packs the artefact and runs `publint` + `attw` (`esm-only`) on it.
  `pnpm size` prints per-entry bytes; size never blocks a release.
- `tests/tree-shake.test.ts` proves a one-export import keeps the other modules out.

## API lock and quality gates

- `pnpm api:check` runs API Extractor for the root and each subpath; reports live in `etc/` and are
  committed. An intended API change needs `pnpm api:update`, `pnpm api:docs`, and a changeset
  (`check:api-changeset` enforces the changeset on PRs).
- `docs/api/` is generated Markdown (D21) — never hand-edit it.
- `knip` (`check:unused`) fails on unused files, exports, and dependencies. Keep internal barrels
  trimmed rather than suppressing.
- `check:spec` parses the spec and fails when a decided E/§ rule has no test with its code.
- `test:coverage` runs twice: kernel lines at the D24 89% gate, then `/pointer`, `/keyboard` and
  `/position` at 75% (e2e/parity still covers real-browser behavior).

## Subpaths

- A subpath is public only through `package.json` `exports` (`types` then `import`), with its own
  `src/<name>/index.ts`. Never import another subpath: only its own files, `types/`, and
  `internal/`.
- Subpaths are stateless (spec §7): no page-global state, no `getGlobalState`. Per-element
  listeners are fine and must be removed by the returned cleanup.
- `/pointer` is the reference: it shares `isPrimaryPointer` and path containment with the kernel
  through `internal/`. Keep one implementation, never a copy.
- `/position` keeps the math DOM-free: `types.ts` and `compute-coords.ts` take plain rects,
  `dom.ts` only reads (rects, offset parent, scroll, containing block, clipping ancestors,
  direction), `middleware/` is the pure fixed pipeline (offset → flip → shift), and
  `compute-position.ts` glues them. `autoUpdate` keeps per-instance listeners (D20), coalesces
  updates per frame, and cleans up everything. Never add DOM reads to the pure files. The browser
  parity harness (`e2e/position-parity.spec.ts`, `pnpm test:e2e`) compares every case with
  `@floating-ui/dom` on three browsers.
- `/keyboard` ships `createRovingFocus` (one `tabindex="0"`, arrows by orientation with RTL, wrap,
  Home/End, disabled skipping, per-instance listeners) and `createTypeahead` (no listeners; a
  500 ms query buffer, accent-insensitive including Vietnamese `đ`, Space continues but never
  starts a query, disabled items skipped).

## Changesets and releases

- Add a changeset (`pnpm changeset`) for any observable change under `src/`: new export, behavior
  change, or fix. Docs, tests, and tooling do not need one.
- Changesets are notes only. **Never** run `changeset pre enter`, `changeset version`,
  `changeset publish`, `pnpm publish`, `git tag`, or `git push`; the version is fixed at
  `1.0.0-beta.1` (D23). The user alone releases, in the protected `npm-publish` environment.

## Reuse

To adapt this workflow for another single-package Zealakit repo, copy this file to
`.agents/skills/<package>/SKILL.md`, change `name`/`description` and paths, and link it from
`.agents/AGENTS.md`. Keep hard rules in `AGENTS.md`; keep this file compact.
