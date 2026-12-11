# プロトコル v1（公開コントラクト）

`@zealakit/ui-engine` はすべてのページ全体オブジェクトを `globalThis` 上の `Symbol.for("@zealakit/ui-engine/v1/<name>")` 配下に保持する。そのため、2つの engine コピー（重複インストール、マイクロフロントエンド）でも、ドキュメントごとに1つの layer stack、1つの focus-scope stack、1つの scroll lock、1つの id シーケンス、1つの announcer、および1つのリスナーハブを共有する。

`PROTOCOL = 1` はキーの一部である。`v2` の engine は `v1` を見ることなく隣り合って存在できる。このファイルは厳密な `v1` コントラクトであり、`tests/protocol.test.ts`（`[§3.2]`）がすべての状態形状をこれに対して検証する。

## ルール

1. **追加のみ（Additive only）。** `1.0.0` 以降、フィールドは *任意（optional）* としてのみ追加できる。型の変更、
   意味の変更、またはフィールドの削除には `PROTOCOL = 2` と engine のメジャーリリースが必要である。
2. **読み取り時の検証。** メタデータの欠落/誤り、または拒否された形状は決して信頼せず、置き換える。
   メタデータは `{ protocol, version }` を保持する列挙不可（non-enumerable）な `Symbol.for("@zealakit/ui-engine/state-meta")` である。
3. **未公開の間（D23）** は形状を変更できるが、変更するたびに同じコミット内でこのファイルと
   形状テストを更新する。
4. **`document` が存在する前に DOM ノードを生成しない。** `layers` と `focus-scopes` の状態はサーバー上でも存在するが、リージョン要素は `document` が利用可能になってから生成される（`announcer`）。`document` が `undefined` のとき `createId` はローカルカウンタを使用して SSR リクエストが `globalThis` を変更しないようにし、同一ランタイムで後から `document` が現れた場合はそのカウンタ値で `ids` 状態を初期化し、`next` が `< Number.MAX_SAFE_INTEGER` の安全な整数であることを検証する。
5. ページオブジェクトをキーとするコレクションは `Set`, `Map`, または `WeakMap` とする；デタッチされたドキュメントが
   保持されないよう、ドキュメントは `WeakMap` のキーとする（`listeners`, `modal-background`）。
6. **非拡張オブジェクトの安全性。** 状態ファクトリが非拡張オブジェクトを返した場合、シングルトンの暗黙的なリセットを防ぐため `writeMeta` は `TypeError` を送出する。バージョン不一致警告の追跡は非拡張の外部オブジェクトおよび `configurable: false` の `state-warned` ディスクリプタから保護し、`Symbol.for("@zealakit/ui-engine/state-warned-fallback")` 下の `globalThis` 共有 `WeakMap`（`globalThis` が非拡張の場合はモジュールローカル `WeakMap`）へフォールバックする。

## 信頼モデル

`Symbol.for("@zealakit/ui-engine/v1/...")` 配下のページ全体状態は、同一オリジンの任意のスクリプトから書き込み可能である。バリデータは、別のコピーや古いバージョンによって書き込まれた状態を含め、欠落または不正な形状から engine を保護するが、悪意のあるコードからは保護しない。したがって、プロトコルは同一オリジンのコードが信頼できることを前提としており、同一オリジン上で信頼できないスクリプトを実行してはならない。

## `layers`

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | yes | 登録順；最後が最上位。 |
| `subscribers` | `Set<(layers) => void>` | yes | `subscribeLayers` リスナー。 |
| `listeners` | `{ keydown, pointerdown }` | yes | 共有 dismissal リスナーのクリーンアップ（どちらも `null` の場合がある）。 |

`LayerRecord` フィールド：`id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`。

## `focus-scopes`

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | yes | アクティブなスコープ；最後が最上位。 |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | yes | 現在の入力モダリティ（D7/D17）。 |
| `modalitySubscribers` | `Set<(modality) => void>` | yes | `subscribeModality` リスナー。 |
| `trackingRetainers` | `number` | yes | モダリティリスナーを生かし続ける参照カウント。 |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | yes | 追跡リスナーのクリーンアップ/タイマー（それぞれ `null` の場合がある）。 |
| `hadInputInTask` | `boolean` | yes | D17：このタスク内で入力が発生したかどうか。 |
| `listeners` | `{ keydown, focusin, focusout }` | yes | 共有フォーカス/dismissal リスナー（それぞれ `null` の場合がある）。 |

## `scroll-lock`

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `count` | `number` | yes | 参照カウント；`0` はロック解除を意味する。 |
| `saved` | `SavedScrollLockStyles \| null` | yes | 最初のロック時に取得されたインラインスタイル；ロック解除時は `null`。 |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }`、ここで `SavedProperty` = `{ value: string; priority: string }`。

## `ids`

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `next` | `number` | yes | 次の整数 ≥ 1；ID は `zealakit-<prefix>-<n>`。 |

## `announcer`

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | yes | 遅延作成される live region。 |
| `pending` | `{ polite: slot; assertive: slot }` | yes | 丁寧度ごとの保留中フレーム/クリア ID。 |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`。

## `gestures`

ページ全体でアクティブな1つのジェスチャー（ドラッグ、リサイズ、ブロック移動）。移動閾値を超えた最も内側のリスナーによって claim される（§13）。

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | yes | 現在の請求者、またはページがアイドル状態のときは `null`。 |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`。`mounted` は追加的かつ任意である：要素が接続されたノードに解決された時点で設定されるため、E19 プルーニングが未マウントの要素を削除済み要素と誤認することがない。

信頼に関する注意：すべての v1 状態と同様に、これは同一オリジンの任意のスクリプトから書き込み可能である。バリデータは不正な形状（非レコードの owner、`cancel` の欠落）を拒否して状態を再作成するが、悪意のあるコードが claim を奪うことは防げない。

## `regions`

フォーカスリージョンと F6 サイクル（§14）。

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | yes | ID ごとに登録されたリージョン。 |
| `lastFocused` | `WeakMap<Element, Element>` | yes | リージョン要素 → その中で最後にフォーカスされた要素。 |
| `detach` | `(() => void) \| null` | yes | 共有 `keydown`/`focusin` サブスクリプションを解放する；未使用時は `null`。 |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`。`mounted` は追加的かつ任意である：要素が接続されたノードに解決された時点で設定されるため、E21 プルーニングがまだマウントされていないリージョンを誤って削除することがない。

`parent` は所有権を決定しない（それは `getOwningRegion` での包含関係による）；F6 サイクルの順序のみを決め、登録された子リージョンを自身のドキュメント位置ではなく親の直後に訪問する。サイクルにはサイクル対象のドキュメントに属する要素を持つリージョンのみが含まれる；共有リスナーは engine コピーが動作しているドキュメント上に存在するため、iframe は自身のリージョンを巡回する。

信頼に関する注意：`gestures` と同じ。同一オリジンの任意のスクリプトがリージョンの追加、削除、ラベル変更を行える；バリデータは不正な形状（`Map` でない `records`、不正な形式のレコード）のみを拒否して状態を再作成する。

## `interaction-lock`

ジェスチャー実行中に保持されるページ全体のカーソルおよびテキスト選択ロック（§13.7, X24）。ページ上のすべての engine コピー間で参照カウントされるため、ネストされたドラッグでもページを厳密に1回だけ復元する。

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `count` | `number` | yes | 参照カウント；`0` はページがロック解除されていることを意味する。 |
| `cursor` | `string \| null` | yes | 現在適用されているカーソル値、または `null`。 |
| `saved` | `SavedInteractionStyles \| null` | yes | 最初の取得時にキャプチャされたページ値；ロック解除時は `null`。 |
| `owners` | `Map<string, InteractionLockRequest>` | yes | ロック ID → そのロックが現在要求しているリクエスト。 |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }`（`scroll-lock` と同じ `SavedProperty` 型を使用）。`InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`。

信頼に関する注意：`gestures` と同じ。バリデータは `Map` でない `owners`、負または非有限の `count`、および不正な `saved`/リクエストレコードを拒否し、状態を再作成する。

## `listeners`
トップレベルは `WeakMap<Document, DocumentListeners>`（ドキュメントごとに1つのハブ）。各エントリー：

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | yes | Escape 用のバブルリスナー。 |
| `pointerdown` | `ListenerHub` | yes | outside press 用のキャプチャリスナー。 |
| `focusin` | `ListenerHub` | optional (D8) | キャプチャリスナー；古いコピー向けにその場で追加される。 |
| `focusout` | `ListenerHub` | optional (D8) | キャプチャリスナー；古いコピー向けにその場で追加される。 |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`。リスナーは最初のサブスクライバーが到着した時にアタッチされ、最後のサブスクライバーがいなくなった時に削除される。

## `modal-background`
トップレベルは `document` が存在する時にのみ遅延作成される `WeakMap<Document, ModalBackgroundState>`：

| フィールド | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | yes | アクティブなモーダルルートセットのスタック；最上位エントリーがアクティブな非 inert 境界を定義する。 |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | yes | 現在 `inert` + `aria-hidden="true"` が設定されているトップレベル `document.body` 兄弟要素とその元の `{ inert: string \| null; ariaHidden: string \| null }` 値。 |

エントリーを解放すると `entries` からポップされ、前の最上位エントリーが再適用されるか、`entries` が空になった時に保存されたすべての属性を復元してドキュメントエントリーを削除する。
