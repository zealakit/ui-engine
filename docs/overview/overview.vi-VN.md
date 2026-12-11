# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Kernel không phụ thuộc framework, được các gói Zealakit UI dùng chung: một runtime duy nhất cho cả trang, điều phối layer dismissal, focus scope, scroll lock và id cho mọi bản sao engine trên trang. Không có runtime dependency, không có framework runtime, không có styling.

Trạng thái: **`1.0.0-beta.3` — bản beta thử nghiệm; API có thể thay đổi cho đến `1.0.0`.** Đặc tả kỹ thuật và các quyết định trong quá trình triển khai nằm trong [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` là kernel và bộ tiện ích không phụ thuộc framework để xây dựng overlay, menu và các UI phân lớp khác. Đây không phải thư viện component: gói không có component, CSS hay adapter framework nào. Chỉ cần cài một lần cho mỗi trang; các gói Zealakit dùng nó như peer dependency.

## API reference

Bắt đầu với [Hướng dẫn tích hợp](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) và [Agent Skill (EN)](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Mọi export công khai đều có TSDoc và được theo dõi trong API report tại [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (mỗi subpath một file). Contract toàn trang giữa các bản sao engine được ghi lại trong [`docs/specs/protocol-v1/protocol-v1.vi-VN.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.vi-VN.md).

Các entry công khai: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag` và `/clipboard`. Entry `@zealakit/ui-engine/internal` chỉ dành cho các gói Zealakit: không có cam kết SemVer và không được tài liệu hóa ở đây.

## Install

Trong ứng dụng, cài engine một lần cạnh các gói Zealakit mà nó hỗ trợ:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Trong một gói dùng engine, khai báo nó là peer **và** dev dependency, không bao giờ là dependency thường:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

Ứng dụng sở hữu bản cài duy nhất. Không gói nào được đưa engine vào `dependencies` hoặc bundle nó vào `dist` của mình. Giữ tối đa một bản cài; xem phần tiếp theo.

## One engine per page

State toàn trang nằm trên `globalThis` dưới các key `Symbol.for` có version, không nằm trong biến module. Vì vậy hai bản sao engine (cài trùng, hai micro-frontend) dùng chung một layer stack, một focus stack, một scroll-lock count và một id counter.

`v1` trong mỗi key là version **protocol**. Các bản sao dùng chung protocol cũng dùng chung state; shape của state chỉ thêm field tùy chọn. Protocol chỉ tăng version khi có major mới của engine, và khi đó bản cũ và bản mới không còn thấy nhau. Nếu hai version engine dùng chung `v1`, engine cảnh báo một lần trong development để dễ phát hiện bản cài bị trộn.

## Trust model

State toàn trang dưới `Symbol.for("@zealakit/ui-engine/v1/...")` có thể bị mọi script cùng origin ghi vào. Các validator bảo vệ engine khỏi shape thiếu hoặc sai — kể cả state do bản sao khác hoặc version cũ ghi — chứ không chống lại code độc hại. Vì vậy protocol giả định code cùng origin là đáng tin cậy; không chạy script không tin cậy trên cùng origin.

## API overview

Mọi thứ bên dưới được export từ package root, với TSDoc và ví dụ trong phần khai báo type.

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

Mọi bề mặt nổi — popover, menu, dialog, một ô grid đang được edit — đều đăng ký một layer trên một stack duy nhất của cả trang. Chỉ stack quyết định Escape và outside press đóng gì, nên component không bao giờ tự gắn document listener.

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

`onDismiss` là tín hiệu duy nhất: engine không bao giờ tự đóng layer thay bạn (§4 rule 5). Escape đóng tối đa một layer mỗi lần nhấn; một outside press có thể đóng nhiều layer, dừng ở layer dưới con trỏ hoặc ở layer modal.

Tùy chọn dismissal và công thức cho overlay song song (không modal):

| Tùy chọn | Mặc định | Overlay song song |
| --- | --- | --- |
| `modal` | `false` (dialog truyền `true`) | `false` |
| Background inert | việc của overlay, theo `modal` | không áp dụng |
| `trap` trên focus scope được liên kết | `false`; dialog bật nó | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (hoặc `true` để đóng bằng Escape) |
| `dismiss.focusOutside` | `false` | `false` |

Ba quy tắc giữ cho overlay song song không phá layer khác: `escapeKey: false` nuốt Escape (E1) trong khi `"ignore"` chuyển nó xuống dưới (E15); `outsidePress: false` bị bỏ qua, không phải điểm dừng (E16); một modal mở phía trên overlay song song sẽ khóa overlay đó (E17).

### Layer stack recipes

Ba mẫu bao phủ phần lớn consumer: toolbar neo vào editor, thao tác kéo hoạt động như một lớp tạm, và panel nằm trong native top layer của trình duyệt. Các gói Zealakit dùng một internal gesture claim để mỗi trang chỉ có một thao tác kéo.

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

Focus scope đưa focus vào khi activate, tùy chọn trap Tab, và trả focus khi deactivate.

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

Việc trả focus bị bỏ qua khi người dùng đã di chuyển ra ngoài scope (§5 rule 3). `getModality()` báo loại input gần nhất (`"keyboard"`, `"pointer"`, `"virtual"`) để style focus ring; `subscribeModality` theo dõi thay đổi.

`createRegion({ element, parent, label })` và `getOwningRegion(target)` đăng ký vùng F6 từ root entry (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Đếm reference trên toàn trang và trên mọi bản sao engine: lock đầu tiên ẩn overflow trên `documentElement` và bù scrollbar, unlock cuối cùng khôi phục đúng `overflow` và `padding-right` inline trước đó (kể cả `!important`).

`createModalBackground(roots, { exempt })` cũng đếm reference theo từng tài liệu (E48), đặt `inert` và `aria-hidden="true"` lên các phần tử ngang cấp trong `body` ngoài vùng ngoại lệ, giữ nguyên live region và khôi phục thuộc tính gốc khi dọn dẹp.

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

Một cặp live region ẩn trực quan được tạo lazy cho toàn trang và dùng chung cho mọi bản sao engine. Message chỉ được ghi bằng `textContent` (markup không bao giờ được diễn giải), một message giống hệt được xóa và ghi lại ở frame tiếp theo để được đọc lại, và region tự xóa sau 7 giây mặc định (D10). `announce` không bao giờ di chuyển focus; dùng component thật cho nội dung tương tác. Hạn chế đã biết: một số screen reader bỏ qua live region được render ngoài dialog `aria-modal` (kiểm tra thủ công trong browser test plan).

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

`/pointer` là stateless: nó thêm listener cho từng element và trả về cleanup. Long press mặc định là 500 ms và 10 px di chuyển, chỉ cho touch và pen. `onContextMenu` chuẩn hóa chuột phải, phím ContextMenu / Shift+F10 của bàn phím (giữa element), và long press bằng touch (iOS Safari), đồng thời chặn menu của trình duyệt.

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

`createRovingFocus` giữ đúng một item có thể tab, di chuyển focus bằng phím mũi tên (theo orientation và RTL), wrap, hỗ trợ Home/End, và bỏ qua item bị disabled. `createTypeahead` là bộ đệm type-to-find 500 ms, không gắn listener nào (bạn truyền từng `keydown` cho nó), bắt đầu sau item đang active và wrap, xoay vòng ký tự lặp lại, và so khớp không phân biệt hoa/thường và dấu, kể cả tiếng Việt `đ` (`"dau"` tìm thấy `"Đậu"`). Space tiếp tục query nhưng không bao giờ bắt đầu query.

Cả hai helper còn có **index mode** cho bộ sưu tập ảo hóa, nơi chỉ một cửa sổ item được render: truyền `count` + `getItemAt` (và tùy chọn `ensureRendered`) cho `createRovingFocus`, hoặc `count` + `getTextAt` cho `createTypeahead`. Di chuyển và typeahead khi đó làm việc trên index logic, render item trước khi focus, và không quét quá `count` item cho một lần nhấn phím. Hai mode là một union phân biệt, nên trộn `items` với `count` sẽ không biên dịch được.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` theo dõi composition IME của một input: `composing`, `data` đang gõ, và `justEnded(event)` — đúng cho phần còn lại của task sau `compositionend`, nên Enter chốt của Safari không bị coi là lệnh. `isImeComposing` được re-export để mọi handler dùng chung một định nghĩa (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` điều khiển `aria-activedescendant` mà vẫn giữ DOM focus trên `container` (E43), hỗ trợ `ensureRendered` bất đồng bộ kèm hủy thao tác cũ (E27), cuộn `scrollIntoView` gần nhất (E44) và bỏ qua phím IME (E45).

`parseShortcut` / `matchShortcut` (E46) hỗ trợ đối khớp phím tắt đa nền tảng (`Mod`) và bàn phím không phải Latinh (`event.code`), đồng thời bỏ qua AltGr, dead key và IME. `createSeparatorKeys` / `handleSeparatorKey` (E47) triển khai điều hướng bàn phím WAI-ARIA Window Splitter hỗ trợ RTL và cập nhật `aria-value*`.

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

`computePosition` là synchronous (D19) và trả về `x`, `y`, `placement` cuối cùng, `strategy`, `rects` đã đo, và `shift` đã áp dụng. Placement là 12 giá trị của floating-ui với alignment nhận biết RTL; tùy chọn gồm `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary`, và `strategy`. Nó không có middleware array:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | compute from `result.rects` and `result.shift` (D11) |

`autoUpdate` sở hữu listener và observer cho từng instance (D20), gộp update thành một lần mỗi frame, và dọn sạch mọi thứ trong cleanup. Parity harness của engine so sánh nó với `@floating-ui/dom` trên Chromium, Firefox, và WebKit.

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

`createFloating` kết hợp định vị, `autoUpdate`, phân giải đích portal (`resolvePortalTarget`), layer dismissal và tùy chọn focus trap trong một handle (`open()`, `close()`, `setOptions()`, `destroy()`). Dùng `portal: "auto"` để popover mở bên trong modal dialog không bị kẹt bởi phần tử `inert`.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` resolve khi animation CSS/WAAPI hữu hạn của phần tử kết thúc: ngay lập tức nếu không có gì đang chạy (E32), và chỉ sau `timeout` an toàn nếu animation không bao giờ kết thúc (E33). `createPresence` bọc nó với `exit()`, `cancel()` (huỷ thì không gọi completion, E34) và `destroy()`. Timeout mặc định là 1000 ms; notice truyền 10000 ms cho toast dài hơn. `prefers-reduced-motion` là quyết định của package: presence chỉ chờ cái đang chạy, và resolve ngay khi package đã bỏ animation (E36). `/presence` cũng export các type timing mà các component dùng chung (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): chỉ là type, và mỗi component giữ default riêng (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` giành quyền gesture toàn trang tại ngưỡng trước khi pointer capture (E23), tôn trọng owner `data-zealakit-gesture-handle` của component khác (E25), hủy khi có `dragstart` gốc (E26) hoặc `Escape` qua temporary layer, giữ interaction lock, gộp các lần di chuyển và `createAutoScroll` tùy chọn vào một vòng `requestAnimationFrame` (NP9), đồng thời chặn `click` sau khi thả. Cũng export `clampPoint`, `snapToStep`, `snapToGrid` và `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` trích xuất `files`, `text`, `html`, `uriList` (`parseUriList`) và MIME tùy chỉnh dạng thô mà không bao giờ parse HTML vào DOM (E49, NS8), còn `isSafeUrlScheme` chặn các URL `javascript:`, `vbscript:` và `data:` không phải ảnh (E50, NS9).

## Server rendering

Import package không có side effect: không có `window`, `document`, listener hay timer nào bị chạm cho đến khi một API được gọi. State của trang được tạo lazy và không giữ tham chiếu DOM khi rảnh.

`createId` dùng một counter toàn trang và **không** hứa trả cùng giá trị trên server và client. Khi SSR, dùng cơ chế của framework (ví dụ `useId` của React) cho markup và chỉ dùng `createId` cho code client-only hoặc vanilla.

## Browser support

Baseline "widely available". Ma trận release chạy test trên trình duyệt thật với Chromium, Firefox, và WebKit, cộng với unit test trên Node dùng `happy-dom`; xem `docs/specs/` và các workflow CI.

## Security

- Không có `innerHTML`, `outerHTML`, hay `insertAdjacentHTML`; nội dung được ghi qua node và
  `textContent`.
- Không có `eval`, `new Function`, hay phần tử `<style>` được inject, và không có
  `setAttribute("style")`. Style được ghi qua CSSOM (`element.style.setProperty`), nên CSP nghiêm
  ngặt không cần `unsafe-inline`, và Trusted Types không bị ảnh hưởng.
- Không có gì nhạy cảm được lưu trên `globalThis`: mọi script trên trang có thể đọc các key
  `Symbol.for`.

## Size

Số byte đã minify cho mỗi entry, đo bằng `pnpm size` (bao gồm gzip/brotli). Size chỉ được báo cáo, không bắt buộc; release không bao giờ bị chặn vì size.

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
