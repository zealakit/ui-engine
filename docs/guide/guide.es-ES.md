# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

Esta guía explica cómo instalar, componer y publicar aplicaciones o bibliotecas de componentes construidas sobre `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

Instala `@zealakit/ui-engine` una sola vez junto a los paquetes Zealakit UI que utilices:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Declara siempre `@zealakit/ui-engine` en `peerDependencies` y `devDependencies` — nunca en `dependencies`, y nunca lo empaquetes en la salida de tu paquete:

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

Los 8 puntos de entrada públicos siguen SemVer a partir de `1.0.0` (`@zealakit/ui-engine/internal` se eliminó antes de `1.0.0` según `D37`). Importa `acquireInteractionLock` y las utilidades de gestos desde `@zealakit/ui-engine/drag`, y `createRegion` / `createModalBackground` desde `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Runtime global de núcleo en la página | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Ciclo de vida completo de superficies flotantes | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Geometría síncrona y actualización automática | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | Coordinación de animaciones de salida CSS/WAAPI | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME y atajos | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Pulsación larga táctil/lápiz y menú contextual | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Sesiones de arrastre seguras frente a gestos | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Lectura segura de `DataTransfer` y validación de URLs | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Combina `createLayer`, `createFocusScope`, `createScrollLock` y `createModalBackground` para que los diálogos anidados, popovers y bloqueos de scroll se coordinen en toda la página:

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

Usa `@zealakit/ui-engine/floating` cuando necesites posicionamiento, `autoUpdate`, resolución de portal, cierre de capas y gestión de foco opcional conectados entre sí:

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

- Importar cualquier subpath de `@zealakit/ui-engine` no tiene efectos secundarios y nunca toca `window` ni `document` en la evaluación del módulo.
- Reserva `createId()` para código exclusivo de cliente o vanilla; usa el primitivo de ID seguro para hidratación de tu framework (`useId` en React/Vue, `$props.id()` en Svelte 5) durante SSR.

## 5. Security & CSP Guarantees

- Nunca usa `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` ni `style.cssText`.
- Escribe todos los estilos mediante CSSOM (`element.style.setProperty`), manteniendo intactas las políticas estrictas de CSP y Trusted Types.
- La coordinación global de página usa claves `Symbol.for("@zealakit/ui-engine/v1/...")` en `globalThis`, asumiendo confianza en los scripts del mismo origen.

## 6. Further Reading

- [Resumen (Español)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md)
- [Contrato Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.es-ES.md)
- [Especificación del motor](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.es-ES.md)
- [Decisiones de arquitectura](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.es-ES.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
