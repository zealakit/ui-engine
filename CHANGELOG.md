# Changelog

> Per `D23` / `D18`, the maintainer owns all version numbers and publication dates. No version is set and nothing here is published until release.

## Unreleased

### Added

- `@zealakit/ui-engine`: promote `createRegion` and `getOwningRegion` to root exports (`D30`) and add `createModalBackground` (`D31`).
- `@zealakit/ui-engine/drag` (`D32`): pointer drag session controller and drop-zone geometry helpers.
- `@zealakit/ui-engine/keyboard`: shortcut matcher (`D33`), separator keys (`A.11`), and `createActiveDescendant` navigation helper (`X25`).
- `@zealakit/ui-engine/clipboard`: `readDataTransfer`, `parseUriList`, and `isSafeUrlScheme`.
- `@zealakit/ui-engine/floating`: `parent` option and parent-dismissed cascade (`F7`), plus shared animation timing types (`E37`).
- Agent skill documentation (`skills/ui-engine.md`) and local dependency monitor (`monitor/`).

### Changed

- Remove legacy region aliases from `@zealakit/ui-engine/internal`.
