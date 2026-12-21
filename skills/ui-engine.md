---
name: ui-engine
description: >-
  Use when installing, integrating, or building UI primitives on top of @zealakit/ui-engine:
  layers, focus scopes, scroll locking, modal background inerting, F6 regions, live announcements,
  floating positioning, exit presence, keyboard roving/typeahead/IME/shortcuts, drag sessions, and
  safe clipboard/URL helpers.
---

# `@zealakit/ui-engine`

Framework-agnostic, zero-dependency interaction kernel shared across Zealakit UI libraries (`chrono`, `datagrid`, `disclosure`, `notice`, `omniselect`, `overlay`, `pattern-input`, `quill`, `treeview`).

- `@zealakit/ui-engine` owns one page-wide runtime on `globalThis` (via versioned `Symbol.for("@zealakit/ui-engine/v1/...")` keys) coordinating layer dismissal, focus scopes, scroll locking, modal background inerting, F6 regions, live announcements, and unique IDs across duplicate installs and micro-frontends.
- It ships no UI components, no CSS, and no framework runtime. You own all DOM structure and styling.

## Install

### Application

Install once per app alongside Zealakit component packages:

```bash
pnpm add @zealakit/ui-engine
# or: npm install @zealakit/ui-engine
```

### Library / Adapter Package

Always declare `@zealakit/ui-engine` as both `peerDependencies` and `devDependencies` — never in `dependencies`, and never bundle it into `dist/`:

```json
{
  "peerDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  },
  "devDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  }
}
```

## Public Entrypoints

Import only the subpaths you need so unused utilities stay tree-shaken:

| Subpath | Responsibility | Primary Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Page-wide kernel runtime | `createLayer`, `getTopLayer`, `subscribeLayers`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | End-to-end floating lifecycle (position + autoUpdate + portal + layer + focus) | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Synchronous placement geometry & frame-coalesced auto-update | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | CSS / WAAPI exit animation coordination | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, active-descendant, IME guard, shortcuts, splitter keys | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Touch/pen long-press & normalized context menu | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Page-coordinated pointer drag sessions, auto-scroll, drop zones | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Raw `DataTransfer` extraction & safe URL scheme validation | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## Core Usage Patterns

### 1. Layer Stack & Modal Dialog

Register every floating surface on the shared layer stack. `onDismiss` is a notification only — always close your surface and call `layer.release()`.

```ts
import {
  createFocusScope,
  createLayer,
  createModalBackground,
  createScrollLock,
} from "@zealakit/ui-engine";

const unlockScroll = createScrollLock();
const restoreBackground = createModalBackground(dialogEl);
const scope = createFocusScope({
  container: dialogEl,
  trap: true,
  initialFocus: "first",
  returnFocus: true,
});
const layer = createLayer({
  element: () => dialogEl,
  modal: true,
  onDismiss: () => closeDialog(),
});

scope.activate();

function closeDialog() {
  layer.release();
  scope.deactivate();
  restoreBackground();
  unlockScroll();
}
```

### 2. Floating Popover / Menu (`/floating` & `/position`)

Prefer `createFloating` for complete popover/menu coordination (`portal: "auto"` avoids inert traps inside modals):

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: triggerEl,
  floating: () => panelEl,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [triggerEl],
  onOpenChange: (open) => {
    panelEl.hidden = !open;
  },
});

floating.open();
// Later:
await floating.close();
floating.destroy();
```

Use `computePosition` + `autoUpdate` from `@zealakit/ui-engine/position` directly when you manage your own layer and portal.

### 3. Keyboard Navigation, Typeahead & IME (`/keyboard`)

```ts
import {
  createCompositionGuard,
  createRovingFocus,
  createTypeahead,
  matchShortcut,
  parseShortcut,
} from "@zealakit/ui-engine/keyboard";

const getItems = () => [...menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]')];
const roving = createRovingFocus({ container: menuEl, items: getItems });
const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (el) => el.focus(),
});
const ime = createCompositionGuard(inputEl);
const saveShortcut = parseShortcut("Mod+S");

menuEl.addEventListener("keydown", (event) => {
  if (ime.composing || ime.justEnded(event)) return;
  if (matchShortcut(event, saveShortcut)) {
    event.preventDefault();
    save();
    return;
  }
  if (typeahead.handleKeyDown(event)) event.preventDefault();
});
```

For virtualized lists/grids, pass `count` + `getItemAt` (+ optional `ensureRendered`) to `createRovingFocus` or `createActiveDescendant`, and `count` + `getTextAt` to `createTypeahead`.

### 4. Exit Animations (`/presence`)

```ts
import { createPresence } from "@zealakit/ui-engine/presence";

const presence = createPresence(panelEl, {
  timeout: 1000,
  onExitComplete: () => panelEl.remove(),
});

panelEl.dataset.state = "closed";
presence.exit();
```

### 5. Drag Sessions (`/drag`) & Safe Clipboard (`/clipboard`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const drag = createDragSession(handleEl, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ point }) => {
    const zone = getDropZone(targetEl.getBoundingClientRect(), point, { inside: true });
    updateDropIndicator(zone);
  },
});

const payload = readDataTransfer(clipboardEvent.clipboardData);
const safeUrl = payload.uriList.find((url) => isSafeUrlScheme(url));
```

### 6. Screen Reader Announcements & F6 Regions

```ts
import { announce, clearAnnouncements, createRegion } from "@zealakit/ui-engine";

announce("Saved changes");
announce("Validation failed", { politeness: "assertive", clearAfterMs: 10_000 });
clearAnnouncements();

const region = createRegion({ element: () => editorRoot, label: "Document editor" });
// On unmount:
region.release();
```

## Stability Rules & Pitfalls

- **Public-only surface (`D37`):** `@zealakit/ui-engine/internal` was removed before `1.0.0`. All 8 public entries follow SemVer; import `acquireInteractionLock` / gesture helpers from `@zealakit/ui-engine/drag` and `createRegion` / `createModalBackground` from `@zealakit/ui-engine`.
- **Safe DOM (`NS3`/`P7`/`S1`/`S2`):** Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, or `style.cssText`; construct nodes with `document.createElement`, `textContent`, `setAttribute`, and `style.setProperty`.
- **SSR safety:** Importing any subpath is side-effect-free. Do not use `createId()` for SSR markup that must match hydration; use framework IDs (`useId` / `$props.id()`) instead.
- **Explicit cleanup:** Always call `layer.release()`, `scope.deactivate()`, `floating.destroy()`, `presence.destroy()`, `roving.destroy()`, `drag.destroy()`, and `region.release()` on unmount.
- **Parallel non-modal overlays:** Pass `modal: false`, `dismiss: { outsidePress: false, escapeKey: "ignore" }` so Escape passes through to underlying layers without trapping.

## Related Documentation (EN)

- [Package README](https://github.com/zealakit/ui-engine/blob/main/README.md)
- [Integration Guide](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md)
- [Protocol v1 Specification](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md)
- [Engine Technical Specification](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.en-US.md)
- [Architecture Decisions](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.en-US.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
- [API Report — Root](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md)
- [API Report — Floating](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-floating.api.md)
- [API Report — Position](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-position.api.md)
- [API Report — Presence](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-presence.api.md)
- [API Report — Keyboard](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-keyboard.api.md)
- [API Report — Pointer](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-pointer.api.md)
- [API Report — Drag](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-drag.api.md)
- [API Report — Clipboard](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine-clipboard.api.md)
