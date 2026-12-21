# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

Tài liệu này hướng dẫn cách cài đặt, kết hợp và phát hành ứng dụng hoặc thư viện component xây dựng trên `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

Cài đặt `@zealakit/ui-engine` một lần duy nhất cùng các gói Zealakit UI mà ứng dụng sử dụng:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Luôn khai báo `@zealakit/ui-engine` trong `peerDependencies` và `devDependencies` — không bao giờ đặt trong `dependencies` và không bundle engine vào đầu ra của gói:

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

Cả 8 entry công khai đều tuân theo SemVer từ `1.0.0` (`@zealakit/ui-engine/internal` đã được gỡ bỏ trước `1.0.0` theo `D37`). Hãy import `acquireInteractionLock` và các helper cử chỉ từ `@zealakit/ui-engine/drag`, còn `createRegion` / `createModalBackground` từ `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Mục đích | Export chính |
| --- | --- | --- |
| `@zealakit/ui-engine` | Runtime kernel toàn trang | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Vòng đời đầy đủ cho bề mặt nổi | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Tính toán vị trí đồng bộ & auto-update | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | Điều phối animation thoát CSS/WAAPI | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME, phím tắt | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Nhấn giữ touch/pen & context menu | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Phiên kéo thả pointer an toàn gesture | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Đọc `DataTransfer` & kiểm tra URL an toàn | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Kết hợp `createLayer`, `createFocusScope`, `createScrollLock` và `createModalBackground` để các dialog lồng nhau, popover và khóa cuộn phối hợp thống nhất trên toàn trang:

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

Dùng `@zealakit/ui-engine/floating` khi cần ghép sẵn định vị, tự động cập nhật, portal, layer dismissal và quản lý focus:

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

- Import bất kỳ subpath nào của `@zealakit/ui-engine` đều không có side effect và không chạm vào `window` hay `document` khi tải module.
- Chỉ dùng `createId()` cho code chạy ở client hoặc vanilla; khi SSR hãy dùng cơ chế tạo ID đồng bộ hydration của framework (`useId` trong React/Vue, `$props.id()` trong Svelte 5).

## 5. Security & CSP Guarantees

- Không sử dụng `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` hay `style.cssText`.
- Mọi style đều được ghi qua CSSOM (`element.style.setProperty`), tương thích CSP nghiêm ngặt và Trusted Types.
- Trạng thái toàn trang dùng key `Symbol.for("@zealakit/ui-engine/v1/...")` có phiên bản trên `globalThis`, giả định script cùng origin là đáng tin cậy.

## 6. Further Reading

- [Tổng quan (Tiếng Việt)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md)
- [Đặc tả Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.vi-VN.md)
- [Đặc tả kỹ thuật Engine](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.vi-VN.md)
- [Quyết định kiến trúc](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.vi-VN.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
