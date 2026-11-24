---
"@zealakit/ui-engine": minor
---

Release notes for `1.0.0-beta.1` (unpublished until the user publishes):

- **Protocol v1** is documented in `specs/protocol-v1.md`: every `StateName` on `globalThis` has an
  exact additive-only shape, and one shape test (`[§3.2]`) keeps it honest.
- **Peer setup for package authors:** depend on `@zealakit/ui-engine` as a peer (`^1.0.0-beta.1`)
  and a dev dependency for local development. The engine must stay a single copy on the page; do
  not bundle it. All state, listeners, and dismissal ordering are shared through `globalThis`.
- **Migration for overlay users:** overlay-core now uses the engine for layers, focus, scroll lock,
  ids, and positioning. See the overlay pilot branch (`feat/ui-engine-pilot`) and the engine
  `plans/05-findings.md` for the behaviour changes (documentElement scroll lock, engine layer ids,
  chained outside presses, tooltips as layers).
- Core kernel and subpaths are unchanged since the last beta: layer/focus/scroll-lock/id/announcer
  plus `/pointer`, `/keyboard`, and `/position`.
