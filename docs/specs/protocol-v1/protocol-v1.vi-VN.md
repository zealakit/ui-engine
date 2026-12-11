# Giao thức v1 (hợp đồng đã publish)

`@zealakit/ui-engine` giữ mọi đối tượng toàn trang trên `globalThis` dưới khóa `Symbol.for("@zealakit/ui-engine/v1/<name>")`. Do đó hai bản engine (cài đặt trùng, micro-frontend) dùng chung một layer stack, một focus-scope stack, một scroll lock, một chuỗi id, một announcer, và một listener hub cho mỗi document.

`PROTOCOL = 1` là một phần của khóa. Một engine `v2` có thể tồn tại song song với `v1` mà không thấy nhau. File này là hợp đồng `v1` chính xác; `tests/protocol.test.ts` (`[§3.2]`) kiểm tra cấu trúc của mọi trạng thái đối chiếu với nó.

## Quy tắc

1. **Chỉ bổ sung.** Sau `1.0.0` một trường chỉ được phép thêm dưới dạng *tùy chọn*. Thay đổi kiểu,
   thay đổi ngữ nghĩa, hoặc xóa một trường bắt buộc phải tăng `PROTOCOL = 2` và phát hành bản major của engine.
2. **Xác thực khi đọc.** Metadata thiếu/sai hoặc cấu trúc bị từ chối sẽ bị thay thế, không bao giờ tin cậy.
   Metadata là một thuộc tính không liệt kê `Symbol.for("@zealakit/ui-engine/state-meta")` chứa
   `{ protocol, version }`.
3. **Khi chưa publish (D23)** cấu trúc vẫn có thể thay đổi, nhưng mọi thay đổi phải cập nhật file này và
   test cấu trúc trong cùng một commit.
4. **Không có DOM node trước khi `document` tồn tại.** Trạng thái `layers` và `focus-scopes` tồn tại trên server; các phần tử vùng chỉ xuất hiện khi `document` sẵn sàng (`announcer`). `createId` dùng bộ đếm cục bộ khi `document` là `undefined` để request SSR không bao giờ thay đổi `globalThis`, khởi tạo `ids` từ bộ đếm này nếu `document` xuất hiện sau trong cùng runtime, và xác thực `next` là số nguyên an toàn `< Number.MAX_SAFE_INTEGER`.
5. Các tập hợp khóa theo đối tượng trang là `Set`, `Map`, hoặc `WeakMap`; các document là khóa `WeakMap` để
   các document đã tách không bị giữ lại (`listeners`, `modal-background`).
6. **An toàn với đối tượng không mở rộng được.** `writeMeta` ném `TypeError` nếu factory trạng thái trả về đối tượng không mở rộng được để singleton không bị reset âm thầm. Cơ chế theo dõi cảnh báo lệch version kiểm tra cả đối tượng ngoài không mở rộng được lẫn descriptor `state-warned` có `configurable: false`, dùng `WeakMap` dùng chung trên `globalThis` dưới khóa `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` (hoặc `WeakMap` cục bộ nếu `globalThis` không mở rộng được).

## Mô hình tin cậy

Trạng thái toàn trang dưới `Symbol.for("@zealakit/ui-engine/v1/...")` có thể bị ghi bởi bất kỳ script cùng nguồn (same-origin) nào. Các bộ xác thực bảo vệ engine khỏi cấu trúc bị thiếu hoặc sai định dạng — bao gồm trạng thái do một bản sao khác hoặc một version cũ ghi — chứ không chống lại mã độc. Do đó giao thức giả định mã cùng nguồn là đáng tin cậy; không chạy các script không đáng tin cậy trên cùng nguồn.

## `layers`

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | có | Thứ tự đăng ký; phần tử cuối ở trên cùng. |
| `subscribers` | `Set<(layers) => void>` | có | Các listener của `subscribeLayers`. |
| `listeners` | `{ keydown, pointerdown }` | có | Hàm cleanup cho các listener dismissal dùng chung (cả hai có thể là `null`). |

Các trường của `LayerRecord`: `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | có | Các scope đang hoạt động, phần tử cuối ở trên cùng. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | có | Phương thức nhập liệu hiện tại (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | có | Các listener của `subscribeModality`. |
| `trackingRetainers` | `number` | có | Bộ đếm tham chiếu giữ các listener modality hoạt động. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | có | Các cleanup/timer của listener theo dõi (mỗi trường có thể là `null`). |
| `hadInputInTask` | `boolean` | có | D17: đã có thao tác nhập liệu trong task này hay chưa. |
| `listeners` | `{ keydown, focusin, focusout }` | có | Các listener focus/dismissal dùng chung (mỗi trường có thể là `null`). |

## `scroll-lock`

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `count` | `number` | có | Bộ đếm tham chiếu; `0` nghĩa là đã mở khóa. |
| `saved` | `SavedScrollLockStyles \| null` | có | Các inline style được chụp ở lần khóa đầu tiên; `null` khi mở khóa. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` trong đó `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `next` | `number` | có | Số nguyên tiếp theo ≥ 1; id có dạng `zealakit-<prefix>-<n>`. |

## `announcer`

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | có | Các live region được tạo lười. |
| `pending` | `{ polite: slot; assertive: slot }` | có | Các id frame/clear đang chờ theo từng mức độ polite. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

Một gesture đang hoạt động trên toàn trang (kéo thả, thay đổi kích thước, di chuyển khối), được claim bởi listener trong cùng nhất vượt qua ngưỡng di chuyển của nó (§13).

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | có | Chủ sở hữu claim hiện tại, hoặc `null` khi trang đang rỗi. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` là trường bổ sung và tùy chọn: nó được đặt khi phần tử đã phân giải tới một node đang kết nối, để việc dọn dẹp E19 không bao giờ nhầm một phần tử chưa mount với một phần tử đã bị gỡ.

Ghi chú tin cậy: giống mọi trạng thái v1 khác, trạng thái này có thể bị ghi bởi bất kỳ script cùng nguồn nào. Bộ xác thực từ chối cấu trúc sai (owner không phải record, thiếu `cancel`) và trạng thái được tạo lại, nhưng nó không thể ngăn mã độc chiếm lấy claim.

## `regions`

Các vùng focus và vòng lặp F6 (§14).

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | có | Các vùng đã đăng ký theo id. |
| `lastFocused` | `WeakMap<Element, Element>` | có | Phần tử vùng → phần tử được focus gần nhất bên trong nó. |
| `detach` | `(() => void) \| null` | có | Gỡ bỏ các đăng ký `keydown`/`focusin` dùng chung; `null` khi không sử dụng. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` là trường bổ sung và tùy chọn: nó được đặt khi phần tử đã phân giải tới một node đang kết nối, để việc dọn dẹp E21 không bao giờ bỏ rơi một vùng chưa được mount.

`parent` không bao giờ quyết định quyền sở hữu (việc đó thuộc về quan hệ chứa trong `getOwningRegion`); nó chỉ sắp xếp thứ tự vòng lặp F6, đi thăm một vùng con đã đăng ký ngay sau vùng cha của nó thay vì ở vị trí tài liệu của chính nó. Một vòng lặp chỉ bao gồm các vùng có phần tử thuộc về document đang được lặp; các listener dùng chung sống trên document nơi bản engine đang chạy, nên một iframe tự lặp các vùng của riêng nó.

Ghi chú tin cậy: giống `gestures`. Bất kỳ script cùng nguồn nào đều có thể thêm, xóa, hoặc đổi nhãn một vùng; bộ xác thực chỉ từ chối cấu trúc sai (`records` không phải `Map`, bản ghi sai định dạng) và tạo lại trạng thái.

## `interaction-lock`

Khóa con trỏ và chọn văn bản toàn trang được giữ trong khi một gesture chạy (§13.7, X24). Được đếm tham chiếu trên mọi bản engine trên trang, nên các thao tác kéo lồng nhau chỉ khôi phục trang đúng một lần.

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `count` | `number` | có | Bộ đếm tham chiếu; `0` nghĩa là trang đang mở khóa. |
| `cursor` | `string \| null` | có | Giá trị cursor đang được áp dụng, hoặc `null`. |
| `saved` | `SavedInteractionStyles \| null` | có | Các giá trị của trang được chụp ở lần acquire đầu tiên; `null` khi mở khóa. |
| `owners` | `Map<string, InteractionLockRequest>` | có | Id của lock → yêu cầu mà lock đó hiện đang muốn. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` dùng cùng kiểu `SavedProperty` như `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

Ghi chú tin cậy: giống `gestures`. Bộ xác thực từ chối `owners` không phải `Map`, `count` âm hoặc không hữu hạn, và bản ghi `saved`/request sai định dạng, sau đó tạo lại trạng thái.

## `listeners`
Tầng cao nhất là `WeakMap<Document, DocumentListeners>` (một hub cho mỗi document). Mỗi mục:

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | có | Listener pha bubble cho Escape. |
| `pointerdown` | `ListenerHub` | có | Listener pha capture cho click ngoài. |
| `focusin` | `ListenerHub` | tùy chọn (D8) | Listener pha capture; thêm tại chỗ cho các bản cũ. |
| `focusout` | `ListenerHub` | tùy chọn (D8) | Listener pha capture; thêm tại chỗ cho các bản cũ. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Các listener được gắn khi subscriber đầu tiên xuất hiện và bị gỡ bỏ cùng với subscriber cuối cùng.

## `modal-background`
Tầng cao nhất là `WeakMap<Document, ModalBackgroundState>` được tạo lười chỉ khi `document` tồn tại:

| Trường | Kiểu | Bắt buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | có | Ngăn xếp các tập gốc modal đang hoạt động; mục trên cùng xác định ranh giới không bị inert đang hoạt động. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | có | Các phần tử cùng cấp cấp cao nhất của `document.body` hiện đang được đánh dấu `inert` + `aria-hidden="true"` và các giá trị `{ inert: string \| null; ariaHidden: string \| null }` ban đầu của chúng. |

Việc giải phóng một mục sẽ lấy nó ra khỏi `entries` và áp dụng lại mục trên cùng trước đó, hoặc khôi phục tất cả các thuộc tính đã lưu và xóa mục của document khi `entries` trở nên rỗng.
