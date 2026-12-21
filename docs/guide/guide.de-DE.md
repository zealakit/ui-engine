# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

Dieser Leitfaden erklärt, wie Anwendungen oder Komponentenbibliotheken auf Basis von `@zealakit/ui-engine` (`1.0.0-rc.1`) installiert, kombiniert und ausgeliefert werden.

## 1. Installation & Dependency Rules

### In an application

Installiere `@zealakit/ui-engine` einmalig neben den verwendeten Zealakit-UI-Paketen:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Deklariere `@zealakit/ui-engine` immer in `peerDependencies` und `devDependencies` — niemals in `dependencies`, und bündle es niemals in den Output deines Pakets:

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

Alle 8 öffentlichen Einstiegspunkte folgen SemVer ab `1.0.0` (`@zealakit/ui-engine/internal` wurde gemäß `D37` vor `1.0.0` entfernt). Importiere `acquireInteractionLock` und Gesten-Helfer aus `@zealakit/ui-engine/drag` sowie `createRegion` / `createModalBackground` aus `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Seitenweite Kernel-Runtime | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Vollständiger Lebenszyklus schwebender Flächen | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Synchrone Geometrie & Auto-Update | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | Koordination von CSS/WAAPI-Exit-Animationen | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving Focus, Typeahead, IME, Shortcuts | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Touch/Pen Long-Press & Kontextmenü | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Gestensichere Pointer-Drag-Sessions | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Sicheres `DataTransfer`-Lesen & URL-Prüfung | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Kombiniere `createLayer`, `createFocusScope`, `createScrollLock` und `createModalBackground`, damit verschachtelte Dialoge, Popovers und Scroll-Sperren seitenweit zusammenarbeiten:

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

Verwende `@zealakit/ui-engine/floating`, wenn Positionierung, `autoUpdate`, Portal-Auflösung, Layer-Dismissal und optionales Focus-Management kombiniert werden sollen:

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

- Der Import eines beliebigen Subpaths von `@zealakit/ui-engine` hat keine Nebeneffekte und greift bei der Modulauswertung niemals auf `window` oder `document` zu.
- Reserviere `createId()` für reinen Client- oder Vanilla-Code; nutze für SSR das hydration-sichere ID-Primitiv deines Frameworks (`useId` in React/Vue, `$props.id()` in Svelte 5).

## 5. Security & CSP Guarantees

- Verwendet niemals `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` oder `style.cssText`.
- Schreibt alle Stile über das CSSOM (`element.style.setProperty`), sodass strikte CSP- und Trusted-Types-Richtlinien intakt bleiben.
- Seitenweite Koordination nutzt versionierte Schlüssel `Symbol.for("@zealakit/ui-engine/v1/...")` auf `globalThis`, unter der Annahme, dass Skripte derselben Origin vertrauenswürdig sind.

## 6. Further Reading

- [Übersicht (Deutsch)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)
- [Protocol-v1-Vertrag](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.de-DE.md)
- [Engine-Spezifikation](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.de-DE.md)
- [Architekturentscheidungen](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.de-DE.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
