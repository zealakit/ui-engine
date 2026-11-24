# Decisions register

Answers to the decision gates in `plans/README.md`. A decision recorded here is binding for the
implementation and its tests: change it here first, then change the code. The technical spec in
`specs/ui-engine-spec.md` still wins if a decision contradicts it.

| Code | Decision | Date | Notes |
| --- | --- | --- | --- |
| D1 | Accept spec §8 rows E2–E14 as written | 2026-11-23 | Every row marked "proposed" is treated as decided, so plan 01 implements and tests E10–E13 and plan 02 tests E8–E9. |
| D2 | The engine never calls `preventDefault` or `stopPropagation` for Esc or outside press | 2026-11-23 | It only calls `onDismiss`. Both dismissal listeners stay `passive: true`; a dismissed event keeps `defaultPrevented === false`. |
| D3 | A `modal` layer with `outsidePress: false`: stop, do not skip | 2026-11-23 | A modal always ends the outside-press walk, so layers below never receive the press. |
| D4 | Parent released but a child ignored `parent-dismissed` | 2026-11-23 | The child stays registered, is re-parented to the released layer's parent (`null` when the parent was a root), and `devWarn` reports it once per child. |
| D5 | E10 pruning of a layer whose `element` is disconnected | 2026-11-23 | Treated exactly like `release()`: children get `parent-dismissed` deepest first. The pruned layer gets no `onDismiss` of its own; `devWarn` reports it once. A source that resolves to `null` is "not mounted yet" and is not pruned. |
| D6 | How "inside" is tested | 2026-11-23 | `event.composedPath()` contains a region element (`element` plus `inside` plus descendant regions). This handles shadow DOM and portaled children. |
| D7 | `getModality()` before any input | 2026-11-24 | `"keyboard"`: focus rings show until the user uses a pointer. |
| D8 | Add `focusin` / `focusout` to the page listener hub | 2026-11-24 | Yes. One capture listener each, both passive, added as optional fields to the shared `listeners` entry so an older copy's document record keeps working (§3 rule 2). |
| D9 | Tab-trap visibility checks (P3: no layout loop on keydown) | 2026-11-24 | Query tabbable candidates with DOM/attribute checks only; then check real visibility from each end inward and stop at the first visible element. |
| D16 | `outsidePress` predicate returns `false` | 2026-11-23 | Means "this press is not outside me": the walk stops at that layer and lower layers stay open. Returning `true` dismisses like the default. |
| D17 | Rules for `"virtual"` modality | 2026-11-24 | Focus with no `keydown`/`pointerdown` in the same task is virtual. Focus moved by code inside an input handler keeps the input's modality. Known limit: focus moved after an `await` reads as virtual. |
| D18 | Overlay version when it takes the engine as a peer | 2026-11-24 | The pilot ships as an overlay prerelease on `next` once the user publishes the engine; the final semver is chosen at that overlay release. The pilot branch itself is never published (D23). |
| D22 | Focus already inside the container on `activate()` | 2026-11-24 | Leave it there and skip `initialFocus`. |
| D10 | Announcer defaults (`clearAfterMs`, ARIA attributes) | 2026-11-24 | `aria-live` + `aria-atomic="true"`, no `role` (role="status"/"alert" duplicated the announcement in some screen readers). `clearAfterMs` defaults to **7000 ms after the message is written**, matching Notice's `CLEAR_DELAY`; Chrono had no auto-clear, and a late clear is harmless, so one default serves both. Repeat messages clear the region and write on the next frame (spec §6) rather than Notice's 100 ms batching. |
| D12 | Which packages gate the 1.0 checklist? | 2026-11-24 | **Overlay only** (spec §11 wins over BRD §10.5). Migrating omniselect and datagrid stays in their own repos' plans; the engine is ready for them through peer dependencies. |
| D13 | README languages | 2026-11-24 | **Resolved (changed 2026-11-24):** README in English, Vietnamese (`README_VI.md`) and Chinese Simplified (`README_CN.md`), enforced by `pnpm readme:check`. The English file is the source; a change to it is not done until both translations match. Docs under `docs/api/` and `specs/` stay English. |
| D14 | Browser support statement (Q5) | 2026-11-24 | Baseline "widely available"; documented in the README, verified by plan 10's Playwright matrix. |
| D15 | Who publishes | 2026-11-24 | The user triggers the release workflow; agents never run `npm publish` or `pnpm publish`, and never store tokens. |
| D11 | Does `/position` ship `arrow` (and `size`/`hide`/`inline`/`autoPlacement`)? | 2026-11-24 | No. Only overlay uses arrow middleware; the engine returns `rects` and `shift`, so overlay computes the arrow offset from those. `size`, `hide`, `inline`, and `autoPlacement` are unused by the consumers and stay out. Scope: placement, offset, flip, shift, and measurement. |
| D19 | Is `computePosition` synchronous? | 2026-11-24 | Yes: measure → compute → return, like `@floating-ui/dom`'s sync core. `autoUpdate` (part 3) is the only long-lived part and stays per instance (D20). |
| D20 | Are `autoUpdate` listeners per instance or page-global? | 2026-11-24 | **Per instance**, like floating-ui: `/position` is a stateless utility with no page-global state (spec §7), so each `autoUpdate` owns its listeners and observers and removes them in the returned cleanup (P1/P4). P2's single-listener rule applies to the kernel listener hub only. |
| D21 | Where does the generated API reference live? | 2026-11-24 | `docs/api/` is generated by `@microsoft/api-documenter` from the API Extractor models and committed; it is the only `docs/` content and is never edited by hand. API reports live in `etc/` and are committed for review. |
| D24 | Kernel line-coverage threshold | 2026-11-24 | Measured **89.88%** lines on the beta.1 kernel (subpaths excluded). The gate is set to **89%** so normal refactors have a little room; raise it as tests land. Branch coverage is reported but not gated. |
| D23 | Version and publishing during the plans | 2026-11-24 | The version is fixed at `1.0.0-beta.1` (plan 04-2) and stays there for every later plan. No plan bumps the version, publishes, tags, or pushes. |
