# @zealakit/ui-engine — 技術仕様書

Nov 23, 2026 · @nqhed

## 1. 概要

`@zealakit/ui-engine` は Zealakit headless エコシステムのレイヤー 0 である：ページごとに単一のランタイムとして、すべてのパッケージのためにフローティングレイヤー、focus、アナウンスを調整する。このドキュメントは **目標設計（target design）** であり、既存コードの説明ではない。`overlay-core` からコピーされたコードは未検証であるため、実装時には本仕様書に合わせてコードを修正する必要があり、その逆ではない。

設計原則：

1. **小さく安定した Kernel。** Kernel はパッケージ間のプロトコルである。Kernel の各エクスポートは長期的なコミットメントである。
2. **2つ以上のパッケージが同じセマンティクスを使う場合のみ抽出する。** 「一式揃えるため」にユーティリティを追加しない。lodash 風の汎用関数を含めない。
3. **Zero-dependency、framework-agnostic、SSR-safe。** `dependencies` なし；React/Vue/Svelte をインポートしない；インポート時に `window`/`document` に触れない。
4. **利用側パッケージについて何も知らない。** Engine はいかなる `@zealakit/*` パッケージもインポートせず、「popover」「select」「grid」といった概念を持たない。
5. **ページ単位のシングルトン。** 同一ページ上に複数の engine コピーや複数フレームワークがあっても、1つの状態を共有する（セクション 3）。

1.0 のスコープ：

| コンポーネント | 層 | 1.0.0-beta.1 に含むか | 1.0.0 に含むか |
| --- | --- | --- | --- |
| ページ全体状態プロトコル | Kernel | はい | はい |
| Layer stack & dismissal | Kernel | はい | はい |
| Focus scope | Kernel | はい | はい |
| Scroll lock | Kernel | はい | はい |
| Id | Kernel | はい | はい |
| Announcer | Kernel | いいえ | はい |
| `/pointer`, `/keyboard`, /position | Utility | いいえ | はい |
| `/p``resence`, `/store` | Utility | いいえ | 1.0 以降、需要に応じて |

## 2. リポジトリ & パッケージ構成

`zealakit` は GitHub および npm 上の org である。各パッケージは org 内の独立したリポジトリであり、`ui-engine` も独立したリポジトリである。モノレポは使用しない。

### 2.1. org 内のリポジトリ

```
github.com/zealakit/
├── ui-engine      → npm: @zealakit/ui-engine
├── overlay        → npm: @zealakit/overlay-core, -react, -vue, -svelte, -vanilla
├── omniselect     → npm: @zealakit/omniselect-*
├── chrono         → npm: @zealakit/chrono-*
├── datagrid       → npm: @zealakit/datagrid-*
├── notice         → npm: @zealakit/notice-*
├── disclosure     → npm: @zealakit/disclosure-*
└── pattern-input  → npm: @zealakit/pattern-input-*
```

パッケージリポジトリは ui-engine のコードを含まない。他のライブラリと同様に npm から ui-engine を取得する。

### 2.2. ui-engine をどこに宣言するか

| 場所 | 宣言先 | 理由 |
| --- | --- | --- |
| engine を使うパッケージリポジトリ（overlay, omniselect...） | `devDependencies` | リポジトリ内でのビルドとテストのため |
| パッケージリポジトリの同じパッケージ | `peerDependencies` (`^1`) | ユーザーアプリに engine が必要であることを伝えるが、独自に別バージョンをインストールしないため |
| ユーザーのアプリ | `dependencies` | アプリ全体に engine を1つだけインストールし、すべての Zealakit パッケージがそれを共有するため |

engine を使わないパッケージは何も宣言しない。どのパッケージも engine を `dependencies` に置いたり、自身の `dist` にバンドルしたりしてはならない。

**`/internal` 使用時の peer 範囲（D36, X23）：** 公開エントリーのみを使うパッケージは peer に `^1.0.0-beta.1` を宣言する。`@zealakit/ui-engine/internal` をインポートするパッケージは peer に `~<minor>`（beta 期間中は **厳密に** `1.0.0-beta.1`）を宣言する。`/internal` は minor でのみ変更され、patch では決して変更されないためである。これにより、アプリが勝手に engine の minor バージョンを引き上げて公開済みパッケージ配下のコーディネーターを変更してしまうことを防げる。

`@zealakit/overlay-react` の `package.json` 例：

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

ユーザーのアプリ：

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

engine とパッケージを同時に開発する際、パッケージリポジトリは `pnpm link` で一時的にローカルの engine を参照し、リリース前に必ず npm 上のバージョンに戻さなければならない。

### 2.3. ui-engine リポジトリ構成

```
ui-engine/
├── src/
│   ├── index.ts         # ルートエントリー：kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — 公開エクスポートしない
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # 共有型：Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

engine の `package.json`：

```json
{
  "name": "@zealakit/ui-engine",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./pointer": { "types": "./dist/pointer/index.d.ts", "import": "./dist/pointer/index.js" },
    "./keyboard": { "types": "./dist/keyboard/index.d.ts", "import": "./dist/keyboard/index.js" },
    "./position": { "types": "./dist/position/index.d.ts", "import": "./dist/position/index.js" },
    "./package.json": "./package.json"
  }
}
```

ルール：

- Engine は `dependencies` を持たない。このフィールドが空でない場合 CI は失敗する。
- `exports` にあるもののみが公開 API である。`@zealakit/ui-engine/dist/layer/manager.js` のような深いインポートを禁止する。
- `internal/` は決して `exports` に現れない。唯一の例外（D36）：subpath `./internal` は薄いディレクトリ `src/internal-api/` を指し、許可リスト上のページ全体コーディネーター（ドラッグ、F6 フォーカスリージョン）のみをエクスポートし、`@internal` を付与し、ルートバレルや公開ドキュメントには含めず、SemVer の保証もしない。`src/internal/` ディレクトリ自体は引き続き決してエクスポートされない。
- `types/` と `internal/` を除き、subpath 同士は互いにインポートしない。

## 3. ページ全体状態プロトコル

すべての共有状態はバージョン付きの `Symbol.for` キーの下で `globalThis` 上に置かれる。これにより、2つの engine コピー（重複インストール、または2つのマイクロフロントエンドにバンドルされた場合）でも同じ layer stack を共有できる。

```ts
// internal/global-state.ts
const PROTOCOL = 1;

export function getGlobalState<T>(name: StateName, create: () => T): T {
  const key = Symbol.for(`@zealakit/ui-engine/v${PROTOCOL}/${name}`);
  const store = globalThis as Record<symbol, unknown>;
  return (store[key] ??= create()) as T;
}

type StateName =
  | "layers"
  | "focus-scopes"
  | "scroll-lock"
  | "ids"
  | "announcer"
  | "listeners"
  | "gestures"
  | "regions";
```

ルール：

1. **閉じた名前リスト。** `StateName` は固定の union である。新しい名前の追加は minor で許可される；名前の変更や削除には `PROTOCOL` を増やす必要がある。
2. **状態構造はプロトコルの一部。** 同じ `v1` を持つ古い engine と新しい engine は互いの状態を読み取る。任意（optional）フィールドの **追加** のみ許可される；型の変更、意味の変更、フィールドの削除は禁止。
3. **`PROTOCOL` の増加は engine のメジャーバージョンとのみ連動する。** その際、`v1` と `v2` は並行して存在し、互いを認識しない。リリースノートにこれを明記しなければならない。
4. **遅延作成かつ SSR-safe。** 状態は初回使用時にのみ作成される。サーバー上では、各リクエストが `globalThis` に DOM 状態を書き込んではならない（layer, focus は `document` がある時にのみ作成される）。
5. **リスナーハブ。** Kernel はページ全体で `document` 上に `keydown` リスナーを1つ、`pointerdown`（capture）リスナーを1つだけアタッチし、`listeners` に保存する。登録されたレイヤーがなくなったらリスナーを解除する。
6. **重複バージョンの検出。** `layers` 状態にはそれを作成した engine のバージョンが記録される。dev モードで異なる2つのバージョンが同時に使われていることを検出した場合、1回だけ警告を出力する。

## 4. Kernel: Layer stack & dismissal

ページ上のすべてのフローティングレイヤー（popover, menu, dialog, グリッドの編集中セル, エディタのツールバー）は **1つの** stack に登録される。どのレイヤーが Esc や外側クリックを受け取るかは stack のみが決定する；コンポーネントはこれらのイベントを独自にリッスンしない。

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // レイヤーに属する領域
  parent?: LayerHandle | null;       // 論理的な親（レイヤーが親の DOM 外にポータルされた場合に使用）
  inside?: ElementSource[];          // 「内側」と見なす他の領域（例：トリガーボタン）
  modal?: boolean;                   // デフォルト false；true = 外側クリックが下位レイヤーへ抜けるのを遮断（背景 inert は overlay が担当）
  dismiss?: {
    escapeKey?: boolean | "ignore";             // デフォルト true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // デフォルト true
    focusOutside?: boolean;          // デフォルト false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = 最下位レイヤー
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // レイヤーが閉じる時またはアンマウント時に呼ぶ
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

セマンティクス：

1. **順序。** 後から登録されたレイヤーが上になる。`parent` は親子関係と「内側」領域を知るためだけに使われ、順序は変えない。
2. **レイヤーの内側領域** = `element` + `inside` + すべてのサブレイヤーの内側領域（ポータルされた子レイヤーを含む）。
3. **Esc。** 最上位レイヤーのみが受け取る。そのレイヤーが `escapeKey: false` の場合、イベントは飲み込まれどのレイヤーも閉じない（E1）。そのレイヤーが `escapeKey: "ignore"` の場合、そのレイヤーはスキップされ Esc はその下のレイヤーへ進む（E15）。`event.defaultPrevented` または `event.isComposing`（IME 入力中）の場合は無視する。
4. **外側クリック。** 最上位レイヤーから下へ向かって辿る。クリック位置が内側領域の外にある各レイヤーは `outside-press` を受け取る。クリック位置を含む最初のレイヤー、または `modal` レイヤーで停止する。結果：ページの空白領域をクリックするとメニュー連鎖全体が閉じ、親レイヤーをクリックすると子レイヤーのみが閉じる。`outsidePress: false` のレイヤーは停止点にならずスキップされるため、その下のレイヤーも閉じることができる（E16）。
5. **閉じる決定はコンポーネントに属する。** Engine は `onDismiss` を呼ぶだけである。コンポーネント自身が状態を変更し `release()` を呼ぶ。コンポーネントが閉じなければ、レイヤーは stack に残る。
6. **連鎖クローズ。** 親レイヤーが `release()` すると、開いているすべての子レイヤーが最も深いものから順に `parent-dismissed` を受け取る。
7. **リスニングのタイミング。** `pointerdown` は `document` の capture フェーズ；`keydown` は内部コンポーネント（例：input 要素）が先に `preventDefault` できるよう bubble フェーズとする。

&#91;embedded content: dismissal フロー · Esc と外側クリック&#93;

Esc は一度に1つより多くのレイヤーを閉じることは決してない。外側クリックは複数のレイヤーを閉じることができるが、クリック位置を含むレイヤーまたは modal レイヤーで直ちに停止する。

### 非 modal レイヤーと並列オーバーレイ

modal レイヤーのデフォルトは他のすべてを遮断することである：focus はトラップされ、外側クリックは通り抜けず、背景は inert になる。一部のオーバーレイはページと共存する必要がある（ピン留めパネル、チャットバブル、ボタン付き toast）：開いたまま外側との対話を許可し、手動ボタンで閉じる。これはデフォルトではない；開発者が以下の独立したオプションで選択する。

| オプション | デフォルト | 並列オーバーレイ |
| --- | --- | --- |
| modal | popover は false、dialog は true | false |
| 背景 inert（overlay が担当、engine 外） | modal に従う | 適用なし |
| focus scope の trap | false、dialog は有効 | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore"（または Esc で閉じたい場合は true） |

並列オーバーレイが他のレイヤーを壊さないための3つのルール：

- `escapeKey: false` は引き続き E1 である（進行中の作業があるため Esc を飲み込む）。「Esc はこのレイヤーに関係ない」としたい場合は `"ignore"` を使う。
- `outsidePress: false` は外側クリック走査時の停止点にならないことを意味するため、その下の popover は外側クリックで引き続き閉じる。
- 並列オーバーレイの上に modal が開かれた場合、そのレイヤーもロックされる（inert はすべての兄弟要素に適用される）。modal が開いている間に開かれる並列オーバーレイは modal のツリー内に配置されなければならず、そうでなければ周囲がロックされている間に操作可能なままになってしまう（E17）。

## 5. Kernel: Focus scope

Focus scope は操作中の領域内に focus を保ち、閉じた時に正しい場所へ focus を戻す。各 scope もページ全体で1つの stack を形成し、layer stack とは独立しているが、レイヤーと関連付けることもできる。

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab で内側を循環；デフォルト false
  initialFocus?: ElementSource | "first" | "container" | "none"; // デフォルト "first"
  returnFocus?: boolean | ElementSource;            // デフォルト true：activate 時に focus があった要素
  layer?: LayerHandle;                              // focus が scope を出た -> 有効ならレイヤーが "focus-outside" を受け取る
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// ステートレスなユーティリティ
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// 直近の入力方式（focus-visible 用）
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

セマンティクス：

1. **Stack。** activate されたばかりの scope が最上位になり、その下の scope を一時停止する。最上位の scope のみが trap される。deactivate すると直下の scope が復元される。
2. **focus の返却。** activate 時に要素が保存される。deactivate 時にその要素がまだ DOM 内にありフォーカス可能であればそこへ focus を戻す；そうでなければセクション 8 のフォールバックルールに従う。
3. **ユーザーが既に移動していた場合は focus を奪わない。** deactivate 時に focus が scope 外の別要素（例：ユーザーが別の input をクリックした）にある場合、focus を戻さない。
4. **Trap。** 最後の要素での Tab は最初の要素へ戻り、逆も同様。フォーカス可能な要素がない場合は `container` に focus を維持する（`container` には `tabindex="-1"` が必要）。
5. **Modality。** `keydown`（keyboard）、`pointerdown`（pointer）、および先行イベントのない focus（virtual、例：スクリーンリーダー）から更新される。セクション 3 のリスナーハブを共有する。

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // アンロック関数を返す
```

- ページ全体の参照カウント：最初のロックでのみスタイルを変更し、最後のアンロックでのみ復元する。ネストされた2つの dialog で子 dialog が閉じた時にページが再びスクロール可能になることはない。
- `document.documentElement` の元の `overflow` と `padding-right` の値を正確に保存・復元する；ページがガタつかないようスクロールバーの幅を補正する。
- アンロック関数を2回呼んでもカウントが負にならないようにする。

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- ページ全体のカウンターであり、すべてのパッケージで共有されるため、フレームワークを混在させても ID が重複することはない。
- サーバーとクライアント間の一致は保証しない。SSR が必要な場合、アダプターはフレームワーク独自の仕組み（例：React の `useId`）を使用し、`createId` はクライアントまたは vanilla でのみ使用する。

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- ページ全体に1組の live region（`polite` と `assertive`）を持ち、初回の `announce` 呼び出し時に遅延作成され、CSS visually-hidden で非表示にし、`document.body` に追加される。
- 前回と全く同じメッセージでも再読み上げされなければならない：内容をクリアし、次フレームで再書き込みする。
- `announce` は focus を奪ってはならない。対話が必要なコンテンツ（ボタン付き toast など、それはコンポーネントの役割）には使用しない。

## 7. Utilities

Utilities はページ全体の状態を保持せず、kernel より速く変更できる。各 subpath は2つ以上のパッケージが必要とした場合にのみ追加される。

| Subpath | 予定 API | 必要なパッケージ | マイルストーン |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — 右クリックとタッチ長押しを標準化 | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)`（矢印、Home/End、wrap、orientation、RTL）、`createActiveDescendant(opts)`（DOM focus を奪わずに `aria-activedescendant` を移動、非同期 `ensureRendered` + `scrollIntoView: "nearest"`）、`createTypeahead(opts)`（素早い入力で検索、タイムアウト後にリセット）、`createCompositionGuard(el, { onEnd })`（1つの input の変換状態：`composing`, `data`, `justEnded(event)`, `destroy()`）、`parseShortcut` / `matchShortcut`（クロスプラットフォームの `Mod` ショートカット、`code` フォールバック、AltGr/Dead/IME ブロック）、`createSeparatorKeys` / `handleSeparatorKey`（APG 準拠の Window Splitter）。`createRovingFocus` と `createTypeahead` は仮想化コレクション用の **index mode** を持つ：roving は `{ count, getItemAt, ensureRendered? }`、typeahead は `{ count, getTextAt, onMatch(item \| null, index) }`；2つのモードのうち1つのみを渡す（union、`exactOptionalPropertyTypes` により混在を拒否） | omniselect, overlay menu, disclosure, chrono, treeview（仮想化）, quill（mention menu） | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — `@floating-ui/dom` の代替。`autoUpdate` は scroll/resize のために virtual reference の `contextElement` を追跡し、visual viewport の `scroll` もリッスンする（A.1, D11） | overlay, omniselect, chrono-picker, quill toolbar | 1.0（overlay が @floating-ui/dom を外すために必須） |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` および `waitForExit(el, { timeout?, subtree? })`；DOM から削除する前に animation/transition の終了を待機、安全タイムアウト付き、加えて animation timing 型（E37）。X14 に従い **beta.1 でビルド済み**（2026-11-24 ユーザー承認済み） | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`、および `claimGesture` / `acquireInteractionLock` の再エクスポート | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme`（DOM HTML パースを行わない生の `DataTransfer` 抽出 + URL スキーム検証） | datagrid, quill, pattern-input | 1.0 |
| `/store` | `get`, `set`, `subscribe` を備えた `createStore(initial)` | 各 `*-core` | 1.0 以降、パッケージ間でセマンティクスを統一できた場合のみ |

engine に属さないもの：datagrid のグリッドナビゲーション、chrono のドラッグエンジン、pattern-input のレキサー、およびブラウザインタラクションに無関係なあらゆる汎用関数。

## 8. エッジケースの挙動ルール

以下の状況はパッケージ間で処理がずれやすい箇所である。各行は提案であり、確定するとその行は必須テストケース（セクション 9）となる。

| # | 状況 | 提案ルール |
| --- | --- | --- |
| E1 | 最上位レイヤーが `escapeKey: false` | Esc は飲み込まれ、どのレイヤーも閉じず、下位レイヤーへ伝播しない（確定済み） |
| E2 | IME 入力中（ベトナム語、日本語）の Esc | `isComposing` または `keyCode === 229` の場合は無視する |
| E3 | レイヤー内の input が独自に Esc を処理する（例：検索ボックスのクリア） | input が `preventDefault` を呼ぶ；engine は prevent されたイベントを無視する |
| E4 | 開いているレイヤー自身のトリガーをクリック | トリガーが `inside` に含まれていれば外側クリックと見なさない；コンポーネントが自分でトグルする。閉じた直後にすぐ開くバグを防ぐ |
| E5 | 外側クリックだが右クリックまたは中クリック | 主ボタン（`button === 0`）またはタッチのみを外側クリックと見なす。レイヤー外での右クリックは新しいメニューを開く；新しいメニューが自身のレイヤーを登録し、古いメニューは `parent-dismissed` 経由またはコンポーネントによって閉じる |
| E6 | レイヤー内で押し始め、ドラッグして外で離す（テキスト選択） | 閉じない：`pointerdown` の位置のみを判定する |
| E7 | ページのスクロールバーをクリック | クリック位置が `documentElement` の `clientWidth`/`clientHeight` の外にある場合は閉じない |
| E8 | 別オリジンの iframe をクリック | `pointerdown` を受け取れない。`focusOutside: true` のレイヤーのみ（blur 経由で）閉じる |
| E9 | focus を戻すべき要素が DOM から削除済み | 順に試行：直下の scope の `container`、親レイヤーの `container`、`document.body`。エラーを投げない |
| E10 | レイヤーが `release()` を呼ばずにアンマウントされた | イベント処理時、engine は `isConnected` でなくなった `element` を持つレイヤーを自動削除し、dev で警告を出す |
| E11 | 同じフレーム内で2つのレイヤーが登録された | DOM 順ではなく `createLayer` の呼び出し順で並べる |
| E12 | 子レイヤーが `body` へポータルされた | `parent` により親の内側と見なされる。子をクリックしても親は閉じない |
| E13 | datagrid の編集中セルは浮いていないが「レイヤー」である | 許可される：Esc で抜けられるすべての状態はレイヤーを登録する。これが3層 Esc シナリオを機能させる条件である |
| E14 | バージョンが異なるが同じ `v1` の2つの engine コピー | 状態を共有する；dev で警告を出す（セクション 3） |
| E15 | 最上位レイヤーが `escapeKey: "ignore"`（並列オーバーレイ） | Esc 判定時にそのレイヤーはスキップされ、Esc は次に Esc を受け取るレイヤーへ下りる。E1 との違い：飲み込まない |
| E16 | 最上位レイヤーが `outsidePress: false` | 外側クリック走査時にスキップされ、停止点にならない；クリック位置がその領域外であれば下位レイヤーは引き続き outside-press を受け取る |
| E18 | 1回の `pointermove` で2箇所が同時に移動閾値を超えた | 先に実行されたリスナーが勝つ（§13.3）；もう一方は `null` を受け取り、ドラッグを開始してはならない（確定済み） |
| E19 | ドラッグ中に gesture 所有者の要素が `release()` なしで削除された | §13.6 に従ってクリーンアップされる；次の claim は成功し、dev で1回警告を出す（確定済み） |
| E20 | focus が別オリジンの iframe 内にある時の F6 | 親ページはキーを受け取れないため何も起きない；ワークアラウンドなし（確定済み） |
| E21 | region の要素が `release()` なしで削除された | 次の F6、`getOwningRegion` または `update()` 時にクリーンアップされ、dev で1回警告を出す（E10 形式、確定済み）；一度もマウントされていないリージョンはクリーンアップしない（ポータルや遅延レンダリング待ち） |
| E17 | modal レイヤーがある時に並列オーバーレイが開かれた | modal のツリー内に配置する（または inert リストから除外する）必要がある；そうでなければ背景ロック中に操作可能なままになる。並列オーバーレイの上に modal が開かれた場合はそれもロックされる |
| E22 | Shadow root 内のフォーカスリージョン、および Shadow host 間の F6 順序 | 所有者と F6 順序は **composed ツリー** に従う。Shadow root 内のターゲットは、その要素がターゲットの host チェーンを含む最も内側のリージョンに属する。異なる2つの Shadow tree にある2つのリージョンは、それらが共有する最も外側の host で並べ、次にその host 内での位置で並べる（確定済み） |
| E23 | gesture を claim する前の `setPointerCapture` | `claimGesture` が成功した **後** にのみキャプチャする。先にキャプチャするセッションは後続のすべての `pointermove` を自身にリターゲットするため、内側要素が閾値に気づけず §13.3 を破壊する（確定済み） |
| E24 | 移動閾値を検出する場所 | **gesture 自身の要素**（bubble フェーズ）または capture target 上でリッスンし、決して `window`/`document` 上では行わない。`window` はキャンセル信号としての `blur` にのみ使用できる（確定済み） |
| E25 | ネストされた gesture におけるハンドルの優先順位 | `data-zealakit-gesture-handle="<owner>"` を持つ要素は `<owner>` という名前のコンポーネントに属する。セッションは、`composedPath()` が自身のルートより **先に** 別 owner のハンドルに遭遇した `pointerdown` を無視する。これによりダッシュボードのタイトルバーやペインのセパレーターが内部コンテンツに勝つ（確定済み） |
| E26 | ブラウザのネイティブドラッグがポインターセッションに割り込む | ポインタードラッグハンドルは自身と内部の画像に `draggable="false"` を設定する。セッション中にネイティブの `dragstart` が発生した場合、理由 `"native-drag"` でセッションをキャンセルする（確定済み） |
| E27 | 前回の `ensureRendered` が完了する前に新しい移動が到着 | 新しい方が勝つ：前回の保留中フォーカスはキャンセルされ、レンダリング後に最新のインデックスのみがフォーカスされる（確定済み） |
| E28 | コレクションの `count` がアクティブなインデックスより下に減少 | アクティブインデックスは最後の有効なアイテムにクランプされる；`count === 0` ならアクティブインデックスはなし（`-1`）（確定済み） |
| E32 | 要素にアニメーションがない場合の `waitForExit` | タイムアウトを待たず、同一タスク内で即座に resolve する（確定済み） |
| E33 | 無限ループアニメーション（`iteration-count: infinite`）時の `waitForExit` | 無限アニメーションは無視される（有限の `endTime` がないため）；安全タイムアウトのみが resolve する（確定済み） |
| E34 | exit 待機中の `createPresence` における `cancel()` | `onExitComplete` は呼ばれない；次の `exit()` は最初からやり直す（確定済み） |
| E35 | exit 待機中に要素が DOM から削除された | 安全タイムアウトが resolve する；`onExitComplete` は厳密に1回実行される。要素が切断された後はレイアウトを読み取らない（確定済み） |
| E36 | `prefers-reduced-motion: reduce` | Presence は自身の挙動を変えない：パッケージがアニメーション（通常は省略）を決定し、presence は実行中のものを待つだけである。アニメーションが即座に終われば即座に resolve する（E32）（確定済み） |
| E37 | コンポーネント間で共有されるアニメーションタイミング型 | `/presence` は `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming` を型のみとしてエクスポートする（ランタイムコードなし）。各コンポーネントが独自のデフォルトを設定し、独自のフィールドで拡張する |
| E30 | `compositionend` 直後に届くキー（Safari は確定 Enter の `keydown` より前に `compositionend` を送る） | `justEnded(event)` は **現在のタスク** の残り時間 `true` を返し、次のタスクで自動クリアされる。利用側は `composing` または `justEnded` が真のときそのキーを無視する（確定済み） |
| E31 | 複数箇所で「IME 入力中」の定義が必要 | `isImeComposing(event)`（`isComposing \|\| keyCode === 229`）に唯一の定義を置き、Escape（E2）、typeahead、`createCompositionGuard` で使用する；他で同じ比較を書き直さない（確定済み） |
| E29 | index mode での Typeahead | `activeIndex + 1` から検索し、1周だけラップし、1キーにつき `count` アイテムを超えてスキャンしない；要素がまだレンダリングされていない可能性があるため `onMatch` は `item === null` を受け取る。アクティブアイテムが未レンダリングの時、roving は Tab で戻れるようコンテナに `tabindex="0"` を維持する（確定済み） |
| E38 | 純粋なドラッグヘルパー（`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`） | DOM なしの Node/SSR で動作し、負の座標と RTL を決定論的に処理する |
| E39 | `getDropZone` の分割 | `"before"` / `"after"`（`inside: false` のとき 50/50）または `"before"` / `"inside"` / `"after"`（`inside: true` のとき中央が `insideRatio`、デフォルト `0.5`）に分割し、RTL の水平軸では `"before"` / `"after"` を反転する |
| E40 | `createAutoScroll` のステートレスなフレーム挙動 | 独自の `requestAnimationFrame` ループを開始しない（`NP9`）；最も近いスクロール可能な祖先または明示的コンテナを端からの距離に応じてスクロールし、`stop()` で停止する |
| E41 | スケール補正されたドラッグデルタとクリック抑制 | ポインターデルタを `element` の CSS transform スケールで割り、完了したドラッグ後の後続 `click` を抑制する |
| E42 | ドラッグのキャンセル契機 | `pointercancel`, `lostpointercapture`, `window` の `blur`, 一時レイヤー上の Escape、ネイティブ `dragstart`（E26）、または要素の切断によりセッションをキャンセルし、claim/lock/layer を解放して `onCancel(reason)` を1回呼ぶ |
| E43 | `createActiveDescendant` は DOM focus をコンテナに維持する | アクティブインデックスを移動すると `container.setAttribute("aria-activedescendant", id)` を更新し、クリア時（`index === -1`）に削除するが、`document.activeElement` は `container` に留まる |
| E44 | `createActiveDescendant` の scroll-into-view | DOM focus を奪わずに `getItemAt(index)` を `block: "nearest"` / `inline: "nearest"` でビュー内にスクロールし、`scrollIntoView: false` を尊重する |
| E45 | `createActiveDescendant` の IME 変換ガード | アクティブな IME 変換中（`isImeComposing(event)`）のキーは `aria-activedescendant` を変更せずに無視される |
| E46 | レイアウト横断の `matchShortcut` | 文字は大文字小文字を区別せず一致させ、非ラテンレイアウトの数字/記号では `event.code` にフォールバックし、`Mod` を macOS では `metaKey` それ以外では `ctrlKey` にマップし、Windows/Linux の `AltGr`、デッドキー、`isImeComposing(event)` を無視する |
| E47 | `createSeparatorKeys` の APG Window Splitter | `ArrowUp`/`ArrowDown`（`horizontal`）または RTL 反転付きの `ArrowLeft`/`ArrowRight`（`vertical`）、`Shift+Arrow`（`largeStep`）、`Home`/`End`、任意の `Enter` トグルを処理し、`aria-valuenow`/`aria-valuemin`/`aria-valuemax` を更新し、IME を無視し、処理した場合のみ prevent default する |
| E48 | `createModalBackground` の参照カウント付き inert マネージャー | 非除外のトップレベル `document.body` 兄弟要素に `inert` と `aria-hidden="true"` を設定し、live region（`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`）、非視覚タグ（`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`）、および任意の `exempt` 要素を除外する；ネストされたモーダルは境界をスタックし、元の属性をきれいに復元する（冪等な解放） |
| E49 | `readDataTransfer` の生ペイロード抽出 | `DataTransfer` から `{ files, text, html, uriList, custom, truncated }` を返し（`files` と `items` の `getAsFile()` を重複排除）、text/html を `maxTextLength`（デフォルト 10 MB）で制限し、DOM 内で HTML をパースしない（`NS8`） |
| E50 | `isSafeUrlScheme` の URL 検証 | ASCII 空白/制御文字を除去し、HTML エンティティとパーセントエンコーディングを1回デコードし、`http`/`https`/`mailto`/`tel`/相対パス/`#hash` を許可し、`allowDataImage: true` の場合のみ `data:image/(png\|jpeg\|gif\|webp)` を許可し、`javascript:`/`vbscript:`/`data:text/html` を拒否する（`NS9`） |

## 9. 必須テスト

テストはこの仕様書の生きたドキュメントである：セクション 4, 5, 6 の各ルールおよびセクション 8 の確定済み各行には、同じコードを持つテストが少なくとも1つ存在する。

| 層 | ツール | 範囲 |
| --- | --- | --- |
| Unit | `node:test` + happy-dom（overlay-core と同様） | Layer stack, focus scope, scroll lock, id, announcer, global-state；E1–E14 の各行 |
| 実ブラウザ | Playwright：Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), スクロールバー (E7), iframe (E8) — happy-dom が正しくエミュレートできないもの |
| プロトコル | Unit | 別々にロードされた2つの engine コピー（2つのモジュールインスタンス）が同じ stack を共有すること；`v1` と `v2` が互いを認識しないこと |
| SSR | DOM なしの Node | すべてのエントリーのインポートがエラーを投げず、`globalThis` に何も書き込まないこと |
| Package | CI スクリプト | `dependencies` が空；`exports` が `src/internal/` を露出しないこと（D36 による `./internal` → `src/internal-api/` のみ）；各エントリーのサイズ予算；未使用エクスポートなし（knip） |
| Tree-shake | esbuild によるテストバンドル | `createId` のみをインポートした場合、バンドルに layer や focus が含まれないこと |

統合シナリオ（実パッケージに依存せず、ダミーコンポーネントを使って engine リポジトリ内で実行）：

1. 3層ネスト（editor → 編集中セル → dropdown）：3回の Esc で正しい順序で閉じ、毎回復元先の focus へ戻ること。
2. 中間レイヤーをクリックすると最上位レイヤーのみ閉じ、空白領域をクリックすると3つすべて閉じること。
3. modal dialog の中に modal dialog をネスト：外側の dialog が閉じるまで scroll lock が維持され、内側の dialog が開いている間は Tab が外側の dialog に抜けないこと。

## 10. 品質要件

各要件には CI で自動ブロックするための具体的な検証方法がある。「提案」と記された数値は最初のクリーンビルドを計測した後に確定する。

### 10.1. Security

| コード | 要件 | 検証方法 |
| --- | --- | --- |
| S1 | `innerHTML`, `outerHTML`, `insertAdjacentHTML` を使用しない。Announcer は `textContent` のみで書き込む（アプリがユーザー入力を通知に入れた際の XSS 対策） | lint でこれらの API を禁止 |
| S2 | `eval`, `new Function`, `<style>` タグの挿入禁止。スタイルは `setAttribute('style')` ではなく CSSOM（`el.style.overflow = ...`）経由でのみ設定する。これにより engine は厳格な CSP（`unsafe-inline` 不要）と Trusted Types 下で動作できる | 厳格な CSP ヘッダー下での E2E テスト |
| S3 | `globalThis` 上の状態には `Map` または `Object.create(null)` を使用する。他の engine コピーが書いた状態を読む際は使用前に構造を検証する。ページ上のすべてのスクリプトが `Symbol.for` を読めるため、機密データを保存しない | 不正な構造を書き込んだ状態に対する単体テスト |
| S4 | サプライチェーン：zero dependency、`postinstall` スクリプトなし、GitHub Actions から `--provenance` 付きで公開、npm org の 2FA 有効化 | CI で `package.json` を検査；org 設定 |

### 10.2. Performance

| コード | 要件 | 検証方法 |
| --- | --- | --- |
| P1 | 登録されたレイヤーがなければ engine は何も動かさない：リスナーなし、タイマーなし | すべて `release` した後にリスナー数が 0 になるテスト |
| P2 | イベント種別ごとにページ全体でリスナーは1つのみ。`preventDefault` が不要なリスナーは `passive` にする | リスナーハブの単体テスト |
| P3 | ホットパス（`keydown`, `pointerdown`）ではループ内でレイアウトを読み取らない。最大1回の読み取り（スクロールバー確認、E7）とし、書き込み前にすべて読み取る | コードレビュー；大規模 datagrid での Performance パネル |
| P4 | メモリリークなし：10,000レイヤーを登録して解除した後、stack は空であり、要素への参照も残らない | 単体テストおよび E2E でのヒープスナップショット |
| P5 | インポートに副作用がない；subpath ごとに tree-shake 可能 | esbuild によるテストバンドル（セクション 9） |
| P6 | 異常な増加を検知するため各エントリーのサイズを計測・追跡する。サイズを理由にリリースをブロックせず、サイズより低バグを優先する | CI での `size-limit` または `size-budgets.json` |
| P7 | engine 移行後に datagrid のベンチマークが低下しない | datagrid リポジトリ内の既存ベンチマーク |

### 10.3. Quality

| コード | 要件 | 検証方法 |
| --- | --- | --- |
| Q1 | TypeScript `strict` に加えて `exactOptionalPropertyTypes`。公開 API に `any` なし。`interface` ではなく `type` の使用に統一 | `tsc`, lint |
| Q2 | 公開 API をロック：すべてのシグネチャ変更が PR に現れる | API Extractor が API レポートファイルを生成；changeset なしでファイルが変更された場合 CI 失敗 |
| Q3 | ESM, TypeScript, バンドラー向けに `exports` と `.d.ts` が正しい | CI での `publint` および `@arethetypeswrong/cli` |
| Q4 | 仕様書の各ルールに同じコードを持つテストがある。kernel カバレッジ ≥ 90% 行（提案） | `node --test --experimental-test-coverage` |
| Q5 | Chromium, Firefox, WebKit で正しく動作する。サポートブラウザ範囲を明記（例：Baseline "widely available"） | Playwright マトリックス |
| Q6 | 本番ビルドから dev 警告が完全に除去される | 本番モードでテストバンドルし、警告文字列が残っていないことを確認 |
| Q7 | 未使用エクスポートなし | CI での knip |
| Q8 | すべてのエクスポートに TSDoc があり、API リファレンスを自動生成する | TSDoc lint |
| Q9 | 各リリースに semver に従った changeset がある | changesets |

## 11. リリース基準

**1.0.0-beta.1：試用 kernel。** API の変更はまだ許可される。

- [ ] kernel コードがセクション 3–6 と一致している（overlay-core からコピーしたコードが仕様書に沿って見直され修正済み）。
- [ ] クリーンビルド、クリーン typecheck、不要ファイル（positioning, animation の型）の削除完了。
- [ ] layer stack, focus scope, scroll lock, id, global-state の単体テストがパス。
- [ ] `package.json` から `private` を削除し、短い README と LICENSE を用意。
- [ ] `next` タグで npm に公開。

**1.0.0：プロトコル確定。** このマイルストーン以降、kernel API の変更はすべて破壊的変更となる。

- [ ] セクション 8 のすべての行が確定しテスト済み。
- [ ] announcer, `/pointer`, `/keyboard`, /position を備え、overlay から @floating-ui/dom を削除済み。
- [ ] Chromium, Firefox, WebKit で実ブラウザテストがパス。
- [ ] セクション 9 の3つの統合シナリオがパス。
- [ ] 少なくとも1つの実パッケージ（overlay）が kernel API を変更することなく `next` 版 engine へ移行済み。
- [ ] 各エントリーのサイズが計測され README に記載済み。
- [ ] TSDoc から API リファレンスを生成済み。

## 12. 設計上の決定

| テーマ | 決定 | ステータス |
| --- | --- | --- |
| `/position` と zero-dependency | システム全体の zero-dependency を保証する。`/position` は 1.0 に含み、engine が 1.0 になる前に overlay から `@floating-ui/dom` を削除する | 確定済み |
| id プレフィックス | `zealakit-`（他ライブラリと衝突しにくいよう明示的な名称） | 確定済み |
| E1：最上位レイヤーが Esc を無効化 | イベントを飲み込み、下位レイヤーへ伝播させない。理由：子レイヤーが Esc を無効にするのは通常進行中の作業（未保存フォーム、ドラッグ操作）があるため；もし Esc が落ちて親レイヤーを閉じてしまうと子レイヤーも一緒に消えてしまい、まさに防ぎたいことが起きてしまう | 確定済み |
| サイズ | 小さいほど良いが、品質と低バグを優先する。計測・追跡はするがサイズを理由にリリースをブロックしない | 確定済み |
| 関数名 | 解放が必要なリソース生成関数には `create*` プレフィックスを統一：`createLayer`, `createFocusScope`, `createScrollLock`, `createId`。アクションまたはクエリ関数は動詞のまま：`announce`, `getTopLayer`, `subscribeLayers` | 確定済み |
| modal 用背景 inert | 現在は modal を作るのが overlay のみであるため（2パッケージ以上ルールの適用）、内部参照カウント付きで overlay 内に置く。2つ目のパッケージが modal を必要とした時に engine へ移動する；それは API を壊さない minor での追加変更となる。Inert は modal レイヤーにのみ適用する | 確定済み |

## 13. 内部コーディネーター：gesture (D26, D36)

`@zealakit/ui-engine/internal` はページ全体でアクティブな gesture が1つだけになるよう `gestures` 状態を保持する（ドラッグ＆ドロップ、列リサイズ、ブロック移動）。パッケージは `globalThis` を読まず、内部 subpath 経由でこれを使用する。

```ts
type GestureRecord = {
  id: string;
  kind: string;
  element: ElementSource;
  pointerId: number | null;
  cancel: (reason: string) => void;
};
type GesturesState = { owner: GestureRecord | null };
```

ルール：

1. **`§13.1` ページあたり1人の所有者。** 状態はプロトコル `v1` キーの下で `globalThis` 上にあるため、ページ上のすべての
   engine コピーが1人の所有者を共有する。
2. **`§13.2` `claimGesture(options)` は所有者がいない場合に claim を返し、そうでなければ `null` を返す。** 先に claim した方が
   勝ち、プリエンプション（横取り）はない。
3. **`§13.3` 移動閾値を超えたイベントの bubble リスナーから claim する。** これにより最も内側の対話要素
   （エディタのブロック内にあるリサイズハンドル）が先に claim し、外側の gesture は `null` を受け取る。
4. **`§13.4` `claim.release()` は冪等である。** 古い claim（既に所有者が変わっているもの）を release しても何もしない。
5. **`§13.5` `cancelActiveGesture(reason)` は所有者の `cancel` を厳密に1回呼び、その後所有者を削除する。** `cancel` が
   エラーを投げた場合は `reportLayerError` 経由で報告し、所有者は引き続き削除される。
6. **`§13.6` 一度接続された後に切断された `element` を持つ claim は、次の `claimGesture`、`getActiveGesture`、または
   `cancelActiveGesture` 時にクリーンアップされる**（E10 形式、dev で1回警告）。まだ一度もマウントされていない claim は
   所有者のまま残る：要素が後からマウントされる可能性があるため（ポータル、遅延レンダリング）、`release()` または
   `cancelActiveGesture` によってのみ終了する。

コーディネーターは **リスナーもタイマーも追加しない**（P1）。Pointer イベント、Escape（一時レイヤー経由）、および `pointercancel` はパッケージ内のドラッグセッションに属する。

### `§13.7` ページ全体のインタラクションロック (interaction lock)

gesture の実行中、カーソルとテキスト選択は **ページ全体** への影響となる。各パッケージが独自に `body.style` を保存・復元すると、ネストされた2つの gesture（または2つの engine コピー）が互いの値を上書きし、ページがロックされたままになる。そのためこれは scroll lock と同じ参照カウント方式の engine 内部状態とする（D26, X24）。

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // 例："grabbing", "col-resize"
  userSelect?: string | null;  // デフォルト "none"
  gestureId?: string | null;   // このロックが属する claim
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // 冪等
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

ルール：

1. 初回の `acquireInteractionLock` は `document.documentElement`（cursor）と `body`（`user-select`, `-webkit-user-select`）の
   既存値を保存する；2回目以降はカウントを増やすのみ。各ロックは `owners` に自身の要求を保持し、スタイル書き込み時は後の
   `update`/`acquire` が勝つ。
2. スタイルは CSSOM `style.setProperty(name, value, "important")` のみで書き込む。`setAttribute("style")` や `cssText` は禁止（S2）。
3. 最後の `release()` は空値や元の優先度を含め、保存された値を **正確に** 復元する。`release()` は冪等であり、余分な呼び出しでカウントが負になることはない。
4. ロックは `gestureId` を宣言できる。`cancelActiveGesture` が実行された時、または §13.6 が所有者をクリーンアップした時、
   その gesture のロックも合わせて解放される。
5. リスナーなし、タイマーなし（P1）。SSR：`document` がない時は触れない。
6. `globalThis` から読み取る状態のバリデータ（S3）；構造が不正な状態は dev 警告とともに置き換えられる。

## 14. 内部コーディネーター：F6 フォーカスリージョン (D26, D36)

`regions` 状態はフォーカスリージョンツリーと現在どのリージョンがキーボードを所有しているかを保持する。パッケージは `@zealakit/ui-engine/internal` 経由でこれを使用する。

```ts
type RegionRecord = {
  id: string;
  element: ElementSource;
  parent: string | null;
  label: string | null;
};
type RegionsState = {
  records: Map<string, RegionRecord>;
  lastFocused: WeakMap<Element, Element>;
  detach: (() => void) | null;
};
```

ルール：

1. **`§14.1` `createRegion({ element, parent?, label? })` はリージョンを登録し `{ id, update(), release() }` を返す。**
   `release()` は冪等であり、子リージョンの `parent` リンクを削除されたリージョンの親へ付け替える（D4 と同じ趣旨）。
   `update()` は `element` を再解決する（ゲッターを1回呼ぶ）：リージョンが一度接続されていたのに要素が失われた場合、
   dev 警告1回とともにリージョンは削除される（E21）；一度もマウントされていないリージョンは保持される；`release()` 後および
   削除後の `update()` は no-op である。
2. **`§14.2` `getOwningRegion(target)` はその要素が `target` を含む最も内側の登録済みリージョンを返す。**
   ポータルされた子リージョンも自身の要素によって見つかるため、`parent` は所有者の特定には関与しない。該当なしの場合は `null`。
3. **`§14.3` F6 はリージョン要素のドキュメント順で次のリージョンへ、Shift+F6 は前のリージョンへ focus を移動する**
   （空間順であり、レイヤー順 E11 とは異なる）、ラップあり。ネストされたリージョンも同じ1つのフラットなループに入る。
   例外：`parent` を宣言しているリージョン（親リージョンが登録済みかつ同一ドキュメントの場合）は、自身のドキュメント位置ではなく
   親リージョンの直後に（同じ親を持つ子リージョン間のドキュメント順で）訪問される；これにより `body` へポータルされたリージョンも
   それを開いたリージョンの隣に留まる。親リージョンが `release()` されると子リージョンの `parent` リンクは上に移り（§14.1）、
   親がなくなれば子リージョンは通常のドキュメント順に戻る。
4. **`§14.4` リージョン内のフォーカス先は、まだフォーカス可能であれば直近にフォーカスされた要素、そうでなければ最初の
   tabbable 要素、そうでなければリージョン要素自身である**（`tabindex="-1"` が必要）。
5. **`§14.5` modal レイヤーが開いている時、F6 は最上位 modal の要素内にあるリージョンのみを巡回する。**
6. **`§14.6` F6 は `defaultPrevented` の時、IME 入力中（`isImeComposing`）の時、およびリージョンが1つもない時は無視される。**
   処理される場合、`preventDefault` を呼ぶ（ブラウザが自身の UI へ focus を移さないようにするため）。これが engine で唯一
   prevent default する箇所であり、D2 の隣に記録されている。
7. **`§14.7` コーディネーターは既存のハブを使用する：`keydown` サブスクリプション1つと `focusin`（`lastFocused` 用）1つを
   最初のリージョンでアタッチし、最後のリージョンで解除する**（P1, P2）。`listeners` のプロトコルは変更しない。
8. **`§14.8` 異なるドキュメント（iframe）のリージョンは独立している：各 `Document` が独自のループを持つ。**
   ハブは engine コピーが動作しているドキュメント上でのみリッスンするため、iframe は iframe 内の engine コピー経由で自身の
   リージョンを巡回し、親ページがそのキーを見ることは決してない（E20 と一致）。別ドキュメントに属する要素を持つリージョンは巡回時にスキップされる。

## 15. `/floating`: 要素にアンカーされたパネル (00-E3, FQ1–FQ7)

公開 subpath `@zealakit/ui-engine/floating`。`createFloating` はアンカーの隣にパネルを配置し、開いている間はポータルターゲットへ移動し、1つの非 modal レイヤーを通じて dismiss し、退場アニメーション後に閉じる。実装は `src/internal/` と `src/floating/` に置かれる（この subpath は自身のファイル、`types/`、および `internal/` のみをインポートする）。

| コード | ルール |
| --- | --- |
| F1 | 閉じている間は何もリッスンしない。`destroy()` はリスナー、レイヤー、オブザーバーを残さない |
| F2 | `open()` はパネルをポータルターゲット（`"auto"`：アンカーを含む最も内側の開いた modal レイヤー、なければ `document.body`；`null`：その場；要素：指定通り）へ移動し、`autoUpdate` を開始し、1つの非 modal レイヤーを作成する。重複した `open()` は何もしない |
| F3 | Escape はこのパネルのみを閉じ、`escape-key` を報告する。`escapeKey: "ignore"` は Escape を下のレイヤーへ通す |
| F4 | 外側クリックはこのパネルを `outside-press` で閉じる。アンカー、パネル、または `inside` 内のクリックは閉じない |
| F5 | `close()` は退場アニメーションを待ち、その後パネルを元の場所へ戻す。復元後に resolve する。閉じている最中の2回目の `close()` は同じ保留中の退場を返し、`onOpenChange(false)` 内から呼ばれた場合も同様である；アニメーション待機はそのコールバックが戻った後に開始する |
| F6 | 退場中の `open()` は保留中の復元をキャンセルする；パネルはポータル内に留まる |
| F7 | `parent` は子フローティングパネルを親の `FloatingHandle` または `LayerHandle` にリンクする。親を閉じるか解放すると開いている子も `"parent-dismissed"` で閉じ、子の中のクリックは親の内側として扱われる（E12） |
| F8 | `restoreFocus` は Escape や外側クリックによるクローズ後、または focus がパネル内にあった場合に focus を戻す |
| F9 | 開いている間の `destroy()` はすべてを解放し、パネルを復元し、`onOpenChange` を呼ばない |
| F10 | `onOpenChange` は開閉状態の変化ごとに1回呼ばれる；閉じたパネルはその理由を1回報告する |
| F11 | `resolvePortalTarget(anchor)` は `"auto"` が使うターゲットを返す：アンカーを含む最も内側の開いた modal レイヤーのコンテンツ、なければ `document.body`；document がない場合は `null`。フレームワークはそこへレンダリングし `portal: null` を渡す |

**`/position`, `strategy: "absolute"`。** `offsetParent` は静的な `body`, `td`, `th`, または `table` を指すことがあり、これらは absolute な子を含まない。これらはスキップされる；未配置の document 要素は初期包含ブロック（ビューポート矩形 + ページスクロール）を表す。ページスクロールは、既にそれを含んでいる body や html の矩形に二重加算されることは決してない。
