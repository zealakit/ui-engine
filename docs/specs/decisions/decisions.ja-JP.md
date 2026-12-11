# 決定事項レジスタ

`plans/README.md` の決定ゲートに対する回答。ここに記録された決定は実装およびそのテストに対して拘束力を持つ：先にここを変更し、その後コードを変更すること。決定と矛盾する場合は、引き続き `specs/ui-engine-spec.md` の技術仕様書が優先される。

| コード | 決定事項 | 日付 | 備考 |
| --- | --- | --- | --- |
| D1 | 仕様書 §8 の E2–E14 行を記載通りに承認 | 2026-11-23 | 「提案」と記されたすべての行を決定済みとして扱うため、plan 01 で E10–E13 を実装・テストし、plan 02 で E8–E9 をテストする。 |
| D2 | engine は Esc や outside press に対して `preventDefault` や `stopPropagation` を決して呼ばない | 2026-11-23 | `onDismiss` を呼ぶのみ。両方の dismissal リスナーは `passive: true` のままとし、dismiss されたイベントは `defaultPrevented === false` を維持する。**意図的な唯一の例外（D36, plan 15）：** 内部の F6 リージョンコーディネーターは、実際にフォーカスを移動する場合に限り F6/Shift+F6 で `preventDefault` を呼ぶ（§14.6）。 |
| D3 | `outsidePress: false` を持つ `modal` レイヤー：スキップせず停止する | 2026-11-23 | modal は常に outside-press の探索を終了するため、下位のレイヤーは press を受け取らない。 |
| D4 | 親が解放されたが子が `parent-dismissed` を無視した場合 | 2026-11-23 | 子は登録されたまま残り、解放されたレイヤーの親（親がルートだった場合は `null`）に親が付け替えられ、`devWarn` が子ごとに1回警告を報告する。 |
| D5 | `element` が切断（disconnected）されたレイヤーの E10 プルーニング | 2026-11-23 | `release()` と全く同じように扱う：子は最も深いものから順に `parent-dismissed` を受け取る。プルーニングされたレイヤー自身には `onDismiss` は呼ばれず、`devWarn` が1回報告する。`null` に解決されるソースは「まだマウントされていない」と見なし、プルーニングしない。 |
| D6 | 「内側（inside）」の判定方法 | 2026-11-23 | `event.composedPath()` がリージョン要素（`element` に加えて `inside` および子孫リージョン）を含んでいること。これにより Shadow DOM とポータルされた子要素を処理できる。 |
| D7 | 入力前の `getModality()` | 2026-11-24 | `"keyboard"`：ユーザーがポインターを使用するまでフォーカスリングを表示する。 |
| D8 | ページリスナーハブに `focusin` / `focusout` を追加 | 2026-11-24 | はい。それぞれ1つのキャプチャリスナー（両方とも passive）を共有 `listeners` エントリーの任意フィールドとして追加し、古いコピーのドキュメントレコードも引き続き動作するようにする（§3 ルール 2）。 |
| D9 | Tab トラップの可視性チェック（P3：keydown 時のレイアウトループ禁止） | 2026-11-24 | DOM/属性チェックのみで tabbable 候補をクエリし、その後両端から内側に向かって実際の可視性をチェックして最初の可視要素で停止する。 |
| D16 | `outsidePress` 述語が `false` を返した場合 | 2026-11-23 | 「この press は私の外側ではない」を意味する：探索はそのレイヤーで停止し、下位レイヤーは開いたままとなる。`true` を返した場合はデフォルトと同様に dismiss する。 |
| D17 | `"virtual"` モダリティのルール | 2026-11-24 | 同一タスク内に `keydown`/`pointerdown` がないフォーカスは virtual とする。入力ハンドラー内のコードによって移動されたフォーカスはその入力のモダリティを維持する。既知の制限：`await` 後に移動されたフォーカスは virtual として判定される。 |
| D18 | engine を peer として採用する際の overlay バージョン | 2026-11-24 | ユーザーが engine を公開した時点で、パイロット版は `next` 上の overlay プレリリースとして出荷する；最終的な semver はその overlay リリース時に選択する。パイロットブランチ自体は決して公開しない（D23）。 |
| D22 | `activate()` 時にフォーカスが既にコンテナ内にある場合 | 2026-11-24 | そのまま維持し、`initialFocus` をスキップする。 |
| D10 | Announcer のデフォルト設定（`clearAfterMs`, ARIA 属性） | 2026-11-24 | `aria-live` + `aria-atomic="true"`、`role` なし（role="status"/"alert" は一部のスクリーンリーダーで読み上げが重複するため）。`clearAfterMs` のデフォルトは Notice の `CLEAR_DELAY` に合わせて **メッセージ書き込みから 7000 ms 後** とする；Chrono には自動クリアがなかったが、遅いクリアは無害であるため1つのデフォルトで両方に適合する。重複メッセージは Notice の 100 ms バッチ処理ではなく、リージョンをクリアして次フレームで書き込む（仕様書 §6）。 |
| D12 | 1.0 チェックリストのゲートとなるパッケージはどれか？ | 2026-11-24 | **Overlay のみ**（仕様書 §11 が BRD §10.5 に優先する）。omniselect と datagrid の移行は各リポジトリの計画に残し、engine は peer dependencies を通じてそれらに対応済みとする。 |
| D13 | README の言語 | 2026-11-24 | **解決済み（2026-11-24 変更）：** README は英語、ベトナム語（`README_VI.md`）、簡体字中国語（`README_CN.md`）とし、`pnpm readme:check` で強制する。英語ファイルがソースであり、両方の翻訳が一致するまで英語ファイルへの変更は完了と見なさない。`docs/api/` と `specs/` 配下のドキュメントは英語のまま維持する。 |
| D14 | ブラウザサポート声明（Q5） | 2026-11-24 | Baseline "widely available"；README に記載し、plan 10 の Playwright マトリックスで検証する。 |
| D15 | 誰が公開（publish）するか | 2026-11-24 | ユーザーがリリースワークフローをトリガーする；エージェントは決して `npm publish` や `pnpm publish` を実行せず、トークンも保存しない。 |
| D11 | `/position` は `arrow`（および `size`/`hide`/`inline`/`autoPlacement`）を出荷するか？ | 2026-11-24 | いいえ。arrow ミドルウェアを使うのは overlay のみである；engine は `rects` と `shift` を返すため、overlay はそれらから arrow オフセットを計算する。`size`, `hide`, `inline`, `autoPlacement` は利用側で使われていないため対象外とする。スコープ：placement, offset, flip, shift, および計測。 |
| D19 | `computePosition` は同期的か？ | 2026-11-24 | はい：`@floating-ui/dom` の同期コアと同様に、計測 → 計算 → 返却を行う。`autoUpdate`（part 3）のみが長寿命の部分であり、インスタンスごとに保持する（D20）。 |
| D20 | `autoUpdate` リスナーはインスタンスごとかページ全体か？ | 2026-11-24 | floating-ui と同様の **インスタンスごと**：`/position` はページ全体の状態を持たないステートレスなユーティリティであるため（仕様書 §7）、各 `autoUpdate` が自身のリスナーとオブザーバーを所有し、返されたクリーンアップ関数でそれらを削除する（P1/P4）。P2 の単一リスナールールは kernel のリスナーハブにのみ適用される。 |
| D21 | 生成された API リファレンスの配置場所は？ | 2026-11-24 | `docs/api/` は API Extractor モデルから `@microsoft/api-documenter` によって生成されコミットされる；これが `docs/` 内の唯一のコンテンツであり、手動で編集してはならない。API レポートは `etc/` に置き、レビュー用にコミットする。 |
| D24 | Kernel の行カバレッジ閾値 | 2026-11-24 | beta.1 の kernel（subpath 除外）で **89.88%** 行を計測。通常のリファクタリングに少し余裕を持たせるためゲートは **89%** に設定し、テストが増えるにつれて引き上げる。ブランチカバレッジは報告するがゲートにはしない。 |
| D23 | 計画実行中のバージョンと公開 | 2026-11-24 | バージョンは `1.0.0-beta.1`（plan 04-2）に固定し、それ以降のすべての計画で維持する。どの計画もバージョン上げ、公開、タグ付け、プッシュを行わない。 |
| D25 | kernel が存在する今、「まずプリミティブを作り、後で抽出する」をどう適用するか | 2026-11-24 | **ハイブリッド（ユーザー決定）。** 既存の kernel と utilities（layers, focus scopes, scroll lock, ids, announcer, `/pointer`, `/keyboard`, `/position`）は初日から信頼できる唯一の情報源（single source of truth）とし、どのパッケージも独自のコピーを作らない。新しいステートレスな DOM 機能（ドラッグセッション、キャレット矩形、`DataTransfer` 読み取り、IME 変換ガード、activedescendant ナビゲーションなど）のみを先にパッケージの `src/dom/` に構築し、2つ目のパッケージが同じセマンティクスを必要とした時に engine へ移動する（仕様書原則 2）。 |
| D26 | 新しいページ全体の調整状態（ページあたり1つのアクティブドラッグ、F6 フォーカスリージョン）の配置場所 | 2026-11-24 | **最初から engine 内に内部状態として配置（ユーザー決定）：** `specs/protocol-v1.md` に文書化された追加可能な `StateName` とし、quill と datagrid が1つのコーディネーターを共有できるようにする。抽出されるまで公開 API は固定しない；パッケージがそれにアクセスする方法は D36 に従う。 |
| D27 | パッケージの `src/dom/` の可視性 | 2026-11-24 | **厳密に非公開（ユーザー決定）：** どのパッケージの `exports` にも決して含めないため、engine への移動はパッケージユーザーにとって破壊的変更のない内部リファクタリングとなる。 |
| D36 | パッケージが engine 内部コーディネーター（D26）にアクセスする方法 | 2026-11-24 | **専用の `@zealakit/ui-engine/internal` subpath（ユーザー決定）。** `./internal` は薄い `src/internal-api/` フォルダにマップされ、許可リスト上のページ全体コーディネーター（ジェスチャー/ドラッグセッションの claim、F6 フォーカスリージョン）のみをエクスポートする；非公開の `src/internal/` フォルダ（global state, listener hub, validators）は非エクスポートのままにする。すべてのエクスポートには `@internal` タグを付け、ルートバレル、README API 概要、`docs/api` から除外し、SemVer の対象外とする：任意のリリースで変更される可能性がある。パッケージは `globalThis` を直接読む代わりに完全な型付きでこれをインポートする。コーディネーターが2つ以上の利用側で安定したら公開 subpath（例：`/drag`, `/focus`）へ移動し、`/internal` から削除する。仕様書 §2.3 と §9（Package 行）を修正；`check-package`（plan 15）で強制する。**修正（X23, 2026-11-24）：** `/internal` は engine の **minor** リリースでのみ変更され、patch では決して変更されない。`/internal` をインポートするパッケージは peer を `~<minor>`（beta 期間中は厳密に `1.0.0-beta.1`）として宣言する；公開エントリーのみをインポートするパッケージは `^1.0.0-beta.1` を維持する。利用側リポジトリは peer 範囲チェック（`_plans/00-foundation-3.md` の G7）でこれを強制する。 |
| D35 | パッケージの `src/dom/` コードに対するルール | 2026-11-24 | **engine と同じルール（ユーザー確認済み）：** 依存ゼロ、インポート時の `window`/`document` 禁止、CSP セーフな DOM（engine の `check-source` 禁止事項）、`type` エイリアス、`create*` は冪等な `Cleanup` を返す、ページ全体の状態禁止（ページ全体のニーズは engine を経由、D26/D36）、フレームワークのインポート禁止、`exports` への掲載禁止（D27）、TSDoc およびコード付きタイトルのテスト（ルールが存在する場合は engine コード、それ以外は抽出時にリネームされるパッケージコード）、そして TSDoc ヘッダーに plan-14 候補 ID を記載する。 |
| D28 | quill をいつ開始するか | 2026-11-24 | **datagrid の後に順次開始（ユーザー決定）。** datagrid がキーボード、ポインター/ドラッグ、クリップボードの `src/dom/` パターンを確立し、quill がそれらを再利用して2番目の利用側として engine への抽出をトリガーする。 |
| D32 | 汎用 `/drag` subpath を抽出する | 2026-11-27 | **はい。** `createDragSession`, `createAutoScroll`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone` を `@zealakit/ui-engine/drag` 配下で出荷し、あわせて `claimGesture` / `acquireInteractionLock` の公開再エクスポートも行う（R1 の後方互換性のため `1.0.0-beta.1` の間は `/internal` にも残す）。 |
| D31 | 参照カウント付きモーダル背景 inert マネージャー（`createModalBackground`）を抽出する | 2026-11-27 | **はい。** `createModalBackground` をルートバレルで出荷し、追加的な `v1` `"modal-background"` 状態（`WeakMap<Document, ModalBackgroundState>`）を持たせ、ネストされたモーダル間で live region や元の属性を保持したまま非除外の `body` 兄弟要素に `inert` + `aria-hidden="true"` を設定する。 |
| D30 | `createRegion` と `getOwningRegion` を公開ルートへ昇格する（`EQ-32`） | 2026-11-27 | **はい。** `createRegion`, `getOwningRegion`, `RegionHandle`, `RegionOptions` を `@zealakit/ui-engine` ルートから直接エクスポートし、`@zealakit/ui-engine/internal` から削除する（公開前のため非推奨エイリアスは残さない）。 |
