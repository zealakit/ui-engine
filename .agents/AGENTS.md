# Agent instructions (Zealakit UI Engine)

`@zealakit/ui-engine` is a **single, public, zero-dependency package**: the shared kernel and
framework-agnostic utilities used by Zealakit UI packages. It is not a component library and has
no framework adapters.

This file is the root agent guidance. `.agents/` is the single source of truth for
repository-specific AI instructions: `AGENTS.md`, `CLAUDE.md`, and `.cursor/` are symlinks into it
— never duplicate instruction content outside `.agents/`.

## Always follow

- **Skill:** [.agents/skills/ui-engine/SKILL.md](skills/ui-engine/SKILL.md) — load it before
  code, test, or documentation work.
- **Rules:** [.agents/rules/](rules/) — the always-apply editor rule.
- **Spec first:** the technical spec and BRD live in `specs/`. The spec wins over existing code,
  other Zealakit repos, and plans.

## Quick map

| Area | Path | Notes |
| --- | --- | --- |
| Public entry | `src/index.ts` | Exports only implemented, tested APIs |
| Shared types | `src/types/` | `Cleanup`, `DismissReason`, `ElementSource` |
| Page-global state | `src/internal/global-state.ts` | `getGlobalState`, protocol keys |
| Layer registry | `src/internal/layers.ts` | Protocol v1 state, records, cascade, E10 pruning |
| Layer API | `src/layer/` | Public: `createLayer`, `getTopLayer`, `subscribeLayers` |
| Listener hub | `src/internal/listener-hub.ts` | One shared listener per type: `keydown`, `pointerdown`, `focusin`, `focusout` |
| Element resolution | `src/internal/element-source.ts` | `resolveElement`, `isConnected` |
| Focus scopes | `src/internal/focus-scopes.ts`, `src/focus/` | Public: `createFocusScope`, focus helpers, modality |
| Focus helpers | `src/internal/focusable.ts`, `src/focus/` | Shared by focus scopes and `/keyboard` |
| Scroll lock | `src/internal/scroll-lock.ts`, `src/scroll-lock/` | Public: `createScrollLock` (reference-counted) |
| Announcer | `src/internal/announcer.ts`, `src/announcer/` | Public: `announce`, `clearAnnouncements` (shared live regions) |
| Pointer subpath | `src/pointer/` | Public `/pointer`: `isPrimaryPointer`, `isPointerInside`, `createLongPress`, `onContextMenu` |
| Keyboard subpath | `src/keyboard/` | Public `/keyboard`: `createRovingFocus`, `createTypeahead` |
| Position subpath | `src/position/` | Public `/position`: `computePosition` (sync), `autoUpdate`, types |
| Ids and dev warnings | `src/internal/ids.ts`, `src/internal/dev.ts` | `nextId`, `devWarn` |
| Utilities | `src/id/` | `createId` |
| Tests | `tests/` | Node test runner + happy-dom |
| Source guards | `scripts/check-source.mjs` | Banned APIs, import boundaries |
| Package guards | `scripts/check-package.mjs` | Zero deps, clean `exports` |
| Agent layer | `.agents/` | Instructions, rules, skill |

The beta.1 kernel (state protocol, layer stack, focus scope, scroll lock, id) is complete and
public, and the `/pointer`, `/keyboard`, and `/position` subpaths are public.

## Commands

```bash
pnpm install
pnpm build        # rm -rf dist && tsc -p tsconfig.json
pnpm typecheck    # src + tests (run a build first for dist types)
pnpm test         # build, then node --test with happy-dom registered
pnpm test:watch
pnpm lint         # oxlint
pnpm lint:fix
pnpm format       # oxfmt
pnpm format:check
pnpm check:package
pnpm check:source
pnpm check:publish # pack, then publint + attw (esm-only) on the tarball
pnpm size          # per-entry size report; never blocks a release
pnpm check        # build + typecheck + test + lint + format + package + source checks
pnpm test:e2e     # Playwright: real-browser rules and the /position parity matrix
pnpm changeset    # record a change (notes only, see D23)
pnpm clean
```

`pnpm test:e2e` needs browsers once per machine: `pnpm exec playwright install --with-deps`
(CI runs this and the e2e job separately; the command is not part of `pnpm check`).

`pnpm-workspace.yaml` is a pnpm 12 settings file only (it approves the esbuild dev-tool
postinstall). It has no `packages` field and does not make this a monorepo.

## Hard boundaries

1. **Zero dependencies.** No `dependencies`, no peer dependencies, no install scripts. Never
   import React, Vue, Svelte, or any `@zealakit/*` package from the engine.
2. **No eager DOM access.** Never reference `window` or `document` at import time. Page-global
   state is lazy; DOM-backed state is created only when a `document` exists.
3. **One page-wide state.** Everything shared across copies goes through `getGlobalState` only;
   never a bare module-level variable. Shared collections keyed by page objects are `Map` or
   `WeakMap`.
4. **Subpath isolation.** `internal/` never appears in `exports`. Public subpaths import only
   their own files, `types/`, and `internal/`; `types/` is a leaf.
5. **CSP-safe DOM.** No `innerHTML` family, no `eval` / `new Function`, no injected `<style>`, no
   `setAttribute("style")`.
6. **No speculative API.** Do not export unimplemented functions, types, or subpaths. Every public
   export has TSDoc and a test whose title starts with its spec code (`[S3]`, `[P1]`, `[E14]`,
   `[§3.4]`).
7. **Spec wins.** If code and spec disagree, change the code. Rows marked *proposed* in the spec
   need a decision before they are implemented.
8. **Release is user-led (D23).** Never publish, tag, push, bump the version, or run
   `changeset pre enter` / `version` / `publish`. Changesets are notes only; the version stays
   `1.0.0-beta.1` until the user releases.

## Conventions

- TypeScript only: `type` aliases (never `interface`), `import type`, explicit `.js` relative
  specifiers, ESM, `strict` plus `exactOptionalPropertyTypes`.
- Files and folders are `kebab-case`; functions that create disposable resources are `create*`;
  actions are verbs; ids use the `zealakit-` prefix.
- Suppressions need a reason: `// oxlint-disable-next-line <plugin>/<rule> -- <reason>`. Unused
  disable directives fail the lint.
- Global-state keys are `Symbol.for("@zealakit/ui-engine/v<protocol>/<name>")`. Adding a
  `StateName` is additive; changing a stored shape requires a protocol bump with a major.

## Definition of done

`pnpm check` passes, tests carry the spec code in their titles, `src/index.ts` exports only
implemented and tested code, and no empty folders are committed. Update this file and the
[skill](skills/ui-engine/SKILL.md) together when boundaries, commands, or workflows change.
