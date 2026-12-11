# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Zealakit UI パッケージ間で共有されるフレームワーク非依存のカーネルです。ページ上のすべてのエンジンコピーに対して、レイヤーの閉じる制御（layer dismissal）、フォーカススコープ、スクロールロック、ID 生成を協調させる単一のページワイドランタイムを提供します。ランタイム依存ゼロ、フレームワークランタイム不要、スタイリングなし。

ステータス: **`1.0.0-beta.3` — ベータプレリリース版。`1.0.0` まで API は変更される可能性があります。** 技術仕様および実装時の設計判断は [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/) にあります。

> **Note**
> `@zealakit/ui-engine` は、オーバーレイやメニューなどのレイヤー UI を構築するためのフレームワーク非依存カーネルおよびユーティリティ群です。コンポーネントライブラリではなく、コンポーネント、CSS、フレームワークアダプターは一切含まれません。ページごとに一度だけインストールしてください。Zealakit パッケージは peer dependency として使用します。

## API reference

まずは [統合ガイド](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) と [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md) をご覧ください。すべての公開エクスポートには TSDoc が付与され、[`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md)（サブパスごとに 1 ファイル）で追跡されています。エンジンコピー間のページグローバル契約は [`docs/specs/protocol-v1/protocol-v1.ja-JP.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.ja-JP.md) に記載されています。

公開エントリ: `@zealakit/ui-engine`、`/pointer`、`/keyboard`、`/position`、`/floating`、`/presence`、`/drag`、`/clipboard`。`@zealakit/ui-engine/internal` エントリは Zealakit パッケージ専用であり、SemVer の保証はなくここでは文書化されていません。変更されるのはエンジンの **minor** リリース時のみで patch では変更されず、これをインポートするパッケージは peer dependency を `~<minor>`（ベータ期間中は厳密に `1.0.0-beta.3`）として宣言します。

## Install

アプリケーションでは、利用する Zealakit パッケージの横にエンジンを一度だけインストールします：

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

エンジンを利用するパッケージでは、peer **かつ** dev dependency として宣言し、通常の dependency には決して入れないでください：

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

単一のインストール済みコピーはアプリ側が所有します。どのパッケージも `dependencies` にエンジンを入れたり、自身の `dist` にバンドルしたりしてはなりません。インストールは最大 1 コピーに保ってください（次のセクションを参照）。

## One engine per page

ページ全体の状態はモジュール変数ではなく、バージョン付きの `Symbol.for` キーの下で `globalThis` に保持されます。そのため、2 つのエンジンコピー（重複インストールや 2 つのマイクロフロントエンド）でも、1 つのレイヤースタック、1 つのフォーカススタック、1 つのスクロールロックカウント、1 つの ID カウンタを共有します。

各キーの `v1` は**プロトコル**バージョンです。同じプロトコルを共有するコピーは状態も共有し、状態の形状にはオプショナルフィールドのみが追加されます。プロトコルの更新はエンジンのメジャーバージョンでのみ行われ、その時点で旧バージョンと新バージョンは互いを認識しなくなります。2 つのエンジンバージョンが `v1` を共有する場合、開発環境で一度だけ警告を出し、混在インストールに気付きやすくします。

## Trust model

`Symbol.for("@zealakit/ui-engine/v1/...")` 配下のページグローバル状態は、同一オリジン上の任意のスクリプトから書き込み可能です。バリデータは欠損または不正な形状（別のコピーや古いバージョンによって書かれた状態を含む）からエンジンを保護しますが、悪意あるコードからは保護しません。したがって、プロトコルは同一オリジン上のコードが信頼されていることを前提とします。同一オリジン上で信頼できないスクリプトを実行しないでください。

## API overview

以下のすべてはパッケージルートからエクスポートされ、型定義内に TSDoc とサンプルが含まれています。

```ts
import {
  announce,
  clearAnnouncements,
  createFocusScope,
  createId,
  createLayer,
  createModalBackground,
  createRegion,
  createScrollLock,
  focusElement,
  getFocusableElements,
  getModality,
  getOwningRegion,
  getTopLayer,
  isFocusable,
  subscribeLayers,
  subscribeModality,
} from "@zealakit/ui-engine";
```

### Layer stack

ポップオーバー、メニュー、ダイアログ、編集中のグリッドセルなど、すべてのフローティングサーフェスは単一のページワイドスタックに 1 つのレイヤーを登録します。Escape や外部クリックで何を閉じるかはスタックのみが決定するため、コンポーネントが独自に document リスナーを登録することはありません。

```ts
const layer = createLayer({
  element: () => panel,       // resolved lazily; the panel may mount later
  inside: [trigger],          // the trigger counts as "inside" (E4)
  parent: parentMenuLayer,    // logical parent, also when portaled (E12)
  onDismiss: (reason, event) => {
    closePanel(reason);
    layer.release();
  },
});

// on unmount, close, or cleanup
layer.release();
```

`onDismiss` が唯一のシグナルであり、エンジンが代わりにレイヤーを閉じることはありません（§4 ルール 5）。Escape は 1 回の押下で最大 1 つのレイヤーを閉じます。外部クリックは複数閉じることがあり、ポインター下のレイヤーまたはモーダルレイヤーで停止します。

閉じるオプションとパラレル（非モーダル）オーバーレイのレシピ：

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | オーバーレイの責務、`modal` に従う | 該当なし |
| `trap`（関連付けられたフォーカススコープ） | `false`（ダイアログで有効化） | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"`（または Escape で閉じるなら `true`） |
| `dismiss.focusOutside` | `false` | `false` |

3 つのルールによりパラレルオーバーレイが他レイヤーを壊すのを防ぎます：`escapeKey: false` は Escape を吸収し（E1）、`"ignore"` は下位へ透過します（E15）。`outsidePress: false` は停止点にならずスキップされます（E16）。パラレルオーバーレイの上にモーダルを開くと、パラレル側はロックされます（E17）。

### Layer stack recipes

多くのユースケースは 3 つのパターンでカバーできます：エディタに固定されたツールバー、一時レイヤーとして振る舞うドラッグ、ブラウザのネイティブ top layer 上のパネルです。Zealakit パッケージは内部の gesture claim を使用し、ページ上で同時に 1 つのドラッグのみが実行されるようにします。

```ts
// 1. Toolbar: presses inside the editor are inside the toolbar's layer.
createLayer({
  element: toolbar,
  inside: [editorRoot],
  dismiss: {
    outsidePress: (event) => !editorRoot.contains(event.target as Node),
  },
  onDismiss: () => toolbarLayer.release(),
});

// 2. Drag as a temporary layer: Escape cancels, outside presses do not.
const dragLayer = createLayer({
  element: () => null,
  dismiss: { outsidePress: false, escapeKey: true },
  onDismiss: () => cancelDrag(),
});

// 3. Native top layer: `popover="manual"` avoids competing light dismiss.
panel.setAttribute("popover", "manual");
panel.showPopover();
```

### Focus scope

フォーカススコープは有効化時にフォーカスを内部へ移動し、必要に応じて Tab をトラップし、無効化時に元の位置へフォーカスを戻します。

```ts
const unlock = createScrollLock();

const scope = createFocusScope({
  container: dialog,
  trap: true,
  initialFocus: "first",
  returnFocus: true,
});

scope.activate();   // pauses the scope below and focuses the first tabbable element
// ...
scope.deactivate(); // resumes the scope below and returns focus (E9 fallbacks)
unlock();
```

ユーザーがすでにスコープ外へ移動していた場合、フォーカス復帰はスキップされます（§5 ルール 3）。`getModality()` はフォーカスリングのスタイリング用に直近の入力種別（`"keyboard"`、`"pointer"`、`"virtual"`）を返し、`subscribeModality` はその変化を監視します。

`createRegion({ element, parent, label })` と `getOwningRegion(target)` は、ルートエントリから F6 ランドマークリージョンを登録します（`D30`）。

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

ページ全体およびエンジンコピー間で参照カウントされます：最初のロックが `documentElement` の overflow を隠してスクロールバー幅を補填し、最後のアンロックが元のインライン `overflow` と `padding-right`（`!important` を含む）を正確に復元します。

`createModalBackground(roots, { exempt })` も同様にドキュメント単位で参照カウントされ（`E48`）、除外対象以外の `body` 兄弟要素に `inert` と `aria-hidden="true"` を設定し、ライブリージョンを保持したままクリーンアップ時に元の属性を復元します。

### Ids

```ts
input.id = createId("field");   // "zealakit-field-1", page-unique
```

### Announcements

```ts
import { announce, clearAnnouncements } from "@zealakit/ui-engine";

announce("Settings saved");
announce("Upload failed", { politeness: "assertive", clearAfterMs: 10000 });

clearAnnouncements(); // both regions, no timers left behind
```

視覚的に隠されたライブリージョンのペアがページ全体で遅延生成され、すべてのエンジンコピーで共有されます。メッセージは `textContent` のみで書き込まれ（マークアップは解釈されません）、同一メッセージはクリア後に次フレームで再書き込みされて再読み上げされ、デフォルトで 7 秒後に自動クリアされます（D10）。`announce` は決してフォーカスを移動しません。インタラクティブな内容には実際のコンポーネントを使用してください。既知の制限：一部のスクリーンリーダーは `aria-modal` ダイアログ外に配置されたライブリージョンを無視します（ブラウザテスト計画で手動確認済み）。

### Pointer utilities (`/pointer`)

```ts
import {
  createLongPress,
  isPointerInside,
  isPrimaryPointer,
  onContextMenu,
} from "@zealakit/ui-engine/pointer";

const stopPress = createLongPress(cell, {
  onLongPress: (event) => openMenuAt(event.clientX, event.clientY),
});

const stopMenu = onContextMenu(grid, ({ clientX, clientY, pointerType }) => {
  openMenu({ x: clientX, y: clientY, source: pointerType });
});

stopPress();
stopMenu();
```

`/pointer` はステートレスで、要素ごとにリスナーを追加してクリーンアップ関数を返します。長押し（long press）のデフォルトは 500 ms・移動許容量 10 px で、タッチとペンのみを対象とします。`onContextMenu` はマウスの右クリック、キーボードの ContextMenu キー / Shift+F10（要素中央）、タッチ長押し（iOS Safari）を正規化し、ブラウザ標準メニューを抑止します。

### Keyboard utilities (`/keyboard`)

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];

const roving = createRovingFocus({ container: menu, items: getItems });

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (item) => item.focus(),
});

menu.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) event.preventDefault();
});
```

`createRovingFocus` はタブ移動可能な要素を常に 1 つだけに保ち、矢印キー（向き・RTL 対応）でフォーカスを移動し、ループ、Home/End、無効要素のスキップをサポートします。`createTypeahead` はリスナーを持たない 500 ms のタイプ検索バッファ（各 `keydown` を渡します）で、アクティブ要素の次から検索して循環し、同じ文字の連続入力を切り替え、大文字小文字やアクセント記号（ベトナム語の `đ` を含め `"dau"` で `"Đậu"` に一致）を区別せずにマッチします。スペースは検索を継続しますが、検索を開始することはありません。

両ヘルパーは仮想化コレクション向けの **index mode** も備えており、一部のウィンドウのみがレンダリングされている場合でも利用できます：`createRovingFocus` に `count` + `getItemAt`（および任意の `ensureRendered`）を、あるいは `createTypeahead` に `count` + `getTextAt` を渡します。移動とタイプ検索は論理インデックス上で動作し、フォーカス前に要素をレンダリングし、1 回のキー押下で `count` 件を超えてスキャンすることはありません。2 つのモードは判別共用体（discriminated union）であるため、`items` と `count` の混在はコンパイルエラーになります。

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` は 1 つの入力欄の IME 変換（composition）を追跡します：`composing`、マークされた `data`、および `compositionend` 後のタスク終了まで `true` を保ち Safari の確定 Enter をコマンドとして誤認させない `justEnded(event)` を提供します。`isImeComposing` も再エクスポートされ、すべてのハンドラーが単一の定義（`isComposing || keyCode === 229`）を共有します。

`createActiveDescendant(options)` は `container` に DOM フォーカスを保ったまま `aria-activedescendant` ナビゲーションを駆動し（`E43`）、古い移動をキャンセルする非同期 `ensureRendered`（`E27`）や最短距離のスクロール表示（`E44`）をサポートし、IME 変換を無視します（`E45`）。

`parseShortcut` / `matchShortcut`（`E46`）は、AltGr、デッドキー、IME 変換を除外しつつ、クロスプラットフォーム（`Mod`）かつ非ラテン配列対応（`event.code`）のショートカット一致を提供します。`createSeparatorKeys` / `handleSeparatorKey`（`E47`）は RTL 対応および `aria-value*` 更新付きの WAI-ARIA Window Splitter キーボード操作を実装します。

### Positioning (`/position`)

```ts
import { autoUpdate, computePosition } from "@zealakit/ui-engine/position";

const update = () => {
  const { x, y, placement } = computePosition(trigger, panel, {
    placement: "bottom-start",
    offset: 8,
    flip: true,
    shift: true,
  });
  panel.style.transform = `translate(${x}px, ${y}px)`;
  panel.dataset.side = placement.split("-")[0];
};

const stop = autoUpdate(trigger, panel, update);
stop();
```

`computePosition` は同期的（D19）であり、`x`、`y`、最終的な `placement`、`strategy`、計測された `rects`、適用された `shift` を返します。配置は RTL 対応の 12 種類の floating-ui 値、オプションは `offset`（`number | { mainAxis, crossAxis, alignmentAxis }`）、`flip`、`shift`、`padding`、`boundary`、`strategy` です。ミドルウェア配列はありません：

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | `result.rects` と `result.shift` から算出（D11） |

`autoUpdate` はインスタンス単位のリスナーとオブザーバを管理し（D20）、更新を 1 フレームに 1 回へ集約してクリーンアップ時にすべて解除します。エンジン独自のパリティハーネスにより、Chromium、Firefox、WebKit 上で `@floating-ui/dom` との一致を検証しています。

### Floating (`/floating`)

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: trigger,
  floating: () => panel,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [trigger],
  onOpenChange: (open) => {
    panel.hidden = !open;
  },
});

floating.open();
```

`createFloating` は位置決め、`autoUpdate`、ポータル先の解決（`resolvePortalTarget`）、レイヤーの閉じる制御、任意のフォーカストラップを 1 つのハンドル（`open()`、`close()`、`setOptions()`、`destroy()`）にまとめます。モーダルダイアログ内で開くポップオーバーが `inert` な先祖要素の外に出るよう `portal: "auto"` を使用してください。

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` は要素の有限な CSS/WAAPI アニメーションが完了したときに解決します：何もアニメーションしていない場合は即座に（E32）、終了しないアニメーションの場合は安全用の `timeout` 経過後にのみ解決します（E33）。`createPresence` はこれを `exit()`、`cancel()`（キャンセル後は完了しない、E34）、`destroy()` でラップします。デフォルトのタイムアウトは 1000 ms で、notice は長めのトースト用に 10000 ms を渡します。`prefers-reduced-motion` の扱いはパッケージ側の判断に委ねられ、presence は実際に動作しているものを待機し、パッケージがアニメーションを除去した場合は即座に解決します（E36）。`/presence` はコンポーネント間で共有されるタイミング型（`AnimationTimingFunction`、`AnimationEasing`、`AnimationTiming`、`ResolvedAnimationTiming`）もエクスポートします（型のみであり、各コンポーネントが独自のデフォルト値を保持します、E37）。

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` はポインターキャプチャを取得する前のしきい値でページ全体のジェスチャーを取得し（E23）、外部の `data-zealakit-gesture-handle` 所有者を尊重し（E25）、ネイティブ `dragstart`（E26）や一時レイヤー経由の Escape でキャンセルし、インタラクションロックを取得し、移動と任意の `createAutoScroll` 更新を 1 つの `requestAnimationFrame` ループにまとめ（NP9）、直後の `click` を抑制します。`clampPoint`、`snapToStep`、`snapToGrid`、`getDropZone` もエクスポートします。

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` は HTML を DOM にパースすることなく生の `files`、`text`、`html`、`uriList`（`parseUriList`）、カスタム MIME 値を抽出し（`E49`、`NS8`）、`isSafeUrlScheme` は難読化された `javascript:`、`vbscript:`、および画像以外の `data:` URL をブロックします（`E50`、`NS9`）。

## Server rendering

パッケージのインポートには副作用がありません：API が呼ばれるまで `window`、`document`、リスナー、タイマーには一切触れません。ページ状態は遅延生成され、アイドル中は DOM 参照を保持しません。

`createId` はページ単位のカウンタを使用するため、サーバーとクライアントで同じ値になることは**保証しません**。SSR ではマークアップにフレームワーク側の仕組み（例：React の `useId`）を使用し、`createId` はクライアント専用またはバニラ JS コード用としてください。

## Browser support

Baseline「widely available」。リリースマトリクスでは Chromium、Firefox、WebKit での実ブラウザテストと、`happy-dom` を用いた Node 上のユニットテストを実行しています。詳細は `docs/specs/` と CI ワークフローを参照してください。

## Security

- `innerHTML`、`outerHTML`、`insertAdjacentHTML` は一切使用せず、コンテンツはノードと `textContent` で書き込みます。
- `eval`、`new Function`、`<style>` 要素の注入、`setAttribute("style")` は一切使用しません。スタイルは CSSOM（`element.style.setProperty`）で書き込むため、厳格な CSP でも `unsafe-inline` は不要で、Trusted Types にも影響しません。
- `globalThis` には機密情報を一切保存しません：ページ上のすべてのスクリプトが `Symbol.for` キーを読み取ることができます。

## Size

`pnpm size` で計測したエントリごとの縮小後バイト数（gzip/brotli 含む）。サイズは報告のみであり、リリースをブロックすることはありません。

| Entry | Minified (bytes) | gzip (bytes) | brotli (bytes) |
| --- | ---: | ---: | ---: |
| `createId` | 878 | 497 | 433 |
| `createLayer` | 7,419 | 2,748 | 2,481 |
| `createFocusScope` | 12,575 | 4,154 | 3,746 |
| `createScrollLock` | 2,183 | 966 | 851 |
| `announce` | 2,568 | 1,115 | 991 |
| full root entry | 20,316 | 6,488 | 5,845 |

## License

MIT
