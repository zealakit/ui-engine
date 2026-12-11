# BRD — Refactor Zealakit Headless Ecosystem & @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. Document info & summary

| Item | Content |
| --- | --- |
| Project | Refactor Zealakit Headless ecosystem around `@zealakit/ui-engine` |
| Version | 2.0 (replaces BRD 1.1 dated 2026-11-23) |
| Scope | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (not yet initialized) |
| Basis | Direct survey of repos in `starup-projects` on 2026-11-23 |

Core decision: build `@zealakit/ui-engine` as layer 0, extracted from code in `overlay-core` rather than written from scratch. The copied code has not been verified yet, so during implementation it must be fixed to match the technical specification (separate document), not the other way around. Every `*-core` imports the engine; no core imports another core. The engine is published first, and the repos are upgraded afterward in version-controlled batches.

Key differences compared to BRD 1.1:

- Separate two problems: horizontal dependencies (solvable immediately, no engine needed) and page-wide state coordination (strictly requires the engine).
- Split the engine into two layers: a very small, stable stateful kernel; stateless utilities via subpaths.
- Singleton is guaranteed by peerDependencies plus a versioned `globalThis` registry, not relying solely on peerDependencies.
- The kernel must exist before writing quill and the datagrid ↔ quill bridge layer, instead of waiting for every package to be finalized before extracting.

## 2. Context & current state

Each headless package is a separate pnpm workspace repo, consisting of `core` and `react`, `vue`, `svelte`, `vanilla` adapters. The survey on 2026-11-23 yielded the following results.

| Package | Version | Core (TS lines) | Horizontal dependency | Notes |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4,900 | No | Already has positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation. `overlay-core` has `@floating-ui/dom` in dependencies. |
| omniselect | 1.0.0-beta.1 | \~2,500 | **Yes**: all adapters declare `overlay-*` in `dependencies` | `omniselect-react` re-exports overlay's `Placement` type in its public API. |
| chrono | 1.0.0-beta.1 | \~21,000 | Yes, but done properly | Popover is separated into `chrono-picker-*`, declaring overlay in `peerDependencies`. This is the reference pattern to replicate. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16,000 | No | `datagrid-react` builds its own context menu, not registered in a shared layer stack. Built with rslib, unlike the remaining repos. |
| notice | 1.0.0-beta.1 | \~3,600 | No | Has its own announcer, presence, animation, global-state. |
| disclosure | 1.1.0 | \~1,000 (vanilla) | No | No core package; logic lives in the vanilla adapter. |
| pattern-input | 1.0.0-beta.1 | \~5,600 | No | Specialized input logic, little duplication with other packages. |
| quill | — | — | — | No repo yet in `starup-projects`. |

Confirmed duplicated code:

- `global-state.ts` is identical across overlay, omniselect, notice, and chrono, differing only in the namespace of the key `Symbol.for("@zealakit/<pkg>-core/v1/...")`.
- Announcer: 2 copies (notice, chrono).
- Animation / presence: 4 copies (overlay, notice, disclosure, omniselect).
- Id counter: one copy per package.

`ui-engine` progress: the `starup-projects/ui-engine` repo has been created, containing a copied kernel from `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). Still has 3 leftover type files (`animation`, `positioner`, `positioning`), no tests yet, clean build not yet verified, `package.json` still has `private: true`.

## 3. Problems to solve

There are four distinct problems. Only P2 strictly requires the engine.

| Code | Problem | Consequence | Needs engine? |
| --- | --- | --- | --- |
| P1 | Horizontal dependency: omniselect pulls overlay via `dependencies`, exposing overlay's type in its API | Users installing omniselect get overlay pulled in; changing overlay can break omniselect | No. Use the `chrono-picker` pattern |
| P2 | Fragmented page-wide state: each package has its own layer stack, id, announcer due to different namespaces | Nesting quill → datagrid → omniselect causes Esc and outside click to close the wrong layer, focus leaks | **Yes** |
| P3 | Duplicated code (global-state, announcer, animation, id) | Fix a bug in one place, forget three others; behavior diverges across packages | Recommended |
| P4 | Zero-Dependency commitment violated: `overlay-core` uses `@floating-ui/dom` | Contradicts product messaging | Yes, if the engine provides positioning itself |

In addition, each package is a separate repo, so when the engine changes, it must be published and then version-bumped across 6–7 repos. This is an operational hurdle, not a technical flaw (see section 10).

## 4. Goals

Business goals:

1. **Install on demand:** users only install `ui-engine` and the exact packages they need. No package pulls in another component package.
2. **Composable:** nest multiple components (omniselect inside a datagrid cell, datagrid inside a quill document) without shortcut, right-click, or focus conflicts. This is Zealakit's competitive differentiator.
3. **Consistent experience:** every package responds identically to keyboard, mouse, touch, and screen readers.
4. **Keep the Zero-Dependency commitment** in the user's runtime.

Technical goals:

1. A single coordination runtime per page, even when duplicate engine versions are installed or multiple frameworks are mixed on the same page.
2. Small kernel API with rare changes; any kernel breaking change is a rare event.
3. Only one implementation remaining for each shared behavior.
4. Migrate repos one by one without breaking existing users without a major version and migration guide.

## 5. Target architecture & dependency rules

Dependencies only flow from upper layers to lower layers. Cores import the engine; the engine contains nothing from and knows nothing about any core.

&#91;embedded content: target architecture · 4 layers, dependencies only flow downward\]

Mandatory rules, enforced by lint or CI:

1. `ui-engine` does not import any `@zealakit/*` package.
2. A `*-core` may only import `ui-engine`, never another `*-core`.
3. An adapter may only depend on its own core, plus the engine as a peer.
4. Cross-dependencies between two components may only live in a composite package, and only as `peerDependencies`.
5. Never re-export another package's types in a public API. Shared types (e.g., `Placement`) live in the engine.

## 6. ui-engine scope

The engine has two layers with different stability commitments. The kernel is the protocol between packages, so it is almost never changed. Utilities are allowed to evolve faster.

| Module | Layer | Entry | Extraction source | Primary consumers |
| --- | --- | --- | --- | --- |
| global-state (versioned registry) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | All |
| Layer stack & dismissal (Esc, outside click, layer order) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (containment, restore, keyboard/mouse distinction) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, dialogs |
| Id | Kernel | `@zealakit/ui-engine` | every package | All |
| Announcer (live region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (custom, replacing `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, quill toolbar |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Lightweight store (subscribe/notify) | Utility | `/store` | omniselect, chrono | `*-core` packages |

1.0 scope: kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) plus /pointer, /keyboard, /position. /presence and /store are post-1.0, as needed; therefore migrating notice, disclosure, and omniselect animations to /presence only happens once /presence ships.

Out of scope:

- CSS, colors, typography: belong to a future styling layer, not yet built and without an official name.
- Package-specific business logic: datagrid's grid navigation, chrono's drag engine, pattern-input's lexer. Only extracted when 2 or more packages share the same semantics.
- Framework-bound code (hooks, composables, runes): belongs to adapters.
- Overlay controllers (tooltip, context menu, popover): remain in `overlay-core`.

Singleton protocol: all page-wide state lives under `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. Two engine copies sharing `v<N>` share state. When the state shape changes, increment `N`; it may only be incremented together with an engine major version.

## 7. Changes per package

| Package | Changes | Version level | Breaking for users? |
| --- | --- | --- | --- |
| ui-engine (new) | Finalize kernel, write tests, remove `private`, publish `1.0.0-beta.1` then `1.0.0` | 1.0.0-beta.1 → 1.0.0 | No (new package) |
| overlay | `overlay-core` imports kernel from engine, keeps all old exports via re-export; declares engine as peer; later replaces `@floating-ui/dom` with `/position` | 1.x minor, then 2.0 when dropping old exports | Only on 2.0 |
| omniselect | Extract popover to `omniselect-popover-*` (`chrono-picker` pattern), move overlay to peer; drop `Placement` re-export; core uses engine for id, announcer, presence, typeahead | 1.0.0 (currently beta) or 2.0 | **Yes**, needs migration guide |
| chrono | `chrono-core` uses engine for id, announcer, global-state; picker keeps current pattern | minor | No |
| datagrid | Context menu and cell editor register into engine's layer stack and focus scope; standardize toolchain to the same build setup as other repos (currently using rslib) | pre-1.0 | No (not yet stable) |
| notice | Use engine's announcer, presence, id, global-state; region focus and hotkeys use focus scope | minor | No |
| disclosure | Animations use `/presence`; consider extracting `disclosure-core` for structural consistency | minor | No |
| pattern-input | Only uses engine's id and announcer | minor | No |
| quill (new) | Built from scratch on engine; floating toolbar uses `/position`, menus use layer stack | — | — |
| datagrid ↔ quill editor bridge | Composite package, peers: `datagrid-*` + `quill-*` + engine; isolates events and syncs undo/redo | — | — |

## 8. Key usage scenarios

**Scenario 1: install on demand.** The user installs `@zealakit/ui-engine`, `@zealakit/datagrid-react`, and `@zealakit/omniselect-react`. No overlay package appears in `node_modules`. To get a floating dropdown for omniselect, they additionally install `omniselect-popover-react` and `overlay-react`.

**Scenario 2: 3-level nesting quill → datagrid → omniselect.** The user inserts a table into a document via the bridge, right-clicks to open the column menu, then opens omniselect inside a cell. All register into the same layer stack and focus scope.

1. 1st Esc: closes omniselect list, focus returns to the cell being edited.
2. 2nd Esc: exits cell editing mode, focus returns to the grid cell.
3. 3rd Esc: returns the cursor to the quill text immediately after the table.
4. Click outside omniselect but still inside the table: closes only the topmost layer, does not exit cell editing mode.
5. Right-click inside the table opens datagrid's menu, not quill's menu.

**Scenario 3: system notifications.** When a new toast appears, `/presence` coordinates enter/exit transitions, and the announcer speaks content through the shared live region. The user's current typing position is not lost.

**Scenario 4: mixed frameworks or duplicate installs.** A page has overlay-react and omniselect-vue (e.g., in micro-frontends), or npm installs two engine versions due to mismatched ranges. Both still share one layer stack via the `globalThis` registry, provided they share the same `v<N>` protocol.

## 9. Non-functional requirements

| Code | Requirement | Verification |
| --- | --- | --- |
| NFR-1 | Zero-dependency: `ui-engine` has no `dependencies` | CI checks `package.json` of the engine and every `*-core` |
| NFR-2 | Tree-shake: `sideEffects: false`, each utility group is a subpath export | Test bundle importing only `/position`, confirm it does not pull focus or announcer |
| NFR-3 | Measure and track kernel and per-subpath bundle size to catch unexpected growth; do not block releases on size, prioritize fewer bugs | `size-budgets.json` following the chrono repo pattern, run in CI |
| NFR-4 | Framework-agnostic: no React, Vue, Svelte imports; runs in Tauri/Electron webviews | Lint blocks imports; vanilla example runs in webview |
| NFR-5 | SSR-safe: does not touch `window`/`document` at import time | Test importing in Node without DOM |
| NFR-6 | Performance: global listeners (`keydown`, `pointerdown`) attached once per page, not per layer | Existing datagrid benchmark does not regress after migrating to engine |
| NFR-7 | Independent testing: every kernel rule has a unit test with happy-dom; nested scenarios have e2e in real browsers | Tests migrated from `overlay-core/tests`; e2e with Playwright (datagrid already configured) |
| NFR-8 | Accessibility: follows WAI-ARIA APG patterns for dialog, menu, listbox, grid | Manual check with VoiceOver and NVDA for scenarios 2 and 3 |

## 10. Versioning, compatibility & migration

Principle: publish the engine first, update other repos afterward. Repos not yet upgraded continue running their already-published versions, so existing users are unaffected until they intentionally upgrade.

1. **Declaring the engine:** each adapter and composite package declares `@zealakit/ui-engine` in `peerDependencies` (range `^1`) and `devDependencies`. The engine must not be bundled into adapters.
2. **Non-breaking migration (minor):** a package switches to the engine while keeping all old public exports via re-exports. Old exports are marked `@deprecated` and removed only in the next major.
3. **Breaking (major):** removing horizontal dependencies (omniselect → overlay), dropping exposed types, or removing old exports. Each major has a migration guide in README and CHANGELOG.
4. **New peer is also breaking:** users must install the engine themselves. If adding a peer in a minor, there must be a clear runtime warning when the engine is missing, with installation instructions.
5. **Engine 1.0.0-beta:** phase where API is not yet locked. Only overlay trials it first. Once the kernel has been proven across overlay, omniselect, and datagrid, lock `1.0.0`.
6. **Protocol `v<N>`:** separate from package semver. Only incremented when the shared state shape changes, and always paired with an engine major.
7. **Publishing:** use changesets to record changes and synchronize versions, since each package is a separate repo.

During development, consumer repos can point to a local engine via `link:` or `pnpm link`. Must revert to the published version before release.

## 11. Implementation roadmap

Change from BRD 1.1: the kernel is built first, quill and the bridge last. The roadmap has no fixed dates; each phase only starts after passing the preceding gate.

&#91;embedded content: roadmap · 5 phases, 3 gates\]

Pause development on other libraries until ui-engine releases to avoid context switching. After release, re-add the full headless UI suite. Removing the horizontal dependency (omniselect → overlay) is in Phase 2, because doing it earlier would break apps.

## 12. Risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Engine bloats into a "god package" | Every breaking change forces a major across the whole ecosystem | Split kernel and utilities; only extract to engine when 2+ packages share semantics; review kernel API before 1.0 |
| Duplicate engine versions in `node_modules` | Two layer stacks, Esc closes the wrong layer | Peer `^1` plus versioned `globalThis` registry (scenario 4) |
| Breaking existing users when splitting omniselect | Missing module errors, lost `Placement` type | Major release or leverage beta status; migration guide; keep deprecated re-exports for one version |
| Rewriting positioning to replace `@floating-ui/dom` causes positioning bugs | Misaligned popovers, wrong edge flipping | Do after kernel; run comparison tests against floating-ui on the same test suite before replacing |
| Separate repos slow down concurrent development of engine and consumers | Constant publishing and version bumps, easy version drift | Keep separate repos in org (decided, no monorepo); use `pnpm link` during parallel development |
| Divergent semantics across duplicates (e.g., 4 animation copies) | Merging silently changes a package's behavior | Write behavioral tests for each copy before merging; merge one package at a time |
| quill and bridge written before kernel stabilizes | Another custom layer/focus implementation needing later merge | Gate: quill only starts after milestone G1 (section 11) |
| Single-person capacity, many repos | Extended timeline, risk of stalling midway | Each phase delivers standalone value if paused; prioritize overlay, omniselect, datagrid |

## 13. Acceptance criteria

- [ ] No `*-core` or adapter has another component package in `dependencies`. Cross-dependencies live only in composite packages, as peers.
- [ ] Installing datagrid-react + omniselect-react in a clean project: `node_modules` has exactly one `@zealakit/ui-engine` and no overlay package.
- [ ] `ui-engine` and every `*-core` have empty `dependencies` (including removing `@floating-ui/dom`).
- [ ] No more `global-state.ts` or separate announcer files in packages; all page-wide state keys live under the `@zealakit/ui-engine/v<N>` namespace.
- [ ] E2e scenario 2 passes on Chromium, Firefox, WebKit: 3 Esc presses close in exact order, outside click closes only the topmost layer, right-click opens the right menu.
- [ ] E2e scenario 4 passes: overlay-react and omniselect-vue on the same page share a layer stack.
- [ ] Bundle size of each entry is measured and recorded (non-blocking for release); datagrid benchmark does not regress.
- [ ] Every major has a migration guide; minor users do not need to modify code.

## 14. Design decisions

| Question | Options | Proposal |
| --- | --- | --- |
| Repo organization | One repo per package in the zealakit org (decided). Monorepo rejected | Keep separate repos; minimal engine, shared via npm. Decided |
| Positioning | Keep `@floating-ui/dom` / Custom in `/position` | Custom in `/position` to maintain Zero-Dependency; part of 1.0, overlay must drop `@floating-ui/dom` before engine reaches 1.0. Decided |
| Split omniselect | New major / Leverage `1.0.0-beta` | Do in Phase 2, after engine release; if omniselect is still beta, roll into 1.0.0 |
| Kernel and subpath size budget | Measure and track; do not block release on size | Measure after clean build, record in README; quality and fewer bugs take priority over size. Decided |
| Does disclosure have its own core package | Keep logic in vanilla / Extract `disclosure-core` | Extract, so every package shares the same structure |
| Naming | `ui-engine` (BRD) / `client engine` (old diagram) | Standardize on `@zealakit/ui-engine` |
| Build toolchain | tsc (most repos) / rslib (datagrid) | Standardize on one approach, decide when upgrading each repo |
| Background inert for modals | In overlay / In engine | Keep in overlay (internal ref-counting), applied only to modal layers; move to engine when a second package needs modals. Decided |
| Parallel overlays (non-modal) | Modal-like by default / Allow disabling individual behaviors | Safe behavior by default; devs disable individual options per layer (modal, outsidePress, escapeKey). Details in technical spec section 4. Decided |
| API conventions | `type` vs `interface`; function names; id prefix | Use `type`, not `interface`; functions creating resources requiring cleanup named `create*`; ids prefixed with `zealakit-`. Details in technical spec. Decided |
