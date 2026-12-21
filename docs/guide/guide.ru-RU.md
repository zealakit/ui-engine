# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

Это руководство объясняет, как устанавливать, комбинировать и поставлять приложения или библиотеки компонентов на базе `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

Установите `@zealakit/ui-engine` один раз рядом с используемыми пакетами Zealakit UI:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Всегда объявляйте `@zealakit/ui-engine` в `peerDependencies` и `devDependencies` — никогда в `dependencies`, и никогда не включайте его в бандл вашего пакета:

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

Все 8 публичных точек входа следуют SemVer начиная с `1.0.0` (`@zealakit/ui-engine/internal` удалена до `1.0.0` по `D37`). Импортируйте `acquireInteractionLock` и вспомогательные функции жестов из `@zealakit/ui-engine/drag`, а `createRegion` / `createModalBackground` — из `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Общестраничный runtime ядра | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Полный жизненный цикл всплывающей поверхности | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Синхронная геометрия и автообновление | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | Координация CSS/WAAPI-анимаций выхода | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME, горячие клавиши | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Долгое нажатие touch/pen и контекстное меню | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Жестобезопасные сессии перетаскивания | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Безопасное чтение `DataTransfer` и проверка URL | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Комбинируйте `createLayer`, `createFocusScope`, `createScrollLock` и `createModalBackground`, чтобы вложенные диалоги, popover-окна и блокировки прокрутки согласованно работали по всей странице:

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

Используйте `@zealakit/ui-engine/floating`, если нужно готовое сочетание позиционирования, автообновления, выбора портала, закрытия слоя и опционального управления фокусом:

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

- Импорт любого subpath `@zealakit/ui-engine` не имеет побочных эффектов и не обращается к `window` или `document` при загрузке модуля.
- Используйте `createId()` только в клиентском или ванильном коде; для SSR используйте механизм генерации id вашего фреймворка (`useId` в React/Vue, `$props.id()` в Svelte 5).

## 5. Security & CSP Guarantees

- Никогда не использует `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` или `style.cssText`.
- Записывает все стили через CSSOM (`element.style.setProperty`), сохраняя совместимость со строгим CSP и Trusted Types.
- Общестраничная координация использует версионированные ключи `Symbol.for("@zealakit/ui-engine/v1/...")` на `globalThis`, предполагая доверие к скриптам того же origin.

## 6. Further Reading

- [Обзор (Русский)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md)
- [Контракт Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.ru-RU.md)
- [Спецификация движка](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.ru-RU.md)
- [Архитектурные решения](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.ru-RU.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
