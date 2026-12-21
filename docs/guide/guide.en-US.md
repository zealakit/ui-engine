# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

This guide explains how to install, compose, and ship applications or component libraries built on `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

Install `@zealakit/ui-engine` once alongside the Zealakit UI packages you use:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Always declare `@zealakit/ui-engine` in `peerDependencies` and `devDependencies` — never in `dependencies`, and never bundle it into your package output:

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

All 8 public entries follow SemVer under `1.0.0` (`@zealakit/ui-engine/internal` was removed before `1.0.0` per `D37`). Import `acquireInteractionLock` and gesture helpers from `@zealakit/ui-engine/drag`, and `createRegion` / `createModalBackground` from `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Page-wide kernel runtime | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Complete floating surface lifecycle | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Synchronous geometry & auto-update | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | CSS/WAAPI exit animation coordination | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME, shortcuts | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Touch/pen long-press & context menu | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Gesture-safe pointer drag sessions | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Safe `DataTransfer` & URL checks | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Combine `createLayer`, `createFocusScope`, `createScrollLock`, and `createModalBackground` so nested dialogs, popovers, and scroll locks coordinate across the entire page:

```ts
import {
  createFocusScope,
  createLayer,
  createModalBackground,
  createScrollLock,
} from "@zealakit/ui-engine";

function openDialog(dialogEl: HTMLElement, onClose: () => void) {
  const unlockScroll = createScrollLock();
  const restoreBackground = createModalBackground(dialogEl);
  const scope = createFocusScope({
    container: dialogEl,
    trap: true,
    initialFocus: "first",
    returnFocus: true,
  });

  const layer = createLayer({
    element: dialogEl,
    modal: true,
    onDismiss: () => {
      cleanup();
      onClose();
    },
  });

  scope.activate();

  function cleanup() {
    layer.release();
    scope.deactivate();
    restoreBackground();
    unlockScroll();
  }

  return cleanup;
}
```

### Floating Popover or Menu

Use `@zealakit/ui-engine/floating` when you want positioning, auto-update, portal resolution, layer dismissal, and optional focus management wired together:

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: triggerButton,
  floating: () => popoverEl,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [triggerButton],
  onOpenChange: (open) => {
    popoverEl.hidden = !open;
  },
});

triggerButton.addEventListener("click", () => {
  if (floating.isOpen) {
    void floating.close();
  } else {
    floating.open();
  }
});
```

### Keyboard Roving Focus & Vietnamese Typeahead

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...listbox.querySelectorAll<HTMLElement>('[role="option"]')];

const roving = createRovingFocus({
  container: listbox,
  items: getItems,
  orientation: "vertical",
  loop: true,
});

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (el) => el.focus(),
});

listbox.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) {
    event.preventDefault();
  }
});
```

### Exit Animations (`@zealakit/ui-engine/presence`)

```ts
import { createPresence } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, {
  onExitComplete: () => panel.remove(),
});

panel.dataset.state = "closed";
presence.exit();
```

## 4. Server Rendering (SSR)

- Importing any subpath of `@zealakit/ui-engine` has zero side effects and never touches `window` or `document` at module evaluation time.
- Reserve `createId()` for client-only or vanilla code; use your framework's hydration-safe ID primitive (`useId` in React/Vue, `$props.id()` in Svelte 5) during SSR.

## 5. Security & CSP Guarantees

- Never uses `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, or `style.cssText`.
- Writes all styles via CSSOM (`element.style.setProperty`), keeping strict CSP and Trusted Types policies intact.
- Page-wide coordination uses versioned `Symbol.for("@zealakit/ui-engine/v1/...")` keys on `globalThis`, assuming same-origin scripts are trusted.

## 6. Further Reading

- [Overview (English)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md)
- [Protocol v1 Contract](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md)
- [Engine Specification](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.en-US.md)
- [Architecture Decisions](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.en-US.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
