# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

本指南说明如何在应用或组件库中安装、组合并发布基于 `@zealakit/ui-engine`（`1.0.0-rc.1`）的交互层。

## 1. Installation & Dependency Rules

### In an application

在应用中将 `@zealakit/ui-engine` 与所使用的 Zealakit UI 包一起安装一次即可：

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

始终将 `@zealakit/ui-engine` 声明在 `peerDependencies` 和 `devDependencies` 中——绝不要放入 `dependencies`，也不要将其打包进组件库的构建产物：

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

全部 8 个公开 entry 在 `1.0.0` 下均遵循 SemVer（`@zealakit/ui-engine/internal` 已按 `D37` 在 `1.0.0` 前移除）。请从 `@zealakit/ui-engine/drag` 导入 `acquireInteractionLock` 与手势辅助函数，从 `@zealakit/ui-engine` 导入 `createRegion` / `createModalBackground`。

## 2. Public Subpaths

| 子路径 | 用途 | 核心导出 |
| --- | --- | --- |
| `@zealakit/ui-engine` | 页面级内核运行时 | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | 完整的浮层生命周期 | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | 同步定位计算与自动更新 | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | CSS/WAAPI 退出动画协调 | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus、typeahead、IME、快捷键 | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | 触摸/手写笔长按与上下文菜单 | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | 手势安全的指针拖拽会话 | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | 安全的 `DataTransfer` 与 URL 校验 | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

组合 `createLayer`、`createFocusScope`、`createScrollLock` 与 `createModalBackground`，让嵌套对话框、浮层与滚动锁在整个页面上保持一致协调：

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

需要一体化的定位、自动更新、portal 解析、层关闭与可选焦点管理时，使用 `@zealakit/ui-engine/floating`：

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

- 导入 `@zealakit/ui-engine` 的任何子路径都没有副作用，模块加载阶段不会访问 `window` 或 `document`。
- `createId()` 仅用于纯客户端或 vanilla 代码；SSR 场景请使用框架自带的 hydration 安全 ID 机制（React/Vue 的 `useId`、Svelte 5 的 `$props.id()`）。

## 5. Security & CSP Guarantees

- 不使用 `innerHTML`、`outerHTML`、`insertAdjacentHTML`、`eval` 或 `style.cssText`。
- 所有样式均通过 CSSOM（`element.style.setProperty`）写入，完整兼容严格 CSP 与 Trusted Types。
- 页面级协调通过 `globalThis` 上带版本的 `Symbol.for("@zealakit/ui-engine/v1/...")` key 实现，前提是同源脚本可信。

## 6. Further Reading

- [概览（中文）](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md)
- [Protocol v1 契约](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.zh-CN.md)
- [Engine 技术规范](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.zh-CN.md)
- [架构决策](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.zh-CN.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
