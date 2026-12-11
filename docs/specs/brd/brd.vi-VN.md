# BRD — Refactor hệ sinh thái Zealakit Headless & @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. Thông tin tài liệu & tóm tắt

| Mục | Nội dung |
| --- | --- |
| Dự án | Refactor hệ sinh thái Zealakit Headless quanh `@zealakit/ui-engine` |
| Phiên bản | 2.0 (thay thế BRD 1.1 ngày 23/11/2026) |
| Phạm vi | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (chưa khởi tạo) |
| Cơ sở | Khảo sát trực tiếp các repo trong `starup-projects` ngày 23/11/2026 |

Quyết định cốt lõi: xây `@zealakit/ui-engine` làm tầng 0, rút từ code trong `overlay-core` chứ không viết mới. Code đã copy chưa được kiểm nghiệm, nên khi triển khai phải được sửa cho khớp đặc tả kỹ thuật (tài liệu riêng), không phải ngược lại. Mọi `*-core` import engine; không core nào import core khác. Engine được publish trước, các repo được nâng cấp sau theo từng đợt có kiểm soát version.

Khác biệt chính so với BRD 1.1:

- Tách hai vấn đề: phụ thuộc ngang (giải được ngay, không cần engine) và điều phối trạng thái toàn trang (bắt buộc cần engine).
- Engine chia hai lớp: kernel stateful rất nhỏ và ổn định; utilities stateless qua subpath.
- Singleton được đảm bảo bằng peerDependencies cộng registry `globalThis` có version, không chỉ dựa vào peerDependencies.
- Kernel phải có trước khi viết quill và lớp bridge datagrid ↔ quill, thay vì chờ mọi gói hoàn thiện rồi mới rút trích.

## 2. Bối cảnh & hiện trạng

Mỗi gói headless là một repo pnpm workspace riêng, gồm `core` và các adapter `react`, `vue`, `svelte`, `vanilla`. Khảo sát ngày 23/11/2026 cho kết quả sau.

| Gói | Version | Core (dòng TS) | Phụ thuộc ngang | Ghi chú |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4.900 | Không | Đã có positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation. `overlay-core` có `@floating-ui/dom` trong dependencies. |
| omniselect | 1.0.0-beta.1 | \~2.500 | **Có**: mọi adapter khai `overlay-*` trong `dependencies` | `omniselect-react` re-export type `Placement` của overlay ra API công khai. |
| chrono | 1.0.0-beta.1 | \~21.000 | Có, nhưng đúng cách | Popover tách sang `chrono-picker-*`, khai overlay ở `peerDependencies`. Đây là mẫu chuẩn để nhân rộng. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16.000 | Không | `datagrid-react` tự làm context menu, không đăng ký vào layer stack chung. Build bằng rslib, khác các repo còn lại. |
| notice | 1.0.0-beta.1 | \~3.600 | Không | Có announcer, presence, animation, global-state riêng. |
| disclosure | 1.1.0 | \~1.000 (vanilla) | Không | Không có gói core; logic nằm trong adapter vanilla. |
| pattern-input | 1.0.0-beta.1 | \~5.600 | Không | Logic nhập liệu đặc thù, ít trùng lặp với các gói khác. |
| quill | — | — | — | Chưa có repo trong `starup-projects`. |

Code trùng lặp đã xác nhận:

- `global-state.ts` giống hệt nhau ở overlay, omniselect, notice và chrono, chỉ khác namespace của key `Symbol.for("@zealakit/<pkg>-core/v1/...")`.
- Announcer: 2 bản (notice, chrono).
- Animation / presence: 4 bản (overlay, notice, disclosure, omniselect).
- Bộ đếm id: mỗi gói một bản.

Tiến độ `ui-engine`: repo `starup-projects/ui-engine` đã được tạo, chứa bản copy kernel từ `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). Còn 3 file type thừa (`animation`, `positioner`, `positioning`), chưa có test, chưa xác nhận build sạch, `package.json` còn `private: true`.

## 3. Vấn đề cần giải quyết

Có bốn vấn đề khác nhau. Chỉ P2 thật sự bắt buộc phải có engine.

| Mã | Vấn đề | Hệ quả | Cần engine? |
| --- | --- | --- | --- |
| P1 | Phụ thuộc ngang: omniselect kéo overlay qua `dependencies`, lộ type của overlay ra API | Người dùng cài omniselect bị kéo overlay; đổi overlay có thể làm vỡ omniselect | Không. Dùng mẫu `chrono-picker` |
| P2 | Trạng thái toàn trang bị chia: mỗi gói có layer stack, id, announcer riêng do namespace khác nhau | Lồng quill → datagrid → omniselect thì Esc và click ngoài đóng sai lớp, focus bị rò rỉ | **Có** |
| P3 | Code trùng lặp (global-state, announcer, animation, id) | Sửa lỗi một chỗ, quên ba chỗ; hành vi lệch nhau giữa các gói | Nên có |
| P4 | Cam kết Zero-Dependency bị vi phạm: `overlay-core` dùng `@floating-ui/dom` | Mâu thuẫn với thông điệp sản phẩm | Có, nếu engine tự cung cấp positioning |

Ngoài ra, mỗi gói là một repo riêng, nên khi engine đổi thì phải publish rồi nâng version ở 6–7 repo. Đây là rào cản vận hành, không phải lỗi kỹ thuật (xem mục 10).

## 4. Mục tiêu

Mục tiêu kinh doanh:

1. **Cài theo nhu cầu:** người dùng chỉ cài `ui-engine` và đúng gói họ cần. Không gói nào kéo theo gói thành phần khác.
2. **Kết hợp được:** lồng nhiều thành phần (omniselect trong ô datagrid, datagrid trong tài liệu quill) mà không tranh chấp phím tắt, chuột phải hay focus. Đây là điểm khác biệt cạnh tranh của Zealakit.
3. **Trải nghiệm đồng nhất:** mọi gói phản hồi giống nhau với bàn phím, chuột, cảm ứng và trình đọc màn hình.
4. **Giữ đúng cam kết Zero-Dependency** trong runtime của người dùng.

Mục tiêu kỹ thuật:

1. Một runtime điều phối duy nhất trên mỗi trang, kể cả khi có nhiều bản engine bị cài trùng hoặc trộn nhiều framework trên cùng trang.
2. Kernel có API nhỏ, ít thay đổi; mỗi breaking change của kernel là sự kiện hiếm.
3. Chỉ còn một bản triển khai cho mỗi hành vi dùng chung.
4. Chuyển đổi từng repo mà không làm vỡ người dùng hiện tại nếu không có major version và hướng dẫn migration.

## 5. Kiến trúc mục tiêu & quy tắc phụ thuộc

Phụ thuộc chỉ đi từ tầng trên xuống tầng dưới. Các core import engine; engine không chứa và không biết gì về core nào.

&#91;embedded content: kiến trúc mục tiêu · 4 tầng, phụ thuộc chỉ đi xuống\]

Quy tắc bắt buộc, kiểm tra bằng lint hoặc CI:

1. `ui-engine` không import bất kỳ gói `@zealakit/*` nào.
2. Một `*-core` chỉ được import `ui-engine`, không import `*-core` khác.
3. Một adapter chỉ được phụ thuộc core của chính nó, cộng engine ở peer.
4. Phụ thuộc chéo giữa hai thành phần chỉ được nằm trong gói ghép, và chỉ dưới dạng `peerDependencies`.
5. Không re-export type của gói khác ra API công khai. Type dùng chung (ví dụ `Placement`) đặt trong engine.

## 6. Phạm vi ui-engine

Engine có hai lớp với mức cam kết ổn định khác nhau. Kernel là giao thức giữa các gói nên gần như không được đổi. Utilities được phép thay đổi nhanh hơn.

| Module | Lớp | Entry | Nguồn rút trích | Gói dùng chính |
| --- | --- | --- | --- | --- |
| global-state (registry có version) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | Tất cả |
| Layer stack & dismissal (Esc, click ngoài, thứ tự lớp) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (containment, restore, phân biệt phím/chuột) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, hộp thoại |
| Id | Kernel | `@zealakit/ui-engine` | mọi gói | Tất cả |
| Announcer (live region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (tự viết, thay `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, thanh công cụ quill |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Store nhẹ (subscribe/notify) | Utility | `/store` | omniselect, chrono | các `*-core` |

Phạm vi 1.0: kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) cùng /pointer, /keyboard, /position. /presence và /store thuộc sau 1.0, theo nhu cầu; vì vậy việc notice, disclosure và omniselect chuyển animation sang /presence chỉ làm khi /presence ra.

Ngoài phạm vi:

- CSS, màu, kiểu chữ: thuộc lớp giao diện trong tương lai, chưa được xây dựng và chưa có tên chính thức.
- Nghiệp vụ riêng của từng gói: grid navigation của datagrid, drag engine của chrono, lexer của pattern-input. Chỉ rút ra khi có từ 2 gói trở lên dùng cùng một ngữ nghĩa.
- Code gắn với framework (hook, composable, rune): thuộc adapter.
- Controller của overlay (tooltip, context menu, popover): vẫn nằm trong `overlay-core`.

Giao thức singleton: mọi trạng thái toàn trang nằm dưới key `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. Hai bản engine cùng `v<N>` dùng chung trạng thái. Khi cấu trúc trạng thái thay đổi thì tăng `N`; chỉ được tăng cùng một major của engine.

## 7. Thay đổi theo từng gói

| Gói | Thay đổi | Mức version | Breaking với người dùng? |
| --- | --- | --- | --- |
| ui-engine (mới) | Hoàn thiện kernel, viết test, bỏ `private`, publish `1.0.0-beta.1` rồi `1.0.0` | 1.0.0-beta.1 → 1.0.0 | Không (gói mới) |
| overlay | `overlay-core` import kernel từ engine, giữ nguyên mọi export cũ bằng re-export; khai engine ở peer; sau đó thay `@floating-ui/dom` bằng `/position` | 1.x minor, rồi 2.0 khi bỏ export cũ | Chỉ khi lên 2.0 |
| omniselect | Tách popover sang `omniselect-popover-*` (mẫu chrono-picker), overlay chuyển sang peer; bỏ re-export `Placement`; core dùng engine cho id, announcer, presence, typeahead | 1.0.0 (đang beta) hoặc 2.0 | **Có**, cần migration guide |
| chrono | `chrono-core` dùng engine cho id, announcer, global-state; picker giữ nguyên mẫu hiện tại | minor | Không |
| datagrid | Context menu và trình sửa ô đăng ký vào layer stack và focus scope của engine; chuẩn hóa toolchain về cùng cách build với các repo khác (đang dùng rslib) | trước 1.0 | Không (chưa ổn định) |
| notice | Dùng announcer, presence, id, global-state của engine; region focus và hotkey dùng focus scope | minor | Không |
| disclosure | Animation dùng `/presence`; cân nhắc tách `disclosure-core` cho đồng bộ cấu trúc | minor | Không |
| pattern-input | Chỉ dùng id và announcer của engine | minor | Không |
| quill (mới) | Xây từ đầu trên engine; thanh công cụ nổi dùng `/position`, menu dùng layer stack | — | — |
| Editor bridge datagrid ↔ quill | Gói ghép, peer: `datagrid-*` + `quill-*` + engine; cô lập sự kiện và đồng bộ undo/redo | — | — |

## 8. Kịch bản sử dụng trọng tâm

**Kịch bản 1: cài đặt theo nhu cầu.** Người dùng cài `@zealakit/ui-engine`, `@zealakit/datagrid-react` và `@zealakit/omniselect-react`. Không gói overlay nào xuất hiện trong `node_modules`. Muốn có dropdown nổi cho omniselect thì cài thêm `omniselect-popover-react` và `overlay-react`.

**Kịch bản 2: lồng 3 tầng quill → datagrid → omniselect.** Người dùng chèn bảng vào tài liệu qua bridge, chuột phải mở menu cột, rồi mở omniselect trong một ô. Tất cả đăng ký vào cùng một layer stack và focus scope.

1. Esc lần 1: đóng danh sách omniselect, focus về ô đang sửa.
2. Esc lần 2: thoát chế độ sửa ô, focus về ô trong lưới.
3. Esc lần 3: trả con trỏ về văn bản quill ngay sau bảng.
4. Click ra ngoài omniselect nhưng vẫn trong bảng: chỉ đóng lớp trên cùng, không thoát chế độ sửa ô.
5. Chuột phải trong bảng mở menu của datagrid, không mở menu của quill.

**Kịch bản 3: thông báo hệ thống.** Khi toast mới xuất hiện, `/presence` điều phối hiệu ứng vào/ra, announcer phát nội dung qua live region chung. Vị trí gõ phím hiện tại của người dùng không bị mất.

**Kịch bản 4: trộn framework hoặc cài trùng.** Trang có overlay-react và omniselect-vue (ví dụ trong micro-frontend), hoặc npm cài hai bản engine do range lệch nhau. Cả hai vẫn dùng chung một layer stack qua registry `globalThis`, miễn cùng giao thức `v<N>`.

## 9. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách kiểm tra |
| --- | --- | --- |
| NFR-1 | Zero-dependency: `ui-engine` không có `dependencies` | CI kiểm tra `package.json` của engine và mọi `*-core` |
| NFR-2 | Tree-shake: `sideEffects: false`, mỗi nhóm utility là một subpath export | Bundle thử chỉ import `/position`, xác nhận không kéo theo focus hay announcer |
| NFR-3 | Đo và theo dõi dung lượng kernel và từng subpath để phát hiện tăng bất thường; không chặn release vì dung lượng, ưu tiên ít lỗi | `size-budgets.json` theo mẫu repo chrono, chạy trong CI |
| NFR-4 | Framework-agnostic: không import React, Vue, Svelte; chạy được trong Tauri/Electron webview | Lint chặn import; example vanilla chạy trong webview |
| NFR-5 | SSR-safe: không chạm `window`/`document` lúc import | Test import trong Node không có DOM |
| NFR-6 | Hiệu năng: listener toàn cục (keydown, pointerdown) gắn một lần cho cả trang, không gắn theo từng lớp | Benchmark datagrid hiện có không chậm đi sau khi chuyển sang engine |
| NFR-7 | Kiểm thử độc lập: mọi quy tắc của kernel có unit test với happy-dom; kịch bản lồng nhau có e2e trên trình duyệt thật | Test chuyển từ `overlay-core/tests`; e2e bằng Playwright (datagrid đã có cấu hình) |
| NFR-8 | Tiếp cận: tuân thủ mẫu WAI-ARIA APG cho dialog, menu, listbox, grid | Kiểm tra thủ bằng VoiceOver và NVDA cho kịch bản 2 và 3 |

## 10. Versioning, tương thích & migration

Nguyên tắc: publish engine trước, sửa các repo sau. Repo nào chưa nâng cấp vẫn chạy bản cũ đã publish, nên người dùng hiện tại không bị ảnh hưởng cho đến khi họ chủ động nâng version.

1. **Khai báo engine:** mỗi adapter và gói ghép khai `@zealakit/ui-engine` ở `peerDependencies` (range `^1`) và `devDependencies`. Engine không được bundle vào adapter.
2. **Chuyển đổi không breaking (minor):** gói chuyển sang dùng engine nhưng giữ nguyên mọi export công khai cũ bằng re-export. Export cũ gắn `@deprecated` và chỉ gỡ ở major tiếp theo.
3. **Breaking (major):** gỡ phụ thuộc ngang (omniselect → overlay), bỏ type bị lộ, hoặc gỡ export cũ. Mỗi major có hướng dẫn migration trong README và CHANGELOG.
4. **Peer mới cũng là breaking:** người dùng phải tự cài engine. Nếu đưa peer vào một minor thì phải có cảnh báo rõ khi thiếu engine ở runtime, kèm hướng dẫn cài.
5. **Engine 1.0.0-beta:** giải đoạn API chưa khóa. Chỉ overlay dùng thử trước. Khi kernel đã qua overlay, omniselect và datagrid thì chốt `1.0.0`.
6. **Giao thức `v<N>`:** tách biệt với semver của gói. Chỉ tăng khi cấu trúc trạng thái dùng chung thay đổi, và luôn đi kèm major của engine.
7. **Phát hành:** dùng changesets để ghi lại thay đổi và đồng bộ version, vì mỗi gói là một repo riêng.

Trong lúc phát triển, các repo tiêu thụ có thể trỏ vào engine local bằng `link:` hoặc `pnpm link`. Phải trả về version đã publish trước khi release.

## 11. Lộ trình triển khai

Thay đổi so với BRD 1.1: kernel được làm trước, quill và bridge làm sau cùng. Lộ trình chưa gắn ngày; mỗi giai đoạn chỉ bắt đầu khi qua cổng phía trước.

&#91;embedded content: lộ trình · 5 giai đoạn, 3 cổng kiểm soát\]

Tạm dừng phát triển các thư viện khác đến khi ui-engine release để tránh mất context. Sau khi release, thêm lại toàn bộ headless UI. Gỡ phụ thuộc ngang (omniselect → overlay) nằm ở GĐ2, vì làm trước sẽ gây lỗi app.

## 12. Rủi ro & biện pháp

| Rủi ro | Ảnh hưởng | Biện pháp |
| --- | --- | --- |
| Engine phình thành "god package" | Mỗi breaking change kéo major của toàn hệ sinh thái | Tách kernel và utilities; chỉ rút vào engine khi có từ 2 gói dùng cùng ngữ nghĩa; review API kernel trước 1.0 |
| Trùng bản engine trong `node_modules` | Hai layer stack, Esc đóng sai lớp | Peer `^1` cộng registry `globalThis` có version (kịch bản 4) |
| Làm vỡ người dùng hiện tại khi tách omniselect | Lỗi thiếu module, mất type `Placement` | Release major hoặc tận dụng lúc còn beta; migration guide; giữ re-export deprecated một version |
| Viết lại positioning thay `@floating-ui/dom` gây lỗi định vị | Popover lệch, lật sai khi chạm mép | Làm sau kernel; chạy test so sánh kết quả với floating-ui trên cùng bộ trường hợp trước khi thay |
| Repo tách rời làm việc phát triển đồng thời engine và gói tiêu thụ chậm | Phải publish và nâng version liên tục, dễ lệch version | Giữ repo tách rời trong org (đã chốt, không monorepo); khi phát triển song song dùng `pnpm link` |
| Ngữ nghĩa lệch giữa các bản trùng (ví dụ 4 bản animation) | Gộp xong hành vi một gói thay đổi ngầm | Viết test hành vi cho từng bản trước khi gộp; gộp theo từng gói, không gộp một lần |
| quill và bridge được viết trước khi kernel ổn định | Thêm một bản layer/focus riêng cần gộp về sau | Chặn: quill chỉ bắt đầu sau mốc G1 (mục 11) |
| Nguồn lực một người, nhiều repo | Tiến độ kéo dài, dễ bỏ dở giữa chừng | Mỗi giai đoạn tự có giá trị riêng khi dừng lại; ưu tiên overlay, omniselect, datagrid |

## 13. Tiêu chí nghiệm thu

- [ ] Không gói `*-core` hay adapter nào có gói thành phần khác trong `dependencies`. Phụ thuộc chéo chỉ nằm ở gói ghép, dưới dạng peer.
- [ ] Cài datagrid-react + omniselect-react trên dự án trống: `node_modules` có đúng một `@zealakit/ui-engine` và không có gói overlay nào.
- [ ] `ui-engine` và mọi `*-core` có `dependencies` rỗng (bao gồm gỡ `@floating-ui/dom`).
- [ ] Không còn file `global-state.ts` hay announcer riêng trong các gói; mọi key trạng thái toàn trang nằm dưới namespace `@zealakit/ui-engine/v<N>`.
- [ ] E2e kịch bản 2 pass trên Chromium, Firefox, WebKit: 3 lần Esc đóng đúng thứ tự, click ngoài chỉ đóng lớp trên cùng, chuột phải mở đúng menu.
- [ ] E2e kịch bản 4 pass: overlay-react và omniselect-vue trên cùng trang dùng chung layer stack.
- [ ] Dung lượng từng entry được đo và ghi lại (không chặn release); benchmark datagrid không chậm đi.
- [ ] Mỗi major có migration guide; người dùng bản minor không phải sửa code.

## 14. Quyết định thiết kế

| Câu hỏi | Phương án | Đề xuất |
| --- | --- | --- |
| Tổ chức repo | Mỗi gói một repo riêng trong org zealakit (đã chốt). Monorepo đã bị loại | Giữ repo tách rời; engine tối giản, dùng chung qua npm. Đã chốt |
| Positioning | Giữ `@floating-ui/dom` / Tự viết trong `/position` | Tự viết trong /position để giữ Zero-Dependency; thuộc 1.0, overlay phải bỏ @floating-ui/dom trước khi engine lên 1.0. Đã chốt |
| Tách omniselect | Major mới / Tận dụng lúc còn `1.0.0-beta` | Làm ở GĐ2, sau khi engine release; nếu omniselect vẫn beta thì gộp vào 1.0.0 |
| Ngân sách dung lượng kernel và subpath | Đo và theo dõi; không chặn release vì dung lượng | Đo sau khi build sạch, ghi vào README; chất lượng và ít lỗi ưu tiên hơn kích thước. Đã chốt |
| disclosure có gói core riêng không | Giữ logic trong vanilla / Tách `disclosure-core` | Tách, để mọi gói cùng cấu trúc |
| Tên gọi | `ui-engine` (BRD) / `client engine` (sơ đồ cũ) | Thống nhất `@zealakit/ui-engine` |
| Toolchain build | tsc (đa số repo) / rslib (datagrid) | Thống nhất một cách, quyết khi nâng cấp từng repo |
| Background inert cho modal | Trong overlay / Trong engine | Giữ trong overlay (đếm tham chiếu nội bộ), chỉ áp dụng cho lớp modal; chuyển vào engine khi gói thứ hai cần modal. Đã chốt |
| Overlay song song (không modal) | Mặc định như modal / Cho tắt từng hành vi | Mặc định là hành vi an toàn; dev tự tắt từng tuỳ chọn trên layer (modal, outsidePress, escapeKey). Chi tiết ở đặc tả kỹ thuật mục 4. Đã chốt |
| Quy ước API | type hay interface; tên hàm; tiền tố id | Dùng type, không dùng interface; hàm tạo tài nguyên cần giải phóng đặt tên create\*; id có tiền tố zealakit-. Chi tiết ở đặc tả kỹ thuật. Đã chốt |
