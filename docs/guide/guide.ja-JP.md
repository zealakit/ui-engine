# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

このガイドでは、`@zealakit/ui-engine`（`1.0.0-rc.1`）上に構築されたアプリケーションやコンポーネントライブラリのインストール、組み合わせ、公開方法を説明します。

## 1. Installation & Dependency Rules

### In an application

利用する Zealakit UI パッケージと並べて `@zealakit/ui-engine` を一度だけインストールします：

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

`@zealakit/ui-engine` は常に `peerDependencies` と `devDependencies` で宣言してください。`dependencies` には決して入れず、パッケージの出力にバンドルしないでください：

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

8 つの公開エントリはすべて `1.0.0` 以降 SemVer に準拠します（`@zealakit/ui-engine/internal` は `D37` により `1.0.0` 前に削除されました）。`acquireInteractionLock` とジェスチャーヘルパーは `@zealakit/ui-engine/drag` から、`createRegion` / `createModalBackground` は `@zealakit/ui-engine` からインポートしてください。

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | ページ全体で共有されるカーネルランタイム | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | フローティングサーフェスの完全なライフサイクル | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | 同期ジオメトリ計算と自動更新 | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | CSS/WAAPI 終了アニメーションの協調 | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus、typeahead、IME、ショートカット | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | タッチ/ペン長押しとコンテキストメニュー | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | ジェスチャー安全なポインタードラッグセッション | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | 安全な `DataTransfer` 読み取りと URL 検証 | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

`createLayer`、`createFocusScope`、`createScrollLock`、`createModalBackground` を組み合わせることで、ネストしたダイアログ、ポップオーバー、スクロールロックをページ全体で一貫して協調させます：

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

位置決め、自動更新、ポータル先解決、レイヤーの閉じる制御、任意のフォーカス管理をまとめて配線したい場合は `@zealakit/ui-engine/floating` を使用します：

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

- `@zealakit/ui-engine` のどのサブパスをインポートしても副作用はなく、モジュール評価時に `window` や `document` へ触れることはありません。
- `createId()` はクライアント専用またはバニラ JS コード用に限定し、SSR ではフレームワークのハイドレーション安全な ID プリミティブ（React/Vue の `useId`、Svelte 5 の `$props.id()`）を使用してください。

## 5. Security & CSP Guarantees

- `innerHTML`、`outerHTML`、`insertAdjacentHTML`、`eval`、`style.cssText` は一切使用しません。
- すべてのスタイルは CSSOM（`element.style.setProperty`）で書き込み、厳格な CSP や Trusted Types ポリシーを損ないません。
- ページ全体の協調には `globalThis` 上のバージョン付き `Symbol.for("@zealakit/ui-engine/v1/...")` キーを使用し、同一オリジン上のスクリプトが信頼されていることを前提とします。

## 6. Further Reading

- [概要（日本語）](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md)
- [Protocol v1 契約](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.ja-JP.md)
- [エンジン仕様書](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.ja-JP.md)
- [アーキテクチャ決定記録](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.ja-JP.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
