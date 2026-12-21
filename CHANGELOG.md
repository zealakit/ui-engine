# Changelog

All notable changes to `@zealakit/ui-engine` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0-rc.1] — Unreleased

Pre-1.0.0 release candidate consolidating the `1.0.0-beta.1`–`1.0.0-beta.4` changesets and hardening the public API surface for strict SemVer freeze at `1.0.0`.

### Breaking Changes

- Removed the unstable `@zealakit/ui-engine/internal` subpath (`D37`). Consumers using `acquireInteractionLock` should import it from `@zealakit/ui-engine/drag` instead.

### Added

- **Root (`@zealakit/ui-engine`):**
  - Page-wide state protocol `v1` (`Symbol.for`) with cross-copy shape validation, layer stack, focus scopes, scroll lock, and `createId`.
  - Screen-reader live-region announcer (`announce`, `clearAnnouncements`).
  - Focus region coordinator (`createRegion`, `getOwningRegion`, `RegionHandle`, `RegionOptions`, `D30`, `EQ-32`).
  - Modal background inertness manager (`createModalBackground`, `D31`, `E48`).
  - Exported `AnnounceOptions` and `FocusInitialTarget` for clean `isolatedDeclarations` output.
- **Pointer (`/pointer`):** `isPrimaryPointer`, `isPointerInside`, `createLongPress`, `onContextMenu`, plus exported `Cleanup` and `ElementSource`.
- **Keyboard (`/keyboard`):** `createRovingFocus` (with index mode for virtualized collections and `direction` alias alongside `dir`), `createTypeahead`, `createCompositionGuard`, `parseShortcut` / `matchShortcut` (`D33`, `E46`), `createSeparatorKeys` / `handleSeparatorKey` (`A.11`, `E47`), and `createActiveDescendant` (`X25`, `E43`–`E45`).
- **Position (`/position`):** synchronous `computePosition` (12 placements with RTL, offset, flip, shift) and `autoUpdate`.
- **Floating (`/floating`):** `createFloating`, `resolvePortalTarget`, `parent` option with `"parent-dismissed"` cascade (`F7`), and exported transitive types (`ElementSource`, `LayerHandle`, `FlipOptions`, `OffsetOptions`, `Placement`, `PositionReference`, `ShiftOptions`, `Side`, `Strategy`, `VirtualReference`).
- **Presence (`/presence`):** animation timing types and presence helpers (`X14`, `E37`).
- **Drag (`/drag`, `D32`):** `createDragSession`, `createAutoScroll`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, and gesture/lock helpers (`acquireInteractionLock`).
- **Clipboard (`/clipboard`):** `readDataTransfer`, `parseUriList`, and `isSafeUrlScheme` (`EQ-30`, `E49`–`E50`, `NS8`–`NS9`).
- **Tooling & Docs:**
  - Enabled `"isolatedDeclarations": true` in `tsconfig.json` and enforced zero `// Warning:` lines in `scripts/api.mjs`.
  - Added `"default"` export conditions to all 7 non-root public subpaths in `package.json`.
  - Added granular keyboard size probes (`matchShortcut`, `createRovingFocus`, `createActiveDescendant`, `createTypeahead`) and reset `size-budgets.json` to verified `1.0.0` baselines.
  - Migrated `scripts/check-source.mjs` from the TypeScript JS AST API to `oxc-parser` (preserving `S1`, `S2`, `NFR-1`, `NFR-5`, `§2.3`, and `D36`).
  - Added non-blocking `ts7-eval` CI job to evaluate TypeScript 7.x alongside `typescript@^6.0.3`.
  - Agent skill documentation (`skills/ui-engine.md`) and local dependency monitor (`monitor/`).

### Changed

- Dissolved the internal `src/internal/index.ts` barrel in favor of direct leaf imports and upgraded `knip` to `6.x` with zero unused exports or hints.
- Moved development mismatch warning state (`STATE_WARNED_KEY`, `STATE_WARNED_FALLBACK_KEY`, `localFallbackWarned`) inside `process.env.NODE_ENV !== "production"` in `src/internal/global-state.ts`.
- Deduplicated keyboard `isRtl` and `isPromiseLike` helpers and removed redundant `typeof document` guards in `src/internal/interaction-lock.ts`.
- Fixed `{@link TypeaheadHandle}`.handleKeyDown documentation link for zero `api-documenter` warnings.

### Fixed

- `createFloating.setOptions()` now forwards `dismiss` updates and rebinds `autoUpdate` when `anchor` or `floating` changes while open.
- `createModalBackground()` now guards against empty/null roots and restores hidden elements instead of marking `document.body` inert/aria-hidden.
- `computePosition` with `strategy: "absolute"` now handles unpositioned `body` offset parents.
- `autoUpdate` rebuilds its `IntersectionObserver` after layout shifts, scopes scroll handling, and follows virtual reference `contextElement`.
- Isolated throwing application handlers and subscribers in the layer coordinator; fixed scroll-lock count leak on throw; refined long-press click suppression timeout.
- Hardened drag locks, floating SSR IDs, and roving-focus index mode.
