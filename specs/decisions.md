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
| D16 | `outsidePress` predicate returns `false` | 2026-11-23 | Means "this press is not outside me": the walk stops at that layer and lower layers stay open. Returning `true` dismisses like the default. |
