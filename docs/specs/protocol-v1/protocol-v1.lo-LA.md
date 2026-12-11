# ໂປຣໂຕຄໍ v1 (ສັນຍາທີ່ເຜີຍແຜ່ແລ້ວ)

`@zealakit/ui-engine` ເກັບທຸກ object ທົ່ວໜ້າໄວ້ໃນ `globalThis` ພາຍໃຕ້ `Symbol.for("@zealakit/ui-engine/v1/<name>")`. ດັ່ງນັ້ນ ສອງສະບັບ engine (ການຕິດຕັ້ງຊ້ຳ, micro-frontends) ຈຶ່ງໃຊ້ layer stack ດຽວ, focus-scope stack ດຽວ, scroll lock ດຽວ, ລຳດັບ id ດຽວ, announcer ດຽວ, ແລະ listener hub ດຽວຕໍ່ແຕ່ລະ document.

`PROTOCOL = 1` ແມ່ນສ່ວນໜຶ່ງຂອງ key. engine `v2` ສາມາດຢູ່ຂ້າງ `v1` ໄດ້ໂດຍບໍ່ເຫັນມັນ. ໄຟລ໌ນີ້ ແມ່ນສັນຍາ `v1` ທີ່ແນ່ນອນ; `tests/protocol.test.ts` (`[§3.2]`) ກວດສອບທຸກຮູບຮ່າງສະຖານະທຽບກັບມັນ.

## ກົດລະບຽບ

1. **ເພີ່ມໄດ້ເທົ່ານັ້ນ (Additive only).** ຫຼັງຈາກ `1.0.0` ຊ່ອງຂໍ້ມູນສາມາດເພີ່ມໄດ້ສະເພາະເປັນ *optional* ເທົ່ານັ້ນ. ການປ່ຽນ type,
   ປ່ຽນຄວາມໝາຍ, ຫຼື ລຶບຊ່ອງຂໍ້ມູນຕ້ອງໃຊ້ `PROTOCOL = 2` ແລະ major release ຂອງ engine.
2. **ການກວດສອບຕອນອ່ານ.** metadata ທີ່ຂາດ/ຜິດ ຫຼື ຮູບຮ່າງທີ່ຖືກປະຕິເສດຈະຖືກປ່ຽນແທນ, ບໍ່ເຄີຍໄວ້ໃຈ.
   Metadata ແມ່ນ `Symbol.for("@zealakit/ui-engine/state-meta")` ທີ່ບໍ່ສາມາດນັບໄດ້ (non-enumerable) ເຊິ່ງເກັບ
   `{ protocol, version }`.
3. **ໃນຂະນະທີ່ຍັງບໍ່ທັນໄດ້ເຜີຍແຜ່ (D23)** ຮູບຮ່າງອາດຍັງປ່ຽນແປງໄດ້, ແຕ່ທຸກໆການປ່ຽນແປງຕ້ອງອັບເດດໄຟລ໌ນີ້ ແລະ
   ການທົດສອບຮູບຮ່າງໃນ commit ດຽວກັນ.
4. **ບໍ່ມີ DOM nodes ກ່ອນ `document` ຈະມີຢູ່.** state ຂອງ `layers` ແລະ `focus-scopes` ມີຢູ່ເທິງ server; region elements ຈະປາກົດເມື່ອ `document` ພ້ອມໃຊ້ງານເທົ່ານັ້ນ (`announcer`). `createId` ໃຊ້ local counter ເມື່ອ `document` ເປັນ `undefined` ເພື່ອບໍ່ໃຫ້ SSR requests ປ່ຽນແປງ `globalThis`, ກຳນົດຄ່າເລີ່ມຕົ້ນໃຫ້ `ids` state ຈາກ counter ນັ້ນຖ້າ `document` ປາກົດພາຍຫຼັງໃນ runtime ດຽວກັນ, ແລະ ກວດສອບວ່າ `next` ເປັນ safe integer `< Number.MAX_SAFE_INTEGER`.
5. Collections ທີ່ໃຊ້ page objects ເປັນ key ແມ່ນ `Set`, `Map`, ຫຼື `WeakMap`; documents ແມ່ນ `WeakMap` keys ເພື່ອບໍ່ໃຫ້
   detached documents ຖືກເກັບຮັກສາໄວ້ (`listeners`, `modal-background`).
6. **ຄວາມປອດໄພຕໍ່ Non-extensible.** `writeMeta` ຈະໂຍນ `TypeError` ຖ້າ state factory ສົ່ງຄືນ non-extensible object ເພື່ອບໍ່ໃຫ້ singleton ຖືກ reset ໂດຍງຽບໆ. ການຕິດຕາມຄຳເຕືອນ version ບໍ່ກົງກັນປ້ອງກັນທັງ foreign objects ທີ່ non-extensible ແລະ descriptor `state-warned` ທີ່ `configurable: false`, ໂດຍ fallback ໄປໃຊ້ shared `WeakMap` ເທິງ `globalThis` ພາຍໃຕ້ `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` (ຫຼື module-local `WeakMap` ຖ້າ `globalThis` ເປັນ non-extensible).

## ຮູບແບບຄວາມໄວ້ວາງໃຈ

ສະຖານະທົ່ວໜ້າພາຍໃຕ້ `Symbol.for("@zealakit/ui-engine/v1/...")` ສາມາດຂຽນໄດ້ໂດຍ script ໃດກໍໄດ້ໃນ same-origin. validators ປົກປ້ອງ engine ຈາກຮູບຮ່າງທີ່ຂາດ ຫຼື ຜິດຮູບແບບ — ລວມທັງສະຖານະທີ່ຂຽນໂດຍສະບັບອື່ນ ຫຼື ເວີຊັນເກົ່າ — ບໍ່ແມ່ນຈາກໂຄດທີ່ເປັນອັນຕະລາຍ. ດັ່ງນັ້ນ ໂປຣໂຕຄໍຈຶ່ງສົມມຸດວ່າໂຄດ same-origin ແມ່ນໜ້າເຊື່ອຖື; ຢ່າແລ່ນ script ທີ່ບໍ່ໜ້າເຊື່ອຖືໃນ origin ດຽວກັນ.

## `layers`

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | yes | ລຳດັບການລົງທະບຽນ; ອັນສຸດທ້າຍຢູ່ເທິງສຸດ. |
| `subscribers` | `Set<(layers) => void>` | yes | `subscribeLayers` listeners. |
| `listeners` | `{ keydown, pointerdown }` | yes | Cleanups ສຳລັບ dismissal listeners ທີ່ໃຊ້ຮ່ວມກັນ (ທັງສອງອາດເປັນ `null`). |

ຊ່ອງຂໍ້ມູນ `LayerRecord`: `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | yes | Scopes ທີ່ກຳລັງເຮັດວຽກ, ອັນສຸດທ້າຍຢູ່ເທິງສຸດ. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | yes | input modality ປັດຈຸບັນ (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | yes | `subscribeModality` listeners. |
| `trackingRetainers` | `number` | yes | ຈຳນວນອ້າງອີງທີ່ຮັກສາໃຫ້ modality listeners ມີຊີວິດຢູ່. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | yes | ການລ້າງ/ໂມງຈັບເວລາຂອງ tracking listener (ແຕ່ລະອັນອາດເປັນ `null`). |
| `hadInputInTask` | `boolean` | yes | D17: ມີການປ້ອນຂໍ້ມູນເກີດຂຶ້ນໃນ task ນີ້ຫຼືບໍ່. |
| `listeners` | `{ keydown, focusin, focusout }` | yes | focus/dismissal listeners ທີ່ໃຊ້ຮ່ວມກັນ (ແຕ່ລະອັນອາດເປັນ `null`). |

## `scroll-lock`

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `count` | `number` | yes | ຈຳນວນອ້າງອີງ; `0` ໝາຍເຖິງປົດລັອກແລ້ວ. |
| `saved` | `SavedScrollLockStyles \| null` | yes | ສະໄຕລ໌ inline ທີ່ບັນທຶກໄວ້ຕອນລັອກຄັ້ງທຳອິດ; `null` ເມື່ອປົດລັອກແລ້ວ. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` ເຊິ່ງ `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `next` | `number` | yes | ຈຳນວນຖ້ວນຕໍ່ໄປ ≥ 1; ids ແມ່ນ `zealakit-<prefix>-<n>`. |

## `announcer`

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | yes | live regions ທີ່ສ້າງຂຶ້ນແບບຊ້າ (lazily). |
| `pending` | `{ polite: slot; assertive: slot }` | yes | frame/clear ids ທີ່ລໍຖ້າຕໍ່ແຕ່ລະລະດັບຄວາມສຸພາບ. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

ໜຶ່ງ gesture ທີ່ກຳລັງເຮັດວຽກທົ່ວໜ້າ (ລາກ, ປັບຂະໜາດ, ຍ້າຍບລັອກ), ຖືກ claim ໂດຍ listener ດ້ານໃນສຸດທີ່ ຂ້າມເກນການເຄື່ອນໄຫວຂອງມັນ (§13).

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | yes | ຜູ້ຄອບຄອງປັດຈຸບັນ, ຫຼື `null` ເມື່ອໜ້າວ່າງຢູ່. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` ແມ່ນຊ່ອງຂໍ້ມູນເພີ່ມເຕີມ ແລະ ເປັນທາງເລືອກ: ມັນຖືກ ຕັ້ງຄ່າເມື່ອອົງປະກອບໄດ້ແກ້ໄຂໄປຫາ node ທີ່ເຊື່ອມຕໍ່ແລ້ວ, ດັ່ງນັ້ນການຕັດ E19 ຈຶ່ງບໍ່ເຂົ້າໃຈຜິດວ່າອົງປະກອບທີ່ຍັງບໍ່ທັນໄດ້ mount ເປັນອົງປະກອບທີ່ຖືກລຶບອອກ.

ໝາຍເຫດຄວາມໄວ້ວາງໃຈ: ຄືກັບທຸກສະຖານະ v1, ອັນນີ້ສາມາດຂຽນໄດ້ໂດຍ script ໃດກໍໄດ້ໃນ same-origin. validator ປະຕິເສດ ຮູບຮ່າງທີ່ບໍ່ດີ (owner ທີ່ບໍ່ແມ່ນ record, ຂາດ `cancel`) ແລະ ສະຖານະຖືກສ້າງຂຶ້ນໃໝ່, ແຕ່ມັນບໍ່ສາມາດຢຸດ ໂຄດທີ່ເປັນອັນຕະລາຍຈາກການຍຶດ claim ໄດ້.

## `regions`

Focus regions ແລະ ຮອບວຽນ F6 (§14).

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | yes | regions ທີ່ລົງທະບຽນຕາມ id. |
| `lastFocused` | `WeakMap<Element, Element>` | yes | ອົງປະກອບ Region → ອົງປະກອບທີ່ຖືກ focus ຫຼ້າສຸດພາຍໃນມັນ. |
| `detach` | `(() => void) \| null` | yes | ປ່ອຍການຕິດຕາມ `keydown`/`focusin` ທີ່ໃຊ້ຮ່ວມກັນ; `null` ເມື່ອບໍ່ໄດ້ໃຊ້. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` ແມ່ນຊ່ອງຂໍ້ມູນເພີ່ມເຕີມ ແລະ ເປັນທາງເລືອກ: ມັນຖືກຕັ້ງຄ່າເມື່ອອົງປະກອບໄດ້ແກ້ໄຂ ໄປຫາ node ທີ່ເຊື່ອມຕໍ່ແລ້ວ, ດັ່ງນັ້ນການຕັດ E21 ຈຶ່ງບໍ່ຖິ້ມ region ທີ່ຍັງບໍ່ທັນໄດ້ mount ເທື່ອ.

`parent` ບໍ່ເຄີຍຕັດສິນຄວາມເປັນເຈົ້າຂອງ (ນັ້ນແມ່ນການບັນຈຸໃນ `getOwningRegion`); ມັນພຽງແຕ່ຈັດລຳດັບຮອບວຽນ F6, ໂດຍຢ້ຽມຢາມ child ທີ່ລົງທະບຽນທັນທີຫຼັງຈາກ parent ຂອງມັນ ແທນທີ່ຈະຢູ່ຕຳແໜ່ງ document ຂອງຕົນເອງ. ຮອບວຽນຈະລວມເອົາສະເພາະ regions ທີ່ອົງປະກອບຂອງມັນຂຶ້ນກັບ document ທີ່ຖືກວົນຮອບ; listeners ທີ່ໃຊ້ຮ່ວມກັນ ຢູ່ເທິງ document ບ່ອນທີ່ສະບັບ engine ແລ່ນຢູ່, ດັ່ງນັ້ນ iframe ຈຶ່ງວົນຮອບ regions ຂອງຕົນເອງ.

ໝາຍເຫດຄວາມໄວ້ວາງໃຈ: ຄືກັນກັບ `gestures`. script same-origin ໃດກໍໄດ້ສາມາດເພີ່ມ, ລຶບ, ຫຼື ປ່ຽນຊື່ region; validator ພຽງແຕ່ປະຕິເສດຮູບຮ່າງທີ່ບໍ່ດີ (`records` ທີ່ບໍ່ແມ່ນ `Map`, record ທີ່ຜິດຮູບແບບ) ແລະ ສ້າງສະຖານະຂຶ້ນໃໝ່.

## `interaction-lock`

ການລັອກຕົວຊີ້ ແລະ ການເລືອກຂໍ້ຄວາມທົ່ວໜ້າທີ່ຖືກຮັກສາໄວ້ໃນຂະນະທີ່ gesture ແລ່ນ (§13.7, X24). ນັບອ້າງອີງ ຂ້າມທຸກສະບັບ engine ໃນໜ້າ, ດັ່ງນັ້ນການລາກທີ່ຊ້ອນກັນຈຶ່ງຟື້ນຟູໜ້າພຽງຄັ້ງດຽວເທົ່ານັ້ນ.

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `count` | `number` | yes | ຈຳນວນອ້າງອີງ; `0` ໝາຍເຖິງໜ້າຖືກປົດລັອກແລ້ວ. |
| `cursor` | `string \| null` | yes | ຄ່າ cursor ທີ່ນຳໃຊ້ຢູ່ປັດຈຸບັນ, ຫຼື `null`. |
| `saved` | `SavedInteractionStyles \| null` | yes | ຄ່າຂອງໜ້າທີ່ບັນທຶກໄວ້ຕອນຂໍໃຊ້ຄັ້ງທຳອິດ; `null` ເມື່ອປົດລັອກແລ້ວ. |
| `owners` | `Map<string, InteractionLockRequest>` | yes | Lock id → ຄຳຮ້ອງຂໍທີ່ lock ນັ້ນຕ້ອງການໃນປັດຈຸບັນ. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` ໂດຍໃຊ້ type `SavedProperty` ດຽວກັນກັບ `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

ໝາຍເຫດຄວາມໄວ້ວາງໃຈ: ຄືກັນກັບ `gestures`. validator ປະຕິເສດ `owners` ທີ່ບໍ່ແມ່ນ `Map`, `count` ທີ່ຕິດລົບ ຫຼື ບໍ່ຈຳກັດ, ແລະ record `saved`/request ທີ່ຜິດຮູບແບບ, ແລ້ວສ້າງສະຖານະຂຶ້ນໃໝ່.

## `listeners`
ຊັ້ນເທິງສຸດແມ່ນ `WeakMap<Document, DocumentListeners>` (ໜຶ່ງ hub ຕໍ່ document). ແຕ່ລະລາຍການ:

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | yes | Bubble listener ສຳລັບ Escape. |
| `pointerdown` | `ListenerHub` | yes | Capture listener ສຳລັບ outside press. |
| `focusin` | `ListenerHub` | optional (D8) | Capture listener; ເພີ່ມໃສ່ບ່ອນສຳລັບສະບັບເກົ່າ. |
| `focusout` | `ListenerHub` | optional (D8) | Capture listener; ເພີ່ມໃສ່ບ່ອນສຳລັບສະບັບເກົ່າ. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Listeners ຖືກຕິດຕັ້ງເມື່ອ subscriber ຄົນທຳອິດມາຮອດ ແລະ ຖືກລຶບອອກພ້ອມກັບຄົນສຸດທ້າຍ.

## `modal-background`
ຊັ້ນເທິງສຸດແມ່ນ `WeakMap<Document, ModalBackgroundState>` ທີ່ສ້າງຂຶ້ນແບບຊ້າສະເພາະເມື່ອ `document` ມີຢູ່:

| ຊ່ອງຂໍ້ມູນ | Type | ຈຳເປັນ | ຄວາມໝາຍ |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | yes | Stack ຂອງຊຸດ modal root ທີ່ກຳລັງເຮັດວຽກ; ລາຍການເທິງສຸດກຳນົດຂອບເຂດ non-inert ທີ່ກຳລັງເຮັດວຽກ. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | yes | `document.body` siblings ລະດັບເທິງສຸດທີ່ກຳລັງຖືກໝາຍ `inert` + `aria-hidden="true"` ແລະ ຄ່າ `{ inert: string \| null; ariaHidden: string \| null }` ເດີມຂອງພວກມັນ. |

ການປ່ອຍລາຍການໜຶ່ງຈະ pop ມັນອອກຈາກ `entries` ແລະ ນຳໃຊ້ລາຍການເທິງສຸດກ່ອນໜ້າຄືນໃໝ່, ຫຼື ຟື້ນຟູ attributes ທີ່ບັນທຶກໄວ້ທັງໝົດ ແລະ ລຶບລາຍການ document ເມື່ອ `entries` ວ່າງເປົ່າ.
