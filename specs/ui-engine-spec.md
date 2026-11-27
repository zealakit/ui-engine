# @zealakit/ui-engine — Đặc tả kỹ thuật

Nov 23, 2026 · @nqhed

## 1. Tổng quan

`@zealakit/ui-engine` là tầng 0 của hệ sinh thái Zealakit headless: một runtime duy nhất trên mỗi trang, điều phối lớp nổi, focus và thông báo cho mọi gói. Tài liệu này là **thiết kế đích**, không mô tả code hiện có. Code đã copy từ `overlay-core` chưa được kiểm nghiệm; khi triển khai, code phải được sửa cho khớp với đặc tả này, không phải ngược lại.

Nguyên tắc thiết kế:

1. **Kernel nhỏ và ổn định.** Kernel là giao thức giữa các gói. Mỗi export của kernel là một cam kết lâu dài.
2. **Chỉ rút khi có từ 2 gói dùng cùng ngữ nghĩa.** Không thêm tiện ích "cho đủ bộ". Không chứa hàm generic kiểu lodash.
3. **Zero-dependency, framework-agnostic, SSR-safe.** Không `dependencies`; không import React/Vue/Svelte; không chạm `window`/`document` lúc import.
4. **Không biết gì về các gói tiêu thụ.** Engine không import bất kỳ gói `@zealakit/*` nào và không có khái niệm "popover", "select", "grid".
5. **Singleton theo trang.** Nhiều bản engine, nhiều framework trên cùng trang vẫn dùng chung một trạng thái (mục 3).

Phạm vi 1.0:

| Thành phần | Lớp | Có trong 1.0.0-beta.1 | Có trong 1.0.0 |
| --- | --- | --- | --- |
| Giao thức trạng thái toàn trang | Kernel | Có | Có |
| Layer stack & dismissal | Kernel | Có | Có |
| Focus scope | Kernel | Có | Có |
| Scroll lock | Kernel | Có | Có |
| Id | Kernel | Có | Có |
| Announcer | Kernel | Không | Có |
| `/pointer`, `/keyboard`, /position | Utility | Không | Có |
| `/p``resence`, `/store` | Utility | Không | Sau 1.0, theo nhu cầu |

## 2. Cấu trúc repo & package

`zealakit` là org trên GitHub và npm. Mỗi gói là một repo riêng trong org; `ui-engine` cũng là một repo riêng. Không dùng monorepo.

### 2.1. Các repo trong org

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

Các repo gói không chứa code của ui-engine. Chúng lấy ui-engine từ npm như mọi thư viện khác.

### 2.2. Khai báo ui-engine ở đâu

| Nơi | Khai trong | Vì sao |
| --- | --- | --- |
| Repo gói (overlay, omniselect...) dùng engine | `devDependencies` | Để build và test trong repo |
| Repo gói, cùng package đó | `peerDependencies` (`^1`) | Báo cho app người dùng biết cần engine, nhưng không tự cài thêm một bản riêng |
| App của người dùng | `dependencies` | Cài đúng một bản engine cho toàn app; mọi gói Zealakit dùng chung bản này |

Gói không dùng engine thì không khai gì. Không gói nào được để engine trong `dependencies` hoặc bundle engine vào `dist` của mình.

**Phạm vi peer khi dùng `/internal` (D36, X23):** gói chỉ dùng entry công khai khai peer `^1.0.0-beta.1`. Gói import `@zealakit/ui-engine/internal` khai peer `~<minor>` — trong giai đoạn beta là **chính xác** `1.0.0-beta.1` — vì `/internal` chỉ được đổi ở minor, không bao giờ ở patch. Nhờ vậy một app không thể tự ý kéo một bản engine minor làm thay đổi coordinator bên dưới một gói đã publish.

Ví dụ `package.json` của `@zealakit/overlay-react`:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

App người dùng:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Khi phát triển engine và một gói cùng lúc, repo gói trỏ tạm vào engine local bằng `pnpm link`, và phải trả về version trên npm trước khi release.

### 2.3. Cấu trúc repo ui-engine

```
ui-engine/
├── src/
│   ├── index.ts         # entry gốc: kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — không export công khai
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # type dùng chung: Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

`package.json` của engine:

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

Quy tắc:

- Engine không có `dependencies`. CI fail nếu trường này khác rỗng.
- Chỉ những gì nằm trong `exports` mới là API công khai. Không import sâu kiểu `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` không bao giờ xuất hiện trong `exports`. Ngoại lệ duy nhất (D36): subpath `./internal` trỏ tới thư mục mỏng `src/internal-api/`, chỉ export các bộ điều phối toàn trang (kéo thả, vùng focus F6) theo danh sách cho phép, gắn `@internal`, không nằm trong barrel gốc và tài liệu công khai, không có cam kết SemVer. Thư mục `src/internal/` vẫn không bao giờ được export.
- Các subpath không import lẫn nhau, trừ `types/` và `internal/`.

## 3. Giao thức trạng thái toàn trang

Mọi trạng thái dùng chung nằm trên `globalThis` dưới một key `Symbol.for` có version. Nhờ đó hai bản engine (cài trùng, hoặc bundle trong hai micro-frontend) vẫn dùng chung một layer stack.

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

Quy tắc:

1. **Danh sách tên đóng.** `StateName` là union cố định. Thêm tên mới được phép trong minor; đổi hoặc xóa tên thì phải tăng `PROTOCOL`.
2. **Cấu trúc trạng thái là một phần của giao thức.** Một bản engine cũ và một bản mới cùng `v1` sẽ đọc trạng thái của nhau. Chỉ được **thêm** trường tùy chọn; không đổi kiểu, không đổi nghĩa, không xóa trường.
3. **Tăng `PROTOCOL` chỉ đi cùng major của engine.** Khi đó `v1` và `v2` tồn tại song song và không thấy nhau. Release note phải nói rõ điều này.
4. **Lazy và SSR-safe.** Trạng thái chỉ được tạo lần đầu dùng. Trên server, mỗi request không được ghi trạng thái DOM vào `globalThis` (layer, focus chỉ được tạo khi có `document`).
5. **Listener hub.** Kernel gắn đúng một listener `keydown` và một `pointerdown` (capture) trên `document` cho cả trang, lưu trong `listeners`. Listener được gỡ khi không còn lớp nào đăng ký.
6. **Phát hiện trùng bản.** Trạng thái `layers` ghi version của engine đã tạo nó. Ở chế độ dev, nếu phát hiện hai version khác nhau cùng dùng thì in cảnh báo một lần.

## 4. Kernel: Layer stack & dismissal

Mọi lớp nổi trên trang (popover, menu, dialog, ô đang sửa của grid, toolbar của editor) đăng ký vào **một** stack. Chỉ stack quyết định lớp nào nhận Esc hay click ngoài; component không tự lắng nghe các sự kiện này.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // vùng thuộc lớp
  parent?: LayerHandle | null;       // cha logic (dùng khi lớp bị portal ra ngoài DOM của cha)
  inside?: ElementSource[];          // vùng khác tính là "bên trong", ví dụ nút trigger
  modal?: boolean;                   // mặc định false; true = chặn click ngoài xuyên xuống lớp dưới (inert nền do overlay lo)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // mặc định true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // mặc định true
    focusOutside?: boolean;          // mặc định false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = lớp dưới cùng
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // gọi khi lớp đóng hoặc unmount
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Ngữ nghĩa:

1. **Thứ tự.** Lớp đăng ký sau nằm trên. `parent` chỉ dùng để biết quan hệ cha–con và vùng "bên trong", không đổi thứ tự.
2. **Vùng bên trong của một lớp** = `element` + `inside` + vùng bên trong của mọi lớp con (kể cả lớp con bị portal).
3. **Esc.** Chỉ lớp trên cùng nhận. Nếu lớp đó có `escapeKey: false`, sự kiện bị nuốt và không lớp nào đóng (E1). Nếu lớp đó có escapeKey: "ignore" thì lớp bị bỏ qua và Esc đi tiếp xuống lớp bên dưới nó (E15). Bỏ qua nếu `event.defaultPrevented` hoặc `event.isComposing` (đang gõ IME).
4. **Click ngoài.** Đi từ lớp trên cùng xuống. Mỗi lớp mà điểm nhấn nằm ngoài vùng bên trong sẽ nhận `outside-press`. Dừng lại ở lớp đầu tiên chứa điểm nhấn, hoặc ở lớp `modal`. Kết quả: click vào vùng trống của trang đóng cả chuỗi menu; click vào lớp cha chỉ đóng lớp con. Lớp có outsidePress: false bị bỏ qua chứ không phải điểm dừng, để lớp bên dưới vẫn đóng được (E16).
5. **Quyết định đóng thuộc về component.** Engine chỉ gọi `onDismiss`. Component tự đổi state và gọi `release()`. Nếu component không đóng, lớp vẫn nằm trong stack.
6. **Đóng dây chuyền.** Khi lớp cha `release()`, mọi lớp con còn mở nhận `parent-dismissed` trước, từ con sâu nhất lên.
7. **Thời điểm lắng nghe.** `pointerdown` ở pha capture trên `document`; `keydown` ở pha bubble để component bên trong (ví dụ ô input) có cơ hội `preventDefault` trước.

&#91;embedded content: luồng dismissal · Esc và click ngoài\]

Esc không bao giờ đóng quá một lớp. Click ngoài có thể đóng nhiều lớp, nhưng dừng ngay ở lớp chứa điểm nhấn hoặc lớp modal.

### Lớp không modal và overlay song song

Mặc định của một lớp modal là chặn toàn bộ phần còn lại: focus bị trap, click ngoài không xuyên xuống, nền bị inert. Một số overlay cần cùng tồn tại với trang (panel ghim, chat bubble, toast có nút): mở ra nhưng vẫn cho tương tác với bên ngoài, đóng bằng nút thủ công. Đây không phải mặc định; dev tự chọn bằng các tuỳ chọn độc lập dưới đây.

| Tuỳ chọn | Mặc định | Overlay song song |
| --- | --- | --- |
| modal | false với popover, true với dialog | false |
| inert nền (do overlay lo, không thuộc engine) | theo modal | không áp dụng |
| trap của focus scope | false, dialog bật | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (hoặc true nếu muốn Esc đóng được) |

Ba quy tắc để overlay song song không phá các lớp khác:

- escapeKey: false vẫn là E1 (nuốt Esc, lớp có việc đang dở). Muốn "Esc không liên quan đến lớp này" thì dùng "ignore".
- outsidePress: false nghĩa là lớp không phải điểm dừng khi duyệt click ngoài, nên popover bên dưới vẫn đóng khi bấm ra ngoài.
- Modal mở lên trên overlay song song thì khoá luôn lớp đó (inert áp dụng cho mọi sibling). Overlay song song mở khi đang có modal phải nằm trong cây của modal, nếu không nó vẫn tương tác được trong lúc phần còn lại bị khoá (E17).

## 5. Kernel: Focus scope

Focus scope giữ focus trong vùng đang thao tác và trả focus về đúng chỗ khi đóng. Các scope cũng xếp thành một stack toàn trang, tách biệt với layer stack nhưng có thể liên kết với một lớp.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab xoay vòng bên trong; mặc định false
  initialFocus?: ElementSource | "first" | "container" | "none"; // mặc định "first"
  returnFocus?: boolean | ElementSource;            // mặc định true: phần tử có focus lúc activate
  layer?: LayerHandle;                              // focus rời scope -> lớp nhận "focus-outside" nếu bật
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// Tiện ích không trạng thái
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// Phương thức nhập liệu gần nhất (cho focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Ngữ nghĩa:

1. **Stack.** Scope vừa activate nằm trên cùng và tạm dừng scope bên dưới. Chỉ scope trên cùng được trap. Deactivate thì scope ngay dưới được khôi phục.
2. **Trả focus.** Phần tử được lưu lúc activate. Khi deactivate, nếu phần tử đó còn trong DOM và focus được thì focus vào đó; nếu không, quy tắc dự phòng ở mục 8.
3. **Không giành focus khi người dùng đã chuyển đi.** Nếu lúc deactivate focus đang ở một phần tử khác ngoài scope (ví dụ người dùng đã click vào ô input khác), không trả focus.
4. **Trap.** Tab ở phần tử cuối quay về phần tử đầu, và ngược lại. Không có phần tử focus được thì giữ focus ở `container` (container cần `tabindex="-1"`).
5. **Modality.** Cập nhật từ `keydown` (keyboard), `pointerdown` (pointer), và focus không có sự kiện nào trước đó (virtual, ví dụ trình đọc màn hình). Dùng chung listener hub của mục 3.

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // trả về hàm mở khóa
```

- Đếm tham chiếu toàn trang: khóa lần đầu mới đổi style, mở khóa lần cuối mới khôi phục. Hai dialog lồng nhau không làm trang cuộn lại khi dialog con đóng.
- Lưu và khôi phục chính xác giá trị `overflow` và `padding-right` cũ của `document.documentElement`; bù độ rộng thanh cuộn để trang không bị nhảy.
- Gọi hàm mở khóa hai lần không được làm đếm âm.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- Bộ đếm toàn trang, dùng chung mọi gói nên id không bao giờ trùng dù trộn framework.
- Không đảm bảo khớp giữa server và client. Adapter dùng cơ chế riêng của framework khi cần SSR (ví dụ `useId` của React) và chỉ dùng `createId` ở client hoặc vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- Một cặp live region toàn trang (`polite` và `assertive`), tạo lười khi gọi `announce` lần đầu, ẩn bằng CSS visually-hidden, gắn vào `document.body`.
- Thông báo giống hệt thông báo trước vẫn phải được đọc lại: xóa nội dung rồi ghi lại ở frame sau.
- `announce` không được lấy focus. Không dùng cho nội dung cần tương tác (đó là việc của component, ví dụ toast có nút).

## 7. Utilities

Utilities không giữ trạng thái toàn trang và có thể đổi nhanh hơn kernel. Mỗi subpath chỉ được thêm khi có từ 2 gói cần.

| Subpath | API dự kiến | Gói cần | Mốc |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — chuẩn hóa chuột phải và nhấn giữ trên cảm ứng | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (mũi tên, Home/End, wrap, orientation, RTL), `createActiveDescendant(opts)` (di chuyển `aria-activedescendant` không cướp DOM focus, `ensureRendered` async + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (gõ nhanh để tìm, reset sau khoảng chờ), `createCompositionGuard(el, { onEnd })` (trạng thái composition của một input: `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (phím tắt đa nền tảng `Mod`, fallback `code`, chặn AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (Window Splitter theo APG). Cả `createRovingFocus` và `createTypeahead` có **index mode** cho bộ sưu tập ảo hóa: `{ count, getItemAt, ensureRendered? }` cho roving và `{ count, getTextAt, onMatch(item \| null, index) }` cho typeahead; chỉ một trong hai mode được truyền (union, `exactOptionalPropertyTypes` từ chối trộn) | omniselect, overlay menu, disclosure, chrono, treeview (ảo hóa), quill (mention menu) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — thay `@floating-ui/dom`. `autoUpdate` đi theo `contextElement` của virtual reference cho scroll/resize và nghe thêm `scroll` của visual viewport (A.1, D11) | overlay, omniselect, chrono-picker, quill toolbar | 1.0 (bắt buộc để overlay bỏ @floating-ui/dom) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` và `waitForExit(el, { timeout?, subtree? })`; chờ animation/transition kết thúc trước khi gỡ khỏi DOM, có timeout an toàn, plus the animation timing types (E37). **Đã build trong beta.1** theo X14 (user OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, plus `claimGesture` / `acquireInteractionLock` re-exports | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (raw `DataTransfer` extraction without DOM HTML parsing + URL scheme validation) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` với `get`, `set`, `subscribe` | các `*-core` | Sau 1.0, chỉ nếu các gói thống nhất được ngữ nghĩa |

Không thuộc engine: grid navigation của datagrid, drag engine của chrono, lexer của pattern-input, và mọi hàm generic không liên quan đến tương tác trình duyệt.

## 8. Quy tắc hành vi biên

Các tình huống dưới đây là nơi các gói hay xử lý lệch nhau. Mỗi dòng là một đề xuất; khi đã chốt, dòng đó trở thành một test case bắt buộc (mục 9).

| # | Tình huống | Quy tắc đề xuất |
| --- | --- | --- |
| E1 | Lớp trên cùng có `escapeKey: false` | Esc bị nuốt, không lớp nào đóng, không truyền xuống lớp dưới (đã chốt) |
| E2 | Esc khi đang gõ IME (tiếng Việt, tiếng Nhật) | Bỏ qua nếu `isComposing` hoặc `keyCode === 229` |
| E3 | Input bên trong lớp tự xử lý Esc (ví dụ xóa ô tìm kiếm) | Input gọi `preventDefault`; engine bỏ qua sự kiện đã bị prevent |
| E4 | Click vào trigger của chính lớp đang mở | Không tính là click ngoài nếu trigger nằm trong `inside`; component tự toggle. Tránh lỗi đóng rồi mở lại ngay |
| E5 | Click ngoài nhưng là nút chuột phải hoặc nút giữa | Chỉ nút chính (`button === 0`) hoặc cảm ứng mới tính là click ngoài. Chuột phải ngoài lớp sẽ mở menu mới; menu mới đăng ký lớp của nó và menu cũ đóng qua `parent-dismissed` hoặc bởi component |
| E6 | Nhấn bắt đầu trong lớp, kéo và thả ra ngoài (bôi đen văn bản) | Không đóng: chỉ xét vị trí `pointerdown` |
| E7 | Click vào thanh cuộn của trang | Không đóng nếu điểm nhấn nằm ngoài `clientWidth`/`clientHeight` của `documentElement` |
| E8 | Click vào iframe khác nguồn | Không nhận được `pointerdown`. Chỉ lớp có `focusOutside: true` mới đóng (qua blur) |
| E9 | Phần tử cần trả focus đã bị gỡ khỏi DOM | Thử lần lượt: `container` của scope ngay dưới, `container` của lớp cha, `document.body`. Không ném lỗi |
| E10 | Lớp bị unmount mà không gọi `release()` | Khi xử lý sự kiện, engine tự gỡ lớp có `element` không còn `isConnected` và cảnh báo ở dev |
| E11 | Hai lớp đăng ký trong cùng một frame | Thứ tự theo lần gọi `createLayer`, không theo thứ tự DOM |
| E12 | Lớp con bị portal ra `body` | Vẫn là bên trong của cha nhờ `parent`. Click vào con không đóng cha |
| E13 | Ô đang sửa của datagrid là một "lớp" dù không nổi | Được phép: mọi trạng thái có thể thoát bằng Esc đều đăng ký lớp. Đây là điều kiện để kịch bản Esc 3 tầng hoạt động |
| E14 | Hai bản engine khác version nhưng cùng `v1` | Dùng chung trạng thái; cảnh báo ở dev (mục 3) |
| E15 | Lớp trên cùng có escapeKey: "ignore" (overlay song song) | Lớp bị bỏ qua khi xét Esc; Esc đi xuống lớp kế tiếp nhận Esc. Khác E1: không nuốt |
| E16 | Lớp trên cùng có outsidePress: false | Bị bỏ qua khi duyệt click ngoài, không làm điểm dừng; lớp bên dưới vẫn nhận outside-press nếu điểm nhấn nằm ngoài vùng của nó |
| E18 | Hai chỗ cùng vượt ngưỡng di chuyển trên một `pointermove` | Listener chạy trước thắng (§13.3); chỗ còn lại nhận `null` và không được bắt đầu kéo (đã chốt) |
| E19 | Phần tử của chủ gesture bị gỡ giữa lúc kéo mà không `release()` | Bị dọn theo §13.6; lần claim sau thành công, dev cảnh báo một lần (đã chốt) |
| E20 | F6 khi focus đang ở trong iframe khác nguồn | Trang cha không nhận được phím nên không có gì xảy ra; không có workaround (đã chốt) |
| E21 | Phần tử của một region bị gỡ mà không `release()` | Bị dọn ở lần F6, `getOwningRegion` hoặc `update()` kế tiếp, dev cảnh báo một lần (kiểu E10, đã chốt); vùng chưa từng mount thì không bị dọn (chờ portal hoặc render lười) |
| E17 | Overlay song song mở khi đang có lớp modal | Phải nằm trong cây của modal (hoặc được loại khỏi danh sách inert); nếu không vẫn tương tác được trong lúc nền bị khoá. Modal mở lên trên overlay song song thì khoá luôn nó |
| E22 | Vùng focus nằm trong shadow root, và thứ tự F6 giữa các shadow host | Chủ sở hữu và thứ tự F6 đi theo **cây composed**. Một target nằm trong shadow root thuộc vùng trong cùng mà phần tử của nó chứa chuỗi host của target. Hai vùng ở hai shadow tree khác nhau được sắp theo host ngoài cùng mà chúng chia sẻ một tree, rồi theo vị trí trong host đó (đã chốt) |
| E23 | `setPointerCapture` trước khi claim gesture | Chỉ capture **sau** khi `claimGesture` thành công. Session capture trước sẽ phá §13.3 vì mọi `pointermove` sau đó bị retarget về nó, nên phần tử trong không bao giờ thấy ngưỡng (đã chốt) |
| E24 | Nơi phát hiện ngưỡng di chuyển | Nghe trên **chính phần tử của gesture** (pha bubble) hoặc trên capture target, không bao giờ trên `window`/`document`. `window` chỉ được dùng cho `blur` làm tín hiệu huỷ (đã chốt) |
| E25 | Ưu tiên tay nắm khi gesture lồng nhau | Phần tử có `data-zealakit-gesture-handle="<owner>"` thuộc về component tên `<owner>`. Một session bỏ qua `pointerdown` mà `composedPath()` gặp tay nắm của owner khác **trước** root của chính nó. Nhờ đó thanh tiêu đề dashboard hoặc separator của pane thắng phần nội dung bên trong (đã chốt) |
| E26 | Drag native của trình duyệt chen vào pointer session | Tay nắm kéo pointer đặt `draggable="false"` trên chính nó và trên ảnh bên trong. Một `dragstart` native xảy ra trong session thì huỷ session với lý do `"native-drag"` (đã chốt) |
| E27 | Một lần di chuyển mới đến trong khi `ensureRendered` của lần trước chưa xong | Lần mới thắng: focus đang chờ của lần cũ bị huỷ, chỉ index mới nhất được focus sau khi render (đã chốt) |
| E28 | `count` của bộ sưu tập giảm xuống dưới index đang active | Index active được kẹp về item được bật cuối cùng; `count === 0` thì không còn index active (`-1`) (đã chốt) |
| E32 | `waitForExit` khi phần tử không có animation nào | Resolve ngay trong cùng task, không chờ timeout (đã chốt) |
| E33 | `waitForExit` khi animation chạy vô hạn (`iteration-count: infinite`) | Animation vô hạn bị bỏ qua (không có `endTime` hữu hạn); chỉ timeout an toàn mới resolve (đã chốt) |
| E34 | `cancel()` trong `createPresence` khi exit đang chờ | `onExitComplete` không được gọi; lần `exit()` sau bắt đầu lại từ đầu (đã chốt) |
| E35 | Phần tử bị gỡ khỏi DOM giữa lúc chờ exit | Timeout an toàn resolve; `onExitComplete` chạy đúng một lần. Không đọc layout sau khi phần tử mất kết nối (đã chốt) |
| E36 | `prefers-reduced-motion: reduce` | Presence không đổi hành vi của nó: package quyết định animation (thường là bỏ), presence chỉ chờ cái đang chạy. Hết animation ngay thì resolve ngay (E32) (đã chốt) |
| E37 | Animation timing types shared by components | `/presence` exports `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` and `ResolvedAnimationTiming` as types only (no runtime code). Each component sets its own defaults and extends them with its own fields |
| E30 | Phím đến ngay sau `compositionend` (Safari gửi `compositionend` trước `keydown` của Enter chốt) | `justEnded(event)` trả `true` cho phần còn lại của **task hiện tại** và tự xoá ở task kế tiếp. Consumer bỏ qua phím đó khi `composing` hoặc `justEnded` đúng (đã chốt) |
| E31 | Nhiều nơi cần định nghĩa "đang gõ IME" | Một định nghĩa duy nhất trong `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), dùng cho Escape (E2), typeahead và `createCompositionGuard`; không nơi nào tự viết lại phép so sánh (đã chốt) |
| E29 | Typeahead ở index mode | Tìm từ `activeIndex + 1`, quấn đúng một vòng, không quét quá `count` item cho một phím; `onMatch` nhận `item === null` vì phần tử có thể chưa render. Khi item active chưa render, roving giữ `tabindex="0"` trên container để Tab quay lại được (đã chốt) |
| E38 | Pure drag helpers (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Work in Node/SSR without DOM and handle negative coordinates and RTL deterministically |
| E39 | `getDropZone` partitioning | Splits `"before"` / `"after"` (50/50 when `inside: false`) or `"before"` / `"inside"` / `"after"` (middle `insideRatio`, default `0.5`, when `inside: true`), flipping `"before"` / `"after"` on horizontal axis in RTL |
| E40 | `createAutoScroll` stateless frame behavior | Never starts its own `requestAnimationFrame` loop (`NP9`); scrolls nearest scrollable ancestor or explicit container by edge distance and stops on `stop()` |
| E41 | Scale-corrected drag deltas and click suppression | Divides pointer deltas by CSS transform scale on `element` and suppresses the trailing `click` after a completed drag |
| E42 | Drag cancel triggers | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape on the temporary layer, native `dragstart` (E26), or element disconnect cancels the session, releases claim/lock/layer, and calls `onCancel(reason)` once |
| E43 | `createActiveDescendant` keeps DOM focus on container | Moving active index updates `container.setAttribute("aria-activedescendant", id)` and removes it when cleared (`index === -1`) while `document.activeElement` stays on `container` |
| E44 | `createActiveDescendant` scroll-into-view | Scrolls `getItemAt(index)` into view with `block: "nearest"` / `inline: "nearest"` without stealing DOM focus, and respects `scrollIntoView: false` |
| E45 | `createActiveDescendant` IME composition guard | Keys during active IME composition (`isImeComposing(event)`) are ignored without changing `aria-activedescendant` |
| E46 | Cross-layout `matchShortcut` | Matches letters case-insensitively, falls back to `event.code` for digits/punctuation on non-Latin layouts, maps `Mod` to `metaKey` on macOS or `ctrlKey` otherwise, ignores Windows/Linux `AltGr`, dead keys, and `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | Handles `ArrowUp`/`ArrowDown` (`horizontal`) or `ArrowLeft`/`ArrowRight` with RTL swap (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, optional `Enter` toggle, updates `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ignores IME, and prevents default only when handled |
| E48 | `createModalBackground` ref-counted inert manager | Marks non-exempt top-level `document.body` siblings with `inert` and `aria-hidden="true"`, exempts live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), non-visual tags (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`), and optional `exempt` elements; nested modals stack boundaries and restore prior attributes cleanly (idempotent release) |
| E49 | `readDataTransfer` raw payload extraction | Returns `{ files, text, html, uriList, custom, truncated }` from `DataTransfer` (deduplicating `files` vs `items` `getAsFile()`), caps text/html at `maxTextLength` (default 10 MB), and never parses HTML in DOM (`NS8`) |
| E50 | `isSafeUrlScheme` URL validation | Strips ASCII whitespace/control chars, decodes HTML entities and percent-encoding once, allows `http`/`https`/`mailto`/`tel`/relative/`#hash`, allows `data:image/(png\|jpeg\|gif\|webp)` only when `allowDataImage: true`, and rejects `javascript:`/`vbscript:`/`data:text/html` (`NS9`) |

## 9. Kiểm thử bắt buộc

Test là tài liệu sống của đặc tả này: mỗi quy tắc ở mục 4, 5, 6 và mỗi dòng đã chốt ở mục 8 có ít nhất một test mang cùng mã.

| Tầng | Công cụ | Phạm vi |
| --- | --- | --- |
| Unit | `node:test` + happy-dom (như overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state; các dòng E1–E14 |
| Trình duyệt thật | Playwright: Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), thanh cuộn (E7), iframe (E8) — những thứ happy-dom mô phỏng không đúng |
| Giao thức | Unit | Hai bản engine nạp riêng (hai module instance) cùng dùng một stack; `v1` và `v2` không thấy nhau |
| SSR | Node không có DOM | Import mọi entry không ném lỗi, không ghi gì vào `globalThis` |
| Package | Script CI | `dependencies` rỗng; `exports` không lộ `src/internal/` (chỉ `./internal` → `src/internal-api/` theo D36); ngân sách dung lượng từng entry; không có export không ai dùng (knip) |
| Tree-shake | Bundle thử bằng esbuild | Chỉ import `createId` thì bundle không chứa layer hay focus |

Kịch bản tích hợp (chạy ở repo engine bằng component giả lập, không phụ thuộc gói thật):

1. Ba lớp lồng nhau (editor → ô đang sửa → dropdown): 3 lần Esc đóng đúng thứ tự, focus về đúng chỗ sau mỗi lần.
2. Click vào lớp giữa chỉ đóng lớp trên cùng; click vào vùng trống đóng cả ba.
3. Dialog modal lồng dialog modal: scroll lock giữ đến khi dialog ngoài cùng đóng; Tab không thoát ra dialog ngoài khi dialog trong đang mở.

## 10. Yêu cầu chất lượng

Mỗi yêu cầu có cách kiểm tra cụ thể để CI tự chặn. Con số ghi "đề xuất" sẽ được chốt sau khi đo bản build sạch đầu tiên.

### 10.1. Security

| Mã | Yêu cầu | Cách kiểm tra |
| --- | --- | --- |
| S1 | Không dùng `innerHTML`, `outerHTML`, `insertAdjacentHTML`. Announcer chỉ ghi qua `textContent` (chống XSS khi app đưa nội dung người dùng vào thông báo) | Lint chặn các API này |
| S2 | Không `eval`, `new Function`, không chèn thẻ `<style>`. Style chỉ đặt qua CSSOM (`el.style.overflow = ...`), không qua `setAttribute('style')`. Nhờ đó engine chạy được với CSP chặt (không cần `unsafe-inline`) và Trusted Types | Test e2e chạy dưới header CSP nghiêm ngặt |
| S3 | Trạng thái trên `globalThis` dùng `Map` hoặc `Object.create(null)`. Đọc trạng thái do bản engine khác ghi phải kiểm tra cấu trúc trước khi dùng. Không lưu dữ liệu nhạy cảm ở đó, vì mọi script trên trang đều đọc được `Symbol.for` | Unit test với trạng thái bị ghi sai cấu trúc |
| S4 | Chuỗi cung ứng: zero dependency, không script `postinstall`, publish từ GitHub Actions với `--provenance`, bật 2FA cho org npm | CI kiểm tra `package.json`; cấu hình org |

### 10.2. Performance

| Mã | Yêu cầu | Cách kiểm tra |
| --- | --- | --- |
| P1 | Không có lớp nào đăng ký thì engine không chạy gì: không listener, không timer | Test đếm listener về 0 sau khi `release` hết |
| P2 | Mỗi loại sự kiện chỉ có một listener cho cả trang. Listener không cần `preventDefault` thì đặt `passive` | Unit test listener hub |
| P3 | Đường nóng (`keydown`, `pointerdown`) không đọc layout trong vòng lặp. Tối đa một lần đọc (kiểm tra thanh cuộn, E7), và đọc hết trước khi ghi | Review code; Performance panel trên datagrid lớn |
| P4 | Không rò bộ nhớ: đăng ký rồi gỡ 10.000 lớp xong thì stack rỗng, không còn tham chiếu tới element | Unit test và heap snapshot trong e2e |
| P5 | Import không có side effect; tree-shake được theo từng subpath | Bundle thử bằng esbuild (mục 9) |
| P6 | Đo và theo dõi dung lượng từng entry để phát hiện tăng bất thường. Không chặn release vì dung lượng; ưu tiên ít lỗi hơn kích thước | `size-limit` hoặc `size-budgets.json` trong CI |
| P7 | Benchmark của datagrid không chậm đi sau khi chuyển sang engine | Benchmark có sẵn trong repo datagrid |

### 10.3. Quality

| Mã | Yêu cầu | Cách kiểm tra |
| --- | --- | --- |
| Q1 | TypeScript `strict` cộng `exactOptionalPropertyTypes`. Không `any` trong API công khai. Thống nhất dùng `type`, không dùng `interface` | `tsc`, lint |
| Q2 | API công khai bị khóa: mọi thay đổi chữ ký đều hiện ra trong PR | API Extractor sinh file báo cáo API; CI fail khi file thay đổi mà không có changeset |
| Q3 | `exports` và `.d.ts` đúng cho ESM, TypeScript và bundler | `publint` và `@arethetypeswrong/cli` trong CI |
| Q4 | Mỗi quy tắc trong đặc tả có test mang cùng mã. Độ phủ kernel ≥ 90% dòng (đề xuất) | `node --test --experimental-test-coverage` |
| Q5 | Chạy đúng trên Chromium, Firefox, WebKit. Phạm vi hỗ trợ trình duyệt ghi rõ (ví dụ Baseline "widely available") | Playwright matrix |
| Q6 | Cảnh báo dev bị loại hoàn toàn khỏi bản production | Bundle thử ở chế độ production, kiểm tra không còn chuỗi cảnh báo |
| Q7 | Không có export thừa | knip trong CI |
| Q8 | Mọi export có TSDoc; API reference sinh tự động | Lint TSDoc |
| Q9 | Mỗi release có changeset, theo semver | changesets |

## 11. Tiêu chí release

**1.0.0-beta.1: kernel dùng thử.** API còn được phép đổi.

- [ ] Code kernel khớp với mục 3–6 (code copy từ overlay-core đã được rà soát và sửa theo đặc tả).
- [ ] Build sạch, typecheck sạch, không còn file thừa (type positioning, animation).
- [ ] Unit test cho layer stack, focus scope, scroll lock, id, global-state pass.
- [ ] `package.json` bỏ `private`, có README ngắn và LICENSE.
- [ ] Publish lên npm dưới tag `next`.

**1.0.0: khóa giao thức.** Sau mốc này mọi thay đổi API kernel là breaking.

- [ ] Mọi dòng ở mục 8 đã chốt và có test.
- [ ] Có announcer, `/pointer`, `/keyboard`, /position; overlay đã bỏ @floating-ui/dom.
- [ ] Test trình duyệt thật pass trên Chromium, Firefox, WebKit.
- [ ] Ba kịch bản tích hợp ở mục 9 pass.
- [ ] Ít nhất một gói thật (overlay) đã chuyển sang engine bản `next` mà không phải đổi API kernel.
- [ ] Dung lượng từng entry đã được đo và ghi trong README.
- [ ] API reference sinh từ TSDoc.

## 12. Quyết định thiết kế

| Chủ đề | Quyết định | Trạng thái |
| --- | --- | --- |
| `/position` và zero-dependency | Đảm bảo zero-dependency toàn hệ. `/position` thuộc 1.0; overlay phải bỏ `@floating-ui/dom` trước khi engine lên 1.0 | Đã chốt |
| Tiền tố id | `zealakit-` (viết rõ tên để ít trùng với thư viện khác) | Đã chốt |
| E1: lớp trên cùng tắt Esc | Nuốt sự kiện, không truyền xuống lớp dưới. Lý do: lớp con tắt Esc thường vì có việc đang dở (form chưa lưu, thao tác kéo thả); nếu Esc rơi xuống đóng lớp cha thì lớp con cũng mất theo, đúng điều nó muốn chặn | Đã chốt |
| Dung lượng | Càng nhỏ càng tốt, nhưng ưu tiên chất lượng và ít lỗi. Đo và theo dõi, không chặn release vì dung lượng | Đã chốt |
| Tên hàm | Thống nhất tiền tố `create*` cho hàm tạo tài nguyên cần giải phóng: `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. Hàm hành động hoặc truy vấn giữ động từ: `announce`, `getTopLayer`, `subscribeLayers` | Đã chốt |
| Background inert cho modal | Để trong overlay, có đếm tham chiếu nội bộ, vì hiện chỉ overlay tạo modal (quy tắc từ 2 gói trở lên). Chuyển vào engine khi gói thứ hai cần modal; đó là thay đổi cộng thêm ở minor, không phá API. Inert chỉ áp dụng cho lớp modal | Đã chốt |

## 13. Bộ điều phối nội bộ: gesture (D26, D36)

`@zealakit/ui-engine/internal` giữ trạng thái `gestures` để cả trang chỉ có một gesture đang hoạt
động (kéo thả, resize cột, kéo block). Gói dùng nó qua subpath nội bộ, không đọc `globalThis`.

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

Quy tắc:

1. **`§13.1` Một chủ mỗi trang.** Trạng thái nằm trên `globalThis` dưới key protocol `v1`, nên mọi
   bản engine trên trang dùng chung một chủ.
2. **`§13.2` `claimGesture(options)` trả về claim khi chưa có chủ, ngược lại `null`.** Ai claim
   trước thắng; không có preemption.
3. **`§13.3` Claim ở sự kiện đã vượt ngưỡng di chuyển, từ listener bubble.** Nhờ vậy phần tử
   tương tác trong cùng (tay nắm resize trong một block của editor) claim trước, gesture ngoài
   nhận `null`.
4. **`§13.4` `claim.release()` idempotent.** Release một claim cũ (chủ đã đổi) không làm gì.
5. **`§13.5` `cancelActiveGesture(reason)` gọi `cancel` của chủ đúng một lần rồi xóa chủ.** Nếu
   `cancel` ném lỗi thì báo qua `reportLayerError` và chủ vẫn bị xóa.
6. **`§13.6` Claim có `element` đã từng kết nối rồi mất kết nối mới bị dọn ở lần
   `claimGesture`, `getActiveGesture` hoặc `cancelActiveGesture` kế tiếp** (kiểu E10, dev cảnh báo
   một lần). Claim chưa từng mount thì vẫn là chủ: nó chỉ kết thúc bằng `release()` hoặc
   `cancelActiveGesture`, vì phần tử có thể mount sau (portal, render lười).

Bộ điều phối **không thêm listener và không thêm timer** (P1). Pointer event, Escape (qua một lớp
tạm) và `pointercancel` thuộc về drag session trong gói.

### `§13.7` Khoá tương tác toàn trang (interaction lock)

Khi một gesture chạy, con trỏ và việc bôi đen văn bản là hiệu ứng **toàn trang**. Nếu mỗi gói tự
lưu và khôi phục `body.style`, hai gesture lồng nhau (hoặc hai bản engine) sẽ ghi đè giá trị của
nhau và để lại trang bị khoá. Vì vậy nó là trạng thái nội bộ của engine, đếm tham chiếu như scroll
lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // ví dụ "grabbing", "col-resize"
  userSelect?: string | null;  // mặc định "none"
  gestureId?: string | null;   // claim mà lock này thuộc về
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

Quy tắc:

1. `acquireInteractionLock` lần đầu lưu giá trị hiện có của `document.documentElement` (cursor) và
   `body` (`user-select`, `-webkit-user-select`); các lần sau chỉ tăng bộ đếm. Mỗi lock giữ yêu cầu
   của mình trong `owners`; lần `update`/`acquire` sau thắng khi ghi style.
2. Style chỉ được ghi bằng CSSOM `style.setProperty(name, value, "important")`. Không
   `setAttribute("style")`, không `cssText` (S2).
3. `release()` lần cuối khôi phục **chính xác** giá trị đã lưu, kể cả giá trị rỗng và độ ưu tiên
   ban đầu. `release()` idempotent; gọi thừa không làm bộ đếm âm.
4. Lock có thể khai `gestureId`. Khi `cancelActiveGesture` chạy, hoặc §13.6 dọn owner, các lock của
   gesture đó được nhả theo.
5. Không listener, không timer (P1). SSR: không chạm `document` khi chưa có.
6. Validator (S3) cho state đọc từ `globalThis`; state sai cấu trúc bị thay thế kèm cảnh báo dev.

## 14. Bộ điều phối nội bộ: vùng focus F6 (D26, D36)

Trạng thái `regions` giữ cây vùng focus và vùng nào đang sở hữu bàn phím. Gói dùng nó qua
`@zealakit/ui-engine/internal`.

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

Quy tắc:

1. **`§14.1` `createRegion({ element, parent?, label? })` đăng ký một vùng và trả về
   `{ id, update(), release() }`.** `release()` idempotent và chuyển liên kết `parent` của các
   vùng con lên vùng cha của vùng bị gỡ (cùng ý D4). `update()` phân giải lại `element` (gọi getter
   một lần): nếu vùng đã từng kết nối mà phần tử giờ mất thì vùng bị gỡ kèm một cảnh báo dev
   (E21); vùng chưa từng mount thì được giữ; `update()` là no-op sau `release()` và sau khi vùng đã
   bị gỡ.
2. **`§14.2` `getOwningRegion(target)` trả về vùng đã đăng ký trong cùng nhất mà phần tử của nó
   chứa `target`.** Vùng con được portal vẫn được tìm thấy nhờ chính phần tử của nó, nên `parent`
   không tham gia vào việc xác định chủ. `null` khi không có.
3. **`§14.3` F6 chuyển focus tới vùng kế tiếp, Shift+F6 tới vùng trước, theo thứ tự tài liệu của
   phần tử vùng** (theo không gian, khác thứ tự lớp E11), có wrap. Vùng lồng nhau nằm trong cùng
   một vòng lặp phẳng. Ngoại lệ: vùng khai báo `parent` (khi vùng cha đã đăng ký và cùng document)
   được thăm ngay sau vùng cha, theo thứ tự tài liệu giữa các vùng con của cùng cha đó, thay vì
   theo vị trí tài liệu của chính nó; nhờ vậy vùng được portal ra `body` vẫn nằm cạnh vùng đã mở
   nó. Khi vùng cha bị `release()`, liên kết `parent` của vùng con chuyển lên (§14.1), và nếu không
   còn cha thì vùng con trở lại theo thứ tự tài liệu.
4. **`§14.4` Đích focus trong một vùng là phần tử được focus gần nhất nếu còn focusable, nếu không
   là phần tử tabbable đầu tiên, nếu không là chính phần tử vùng** (cần `tabindex="-1"`).
5. **`§14.5` Khi có lớp modal đang mở, F6 chỉ lặp trong các vùng nằm trong phần tử của modal trên
   cùng.**
6. **`§14.6` F6 bị bỏ qua khi `defaultPrevented`, khi đang gõ IME (`isImeComposing`), và khi chưa
   có vùng nào.** Khi được xử lý, nó gọi `preventDefault` (để trình duyệt không chuyển focus sang
   UI của nó). Đây là chỗ duy nhất engine prevent default, ghi cạnh D2.
7. **`§14.7` Bộ điều phối dùng hub sẵn có: một subscription `keydown` và một `focusin` (cho
   `lastFocused`), gắn từ vùng đầu tiên và gỡ ở vùng cuối cùng** (P1, P2). Không đổi protocol của
   `listeners`.
8. **`§14.8` Vùng ở các document khác nhau (iframe) độc lập: mỗi `Document` có vòng lặp riêng.**
   Hub chỉ nghe trên document nơi bản engine đang chạy, nên iframe tự lặp vùng của nó qua bản engine
   trong iframe và trang cha không bao giờ thấy phím đó (khớp E20). Vùng có phần tử thuộc document
   khác bị bỏ qua khi lặp.

## 15. `/floating`: panel anchored to an element (00-E3, FQ1–FQ7)

Public subpath `@zealakit/ui-engine/floating`. `createFloating` places a panel beside an anchor,
moves it to a portal target while open, dismisses it through one non-modal layer, and closes it
after its exit animation. Its implementation lives in `src/internal/` and `src/floating/` (the
subpath imports only its own files, `types/` and `internal/`).

| Code | Rule |
| --- | --- |
| F1 | Nothing listens while closed. `destroy()` leaves no listener, layer or observer |
| F2 | `open()` moves the panel to the portal target (`"auto"`: the innermost open modal layer that contains the anchor, else `document.body`; `null`: in place; an element: as given), starts `autoUpdate` and creates one non-modal layer. A repeated `open()` does nothing |
| F3 | Escape closes only this panel, reporting `escape-key`. `escapeKey: "ignore"` lets Escape pass to the layer below |
| F4 | An outside press closes this panel with `outside-press`. A press inside the anchor, the panel or `inside` does not |
| F5 | `close()` waits for the exit animation, then moves the panel back to its place. It resolves after the restore. A second `close()` while closing returns the same pending exit, also when called from inside `onOpenChange(false)`; the wait for the animation starts after that callback returns |
| F6 | `open()` during an exit cancels the pending restore; the panel stays in the portal |
| F7 | `parent` links a child floating panel to a parent `FloatingHandle` or `LayerHandle`. Closing or releasing the parent closes open children with `"parent-dismissed"`, and presses inside a child count as inside the parent (E12) |
| F8 | `restoreFocus` returns focus after a close by Escape or outside press, or when focus was inside the panel |
| F9 | `destroy()` while open releases everything, restores the panel and does not call `onOpenChange` |
| F10 | `onOpenChange` is called once per change of open state; a closed panel reports its reason once |
| F11 | `resolvePortalTarget(anchor)` returns the target `"auto"` uses: the content of the innermost open modal layer containing the anchor, else `document.body`; `null` without a document. A framework renders into it and passes `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` names a static `body`, `td`, `th` or
`table`, which contain no absolute child. These are skipped; an unpositioned document element
stands for the initial containing block (viewport rect plus page scroll). The page scroll is
never added on top of a body or html rect, which already includes it.
