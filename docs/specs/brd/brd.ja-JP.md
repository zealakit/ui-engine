# BRD — Zealakit Headless エコシステム & @zealakit/ui-engine リファクタリング

Nov 23, 2026 · @nqhed

## 1. ドキュメント情報 & サマリー

| 項目 | 内容 |
| --- | --- |
| プロジェクト | `@zealakit/ui-engine` を中心とした Zealakit Headless エコシステムのリファクタリング |
| バージョン | 2.0（2026/11/23 付 BRD 1.1 の置き換え） |
| スコープ | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill（未初期化） |
| 根拠 | 2026/11/23 に実施した `starup-projects` 内リポジトリの直接調査 |

中核となる決定：新規に書き起こすのではなく、`overlay-core` のコードから抽出して `@zealakit/ui-engine` をレイヤー 0 として構築する。コピーされたコードは未検証であるため、実装時には技術仕様書（別ドキュメント）に合わせて修正する必要があり、その逆ではない。すべての `*-core` は engine をインポートし、どの core も他の core をインポートしない。Engine を先に公開（publish）し、各リポジトリはバージョン管理された段階的なバッチで後からアップグレードする。

BRD 1.1 との主な相違点：

- 2つの問題を分離：横方向の依存（engine なしですぐに解決可能）とページ全体の状態調整（engine が必須）。
- Engine を2層に分割：非常に小さく安定したステートフルな kernel と、subpath 経由のステートレスな utilities。
- シングルトンは `peerDependencies` のみに頼るのではなく、`peerDependencies` に加えてバージョン付き `globalThis` レジストリで保証する。
- 全パッケージの完成を待ってから抽出するのではなく、quill および datagrid ↔ quill ブリッジ層を書く前に kernel を用意する。

## 2. 背景 & 現状

各 headless パッケージは独立した pnpm workspace リポジトリであり、`core` と `react`, `vue`, `svelte`, `vanilla` アダプターで構成される。2026/11/23 の調査結果は以下の通り。

| パッケージ | バージョン | Core（TS 行数） | 横方向の依存 | 備考 |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4,900 | なし | positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation を既に備える。`overlay-core` の `dependencies` に `@floating-ui/dom` がある。 |
| omniselect | 1.0.0-beta.1 | \~2,500 | **あり**：すべてのアダプターが `dependencies` に `overlay-*` を宣言 | `omniselect-react` が overlay の `Placement` 型を公開 API に再エクスポートしている。 |
| chrono | 1.0.0-beta.1 | \~21,000 | あり、ただし適切な方法 | Popover を `chrono-picker-*` に分離し、overlay を `peerDependencies` で宣言。これが展開すべき標準パターンである。 |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16,000 | なし | `datagrid-react` が独自のコンテキストメニューを実装しており、共通の layer stack に登録されていない。他のリポジトリと異なり rslib でビルドされている。 |
| notice | 1.0.0-beta.1 | \~3,600 | なし | 独自の announcer, presence, animation, global-state を持つ。 |
| disclosure | 1.1.0 | \~1,000 (vanilla) | なし | core パッケージがなく、ロジックは vanilla アダプター内にある。 |
| pattern-input | 1.0.0-beta.1 | \~5,600 | なし | 入力固有のロジックであり、他パッケージとの重複は少ない。 |
| quill | — | — | — | `starup-projects` 内にリポジトリがまだない。 |

確認された重複コード：

- `global-state.ts` は overlay, omniselect, notice, chrono で同一であり、`Symbol.for("@zealakit/<pkg>-core/v1/...")` キーの名前空間のみが異なる。
- Announcer：2コピー（notice, chrono）。
- Animation / presence：4コピー（overlay, notice, disclosure, omniselect）。
- ID カウンター：各パッケージに1コピーずつ。

`ui-engine` の進捗：`starup-projects/ui-engine` リポジトリは作成済みで、`overlay-core` からコピーした kernel（layer, focus, events, lifecycle, scroll-lock, utils, types）を含む。不要な型ファイルが3つ（`animation`, `positioner`, `positioning`）残っており、テストはまだなく、クリーンビルドも未確認で、`package.json` はまだ `private: true` である。

## 3. 解決すべき課題

異なる4つの課題が存在する。engine が真に必須なのは P2 のみである。

| コード | 課題 | 影響 | engine は必要か？ |
| --- | --- | --- | --- |
| P1 | 横方向の依存：omniselect が `dependencies` 経由で overlay を引き込み、overlay の型が API に露出している | omniselect をインストールしたユーザーが overlay も引き込む；overlay の変更で omniselect が壊れる可能性がある | 不要。`chrono-picker` パターンを使用する |
| P2 | ページ全体の状態分断：名前空間が異なるため各パッケージが独自の layer stack, id, announcer を持つ | quill → datagrid → omniselect をネストすると Esc や外側クリックで誤ったレイヤーが閉じ、focus が漏れる | **必要** |
| P3 | コード重複（global-state, announcer, animation, id） | 1箇所でバグ修正しても他3箇所を忘れる；パッケージ間で挙動がずれる | あると望ましい |
| P4 | Zero-Dependency の約束違反：`overlay-core` が `@floating-ui/dom` を使用している | 製品のメッセージと矛盾する | engine 自体が positioning を提供する場合は必要 |

さらに、各パッケージが独立したリポジトリであるため、engine を変更するたびに公開し、6〜7個のリポジトリでバージョンを上げる必要がある。これは技術的なバグではなく運用上の障壁である（セクション 10 参照）。

## 4. 目標

ビジネス目標：

1. **オンデマンドのインストール：** ユーザーは `ui-engine` と必要なパッケージのみをインストールする。どのパッケージも他のコンポーネントパッケージを引き込まない。
2. **合成可能性（Composability）：** ショートカットキー、右クリック、focus が競合することなく複数コンポーネント（datagrid セル内の omniselect、quill ドキュメント内の datagrid）をネストできる。これが Zealakit の競争上の差別化要因である。
3. **一貫した体験：** すべてのパッケージがキーボード、マウス、タッチ、スクリーンリーダーに対して同じように応答する。
4. ユーザーのランタイムにおいて **Zero-Dependency の約束を厳守する**。

技術目標：

1. ページ上に engine の重複インストールや複数フレームワークの混在があっても、ページごとに単一の調整ランタイムを維持する。
2. Kernel の API を小さく、変更頻度を低く保つ；kernel の破壊的変更は稀なイベントとする。
3. 共有される各挙動の実装を1つだけにする。
4. メジャーバージョンとマイグレーションガイドなしに既存ユーザーを壊すことなく、リポジトリごとに移行する。

## 5. 目標アーキテクチャ & 依存ルール

依存関係は上位層から下位層へのみ向かう。各 core は engine をインポートし、engine はどの core も含まず、認識もしない。

&#91;embedded content: 目標アーキテクチャ · 4層、依存は下向きのみ&#93;

lint または CI で検査される必須ルール：

1. `ui-engine` はどの `@zealakit/*` パッケージもインポートしない。
2. 各 `*-core` は `ui-engine` のみをインポートでき、他の `*-core` をインポートしてはならない。
3. 各アダプターは自身の core と peer の engine にのみ依存できる。
4. 2つのコンポーネント間の相互依存は合成パッケージ（composite package）内にのみ置くことができ、`peerDependencies` としてのみ宣言する。
5. 他パッケージの型を公開 API に再エクスポートしない。共有型（例：`Placement`）は engine に配置する。

## 6. ui-engine のスコープ

Engine には安定性の保証レベルが異なる2つの層がある。Kernel はパッケージ間のプロトコルであるためほとんど変更されない。Utilities はより速く変更することが許される。

| モジュール | 層 | エントリー | 抽出元 | 主な利用パッケージ |
| --- | --- | --- | --- | --- |
| global-state（バージョン付きレジストリ） | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | すべて |
| Layer stack & dismissal（Esc, 外側クリック, レイヤー順序） | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope（閉じ込め, 復元, キーボード/マウス判別） | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, ダイアログ |
| Id | Kernel | `@zealakit/ui-engine` | 全パッケージ | すべて |
| Announcer（live region） | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning（自作、`@floating-ui/dom` の代替） | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, quill ツールバー |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| 軽量 Store（subscribe/notify） | Utility | `/store` | omniselect, chrono | 各 `*-core` |

1.0 のスコープ：kernel（global-state, layer stack, focus scope, scroll lock, id, announcer）と /pointer, /keyboard, /position。/presence と /store は 1.0 以降、需要に応じて追加する。そのため notice, disclosure, omniselect のアニメーションを /presence へ移行するのは /presence のリリース後に行う。

スコープ外：

- CSS、カラー、タイポグラフィ：将来のビジュアル層に属し、未構築で正式名称も未定。
- 各パッケージ固有のビジネスロジック：datagrid のグリッドナビゲーション、chrono のドラッグエンジン、pattern-input のレキサー。2つ以上のパッケージが同じセマンティクスを使用する場合にのみ抽出する。
- フレームワーク固有のコード（hook, composable, rune）：アダプターに属する。
- overlay のコントローラー（tooltip, context menu, popover）：引き続き `overlay-core` に置く。

シングルトンプロトコル：すべてのページ全体の状態は `Symbol.for("@zealakit/ui-engine/v<N>/<name>")` キーの下に配置される。同じ `v<N>` を持つ2つの engine コピーは状態を共有する。状態構造が変更された場合は `N` を増やす；engine のメジャーバージョンアップと同時にのみ増やすことができる。

## 7. パッケージごとの変更点

| パッケージ | 変更内容 | バージョンレベル | ユーザーへの破壊的変更か？ |
| --- | --- | --- | --- |
| ui-engine（新規） | kernel を完成させ、テストを書き、`private` を外し、`1.0.0-beta.1` 次いで `1.0.0` を公開 | 1.0.0-beta.1 → 1.0.0 | いいえ（新規パッケージ） |
| overlay | `overlay-core` が engine から kernel をインポートし、旧エクスポートをすべて再エクスポートで維持；engine を peer に宣言；その後 `@floating-ui/dom` を `/position` に置換 | 1.x minor、旧エクスポート削除時に 2.0 | 2.0 に上げる時のみ |
| omniselect | popover を `omniselect-popover-*` に分離（chrono-picker パターン）、overlay を peer に移動；`Placement` の再エクスポートを削除；core は id, announcer, presence, typeahead に engine を使用 | 1.0.0（現在 beta）または 2.0 | **はい**、マイグレーションガイドが必要 |
| chrono | `chrono-core` が id, announcer, global-state に engine を使用；picker は現行パターンを維持 | minor | いいえ |
| datagrid | コンテキストメニューとセルエディタを engine の layer stack と focus scope に登録；ツールチェーンを他のリポジトリと同じビルド方式に標準化（現在は rslib を使用） | 1.0 未満 | いいえ（まだ安定版ではない） |
| notice | engine の announcer, presence, id, global-state を使用；リージョン focus とホットキーは focus scope を使用 | minor | いいえ |
| disclosure | アニメーションに `/presence` を使用；構造統一のため `disclosure-core` の分離を検討 | minor | いいえ |
| pattern-input | engine の id と announcer のみを使用 | minor | いいえ |
| quill（新規） | engine 上に一から構築；フローティングツールバーは `/position`、メニューは layer stack を使用 | — | — |
| datagrid ↔ quill エディタブリッジ | 合成パッケージ、peer：`datagrid-*` + `quill-*` + engine；イベント分離と undo/redo 同期 | — | — |

## 8. 重点ユースケースシナリオ

**シナリオ 1：オンデマンドのインストール。** ユーザーは `@zealakit/ui-engine`、`@zealakit/datagrid-react`、`@zealakit/omniselect-react` をインストールする。`node_modules` に overlay パッケージは一切現れない。omniselect にフローティングドロップダウンが欲しい場合は、`omniselect-popover-react` と `overlay-react` を追加インストールする。

**シナリオ 2：3層ネスト quill → datagrid → omniselect。** ユーザーはブリッジ経由でドキュメントにテーブルを挿入し、右クリックで列メニューを開き、セル内で omniselect を開く。すべてが同じ layer stack と focus scope に登録される。

1. 1回目の Esc：omniselect のリストを閉じ、focus が編集中のセルに戻る。
2. 2回目の Esc：セル編集モードを抜け、focus がグリッド内のセルに戻る。
3. 3回目の Esc：カーソルがテーブル直後の quill テキストに戻る。
4. omniselect の外側かつテーブル内をクリック：最上位レイヤーのみを閉じ、セル編集モードは抜けない。
5. テーブル内で右クリックすると datagrid のメニューが開き、quill のメニューは開かない。

**シナリオ 3：システム通知。** 新しい toast が表示されると、`/presence` が入場/退場アニメーションを調整し、announcer が共通の live region 経由で内容を読み上げる。ユーザーの現在のキーボード入力位置は失われない。

**シナリオ 4：フレームワーク混在または重複インストール。** ページ上に overlay-react と omniselect-vue がある（例：マイクロフロントエンド）、または range のずれにより npm が2つの engine バージョンをインストールした。同じ `v<N>` プロトコルである限り、両者は引き続き `globalThis` レジストリ経由で1つの layer stack を共有する。

## 9. 非機能要件

| コード | 要件 | 検証方法 |
| --- | --- | --- |
| NFR-1 | Zero-dependency：`ui-engine` は `dependencies` を持たない | CI で engine とすべての `*-core` の `package.json` を検査 |
| NFR-2 | Tree-shake：`sideEffects: false`、各 utility グループは subpath export とする | `/position` のみをインポートするテストバンドルで、focus や announcer が含まれないことを確認 |
| NFR-3 | 異常な増加を検知するため kernel と各 subpath のサイズを計測・追跡する；サイズを理由にリリースをブロックせず、低バグを優先する | chrono リポジトリのパターンに倣った `size-budgets.json` を CI で実行 |
| NFR-4 | Framework-agnostic：React, Vue, Svelte をインポートしない；Tauri/Electron の webview で動作する | lint でインポートを禁止；webview で vanilla の example を実行 |
| NFR-5 | SSR-safe：インポート時に `window`/`document` に触れない | DOM なしの Node 環境でインポートをテスト |
| NFR-6 | パフォーマンス：グローバルリスナー（keydown, pointerdown）はレイヤーごとではなくページ全体で1回だけアタッチする | engine 移行後に既存の datagrid ベンチマークが低下しないこと |
| NFR-7 | 独立したテスト：kernel のすべてのルールに happy-dom による単体テストを用意し、ネストシナリオは実ブラウザで E2E テストを行う | `overlay-core/tests` からテストを移行；Playwright による E2E（datagrid に既存設定あり） |
| NFR-8 | アクセシビリティ：dialog, menu, listbox, grid について WAI-ARIA APG パターンに準拠する | シナリオ 2 と 3 について VoiceOver および NVDA で手動確認 |

## 10. バージョニング、互換性 & マイグレーション

原則：engine を先に公開し、各リポジトリを後から修正する。未アップグレードのリポジトリは公開済みの旧バージョンで動作し続けるため、ユーザーが能動的にバージョンを上げない限り既存ユーザーへの影響はない。

1. **engine の宣言：** 各アダプターと合成パッケージは `@zealakit/ui-engine` を `peerDependencies`（range `^1`）および `devDependencies` に宣言する。Engine をアダプターにバンドルしてはならない。
2. **非破壊的移行（minor）：** パッケージは engine の使用に移行するが、旧来の公開エクスポートはすべて再エクスポートで維持する。旧エクスポートには `@deprecated` を付与し、次のメジャーバージョンでのみ削除する。
3. **破壊的変更（major）：** 横方向の依存（omniselect → overlay）の削除、露出した型の削除、または旧エクスポートの削除。各メジャーバージョンには README と CHANGELOG にマイグレーションガイドを記載する。
4. **新しい peer の追加も破壊的変更：** ユーザー自身が engine をインストールする必要がある。minor で peer を導入する場合は、ランタイムで engine が不足している際にインストール手順を含む明確な警告を出さなければならない。
5. **Engine 1.0.0-beta：** API 未固定のフェーズ。まず overlay のみで試験導入する。kernel が overlay, omniselect, datagrid を通過したら `1.0.0` を確定する。
6. **プロトコル `v<N>`：** パッケージの semver とは独立している。共有状態の構造が変わった時のみ増やし、常に engine のメジャーバージョンと連動させる。
7. **リリース：** 各パッケージが独立したリポジトリであるため、changesets を使用して変更を記録しバージョンを同期する。

開発中、利用側リポジトリは `link:` または `pnpm link` でローカルの engine を参照できる。リリース前には必ず公開済みバージョンに戻さなければならない。

## 11. 実装ロードマップ

BRD 1.1 からの変更点：kernel を最初に作成し、quill とブリッジを最後に作成する。ロードマップに日付はまだ紐づいておらず、各フェーズは前のゲートを通過した後にのみ開始する。

&#91;embedded content: ロードマップ · 5フェーズ、3つのコントロールゲート&#93;

コンテキスト喪失を防ぐため、ui-engine がリリースされるまで他のライブラリの開発を一時停止する。リリース後、headless UI 全体を再開する。横方向の依存（omniselect → overlay）の削除はフェーズ 2（GĐ2）に配置する。先に行うとアプリでエラーが発生するためである。

## 12. リスク & 対策

| リスク | 影響 | 対策 |
| --- | --- | --- |
| Engine が「神パッケージ（god package）」に肥大化する | 破壊的変更のたびにエコシステム全体のメジャーバージョンアップを引き起こす | kernel と utilities を分離；2つ以上のパッケージが同じセマンティクスを使う場合のみ engine に抽出；1.0 前に kernel API をレビュー |
| `node_modules` 内での engine バージョン重複 | 2つの layer stack ができ、Esc で誤ったレイヤーが閉じる | Peer `^1` に加えてバージョン付き `globalThis` レジストリ（シナリオ 4） |
| omniselect 分離時に既存ユーザーを壊す | モジュール不足エラー、`Placement` 型の消失 | メジャーリリースまたは beta 期間を活用；マイグレーションガイド；1バージョンの間 deprecated 再エクスポートを維持 |
| `@floating-ui/dom` の代わりに positioning を自作することで配置バグが出る | Popover の位置ずれ、端での反転ミス | kernel の後に実装；置換前に同一テストケース群で floating-ui との結果比較テストを実行 |
| リポジトリ分離により engine と利用側パッケージの同時開発が遅くなる | 継続的な公開とバージョン上げが必要になり、バージョンずれが起きやすい | org 内でのリポジトリ分離を維持（確定済み、モノレポにはしない）；並行開発時は `pnpm link` を使用 |
| 重複実装間でのセマンティクスのずれ（例：4つの animation 実装） | 統合後に特定パッケージの挙動が密かに変わる | 統合前に各実装の挙動テストを作成；一度にまとめずパッケージごとに統合 |
| kernel 安定前に quill とブリッジが書かれる | 後から統合が必要な独自の layer/focus 実装が増える | ブロック：quill はマイルストーン G1（セクション 11）以降にのみ開始 |
| 1人リソース、複数リポジトリ | 進捗が長引き、途中で頓挫しやすい | 各フェーズが停止しても単独で価値を持つようにする；overlay, omniselect, datagrid を優先 |

## 13. 受け入れ基準

- [ ] どの `*-core` やアダプターも `dependencies` に他のコンポーネントパッケージを持たない。相互依存は合成パッケージ内の peer としてのみ存在する。
- [ ] 空のプロジェクトに datagrid-react + omniselect-react をインストールした場合、`node_modules` には `@zealakit/ui-engine` が1つだけ存在し、overlay パッケージは存在しない。
- [ ] `ui-engine` とすべての `*-core` の `dependencies` が空である（`@floating-ui/dom` の削除を含む）。
- [ ] 各パッケージに独自の `global-state.ts` や announcer ファイルが残っていない；すべてのページ全体の状態キーが `@zealakit/ui-engine/v<N>` 名前空間の下にある。
- [ ] Chromium, Firefox, WebKit でシナリオ 2 の E2E がパスする：3回の Esc で正しい順序で閉じ、外側クリックで最上位レイヤーのみ閉じ、右クリックで正しいメニューが開く。
- [ ] シナリオ 4 の E2E がパスする：同一ページ上の overlay-react と omniselect-vue が同じ layer stack を共有する。
- [ ] 各エントリーのサイズが計測・記録されている（リリースはブロックしない）；datagrid のベンチマークが低下していない。
- [ ] 各メジャーバージョンにマイグレーションガイドがある；minor バージョンのユーザーはコード修正不要である。

## 14. 設計上の決定

| 質問 | 選択肢 | 提案 |
| --- | --- | --- |
| リポジトリ構成 | zealakit org 内でパッケージごとに独立リポジトリ（確定済み）。モノレポは却下 | 分離リポジトリを維持；engine は最小限にし npm 経由で共有。確定済み |
| Positioning | `@floating-ui/dom` を維持 / `/position` に自作 | Zero-Dependency を守るため /position に自作；1.0 に含み、engine が 1.0 になる前に overlay から @floating-ui/dom を削除する。確定済み |
| omniselect の分離 | 新規メジャー / `1.0.0-beta` のうちに対応 | engine リリース後のフェーズ 2（GĐ2）で実施；omniselect がまだ beta なら 1.0.0 に統合 |
| kernel と subpath のサイズ予算 | 計測・追跡する；サイズを理由にリリースをブロックしない | クリーンビルド後に計測し README に記載；サイズより品質と低バグを優先。確定済み |
| disclosure に独立した core パッケージを持たせるか | vanilla 内にロジックを維持 / `disclosure-core` を分離 | 全パッケージの構造を揃えるため分離する |
| 名称 | `ui-engine` (BRD) / `client engine` (旧図) | `@zealakit/ui-engine` に統一 |
| ビルドツールチェーン | tsc（大半のリポジトリ） / rslib（datagrid） | 1つの方式に統一し、各リポジトリのアップグレード時に決定 |
| modal 用背景 inert | overlay 内 / engine 内 | 現在は overlay 内に保持（内部参照カウント）、modal レイヤーのみに適用；2つ目のパッケージが modal を必要とした時に engine へ移動。確定済み |
| 並列オーバーレイ（非 modal） | デフォルトを modal と同じにする / 個別の挙動を無効化可能にする | デフォルトは安全な挙動；開発者がレイヤーごとに各オプション（modal, outsidePress, escapeKey）を個別にオフにする。詳細は技術仕様書セクション 4。確定済み |
| API 規約 | type か interface か；関数名；id プレフィックス | interface ではなく type を使用；解放が必要なリソース生成関数は create\* と命名；id には zealakit- プレフィックスを付与。詳細は技術仕様書。確定済み |
