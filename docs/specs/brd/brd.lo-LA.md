# BRD — ການ Refactor ລະບົບນິເວດ Zealakit Headless & @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. ຂໍ້ມູນເອກະສານ & ບົດສະຫຼຸບ

| ລາຍການ | ເນື້ອໃນ |
| --- | --- |
| ໂຄງການ | Refactor ລະບົບນິເວດ Zealakit Headless ອ້ອມຮອບ `@zealakit/ui-engine` |
| ເວີຊັນ | 2.0 (ທົດແທນ BRD 1.1 ວັນທີ 23/11/2026) |
| ຂອບເຂດ | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (ຍັງບໍ່ທັນໄດ້ສ້າງ) |
| ພື້ນຖານ | ການສຳຫຼວດໂດຍກົງບັນດາ repo ໃນ `starup-projects` ວັນທີ 23/11/2026 |

ການຕັດສິນໃຈຫຼັກ: ສ້າງ `@zealakit/ui-engine` ເປັນຊັ້ນ 0, ຖອດຖອນຈາກໂຄດໃນ `overlay-core` ບໍ່ແມ່ນຂຽນໃໝ່. ໂຄດທີ່ copy ມາຍັງບໍ່ທັນໄດ້ກວດສອບ, ດັ່ງນັ້ນເມື່ອຈັດຕັ້ງປະຕິບັດຕ້ອງໄດ້ແກ້ໄຂໃຫ້ກົງກັບສະເປັກທາງເທັກນິກ (ເອກະສານສະເພາະ), ບໍ່ແມ່ນກົງກັນຂ້າມ. ທຸກໆ `*-core` import engine; ບໍ່ມີ core ໃດ import core ອື່ນ. Engine ຖືກ publish ກ່ອນ, ບັນດາ repo ຖືກອັບເກຣດຕາມຫຼັງເປັນແຕ່ລະໄລຍະທີ່ມີການຄວບຄຸມ version.

ຄວາມແຕກຕ່າງຫຼັກທຽບກັບ BRD 1.1:

- ແຍກສອງບັນຫາ: ການຂຶ້ນກັບຕາມແນວນອນ (ແກ້ໄດ້ທັນທີ, ບໍ່ຕ້ອງການ engine) ແລະ ການປະສານງານສະຖານະທົ່ວໜ້າ (ບັງຄັບຕ້ອງມີ engine).
- Engine ແບ່ງເປັນສອງຊັ້ນ: kernel stateful ທີ່ນ້ອຍຫຼາຍ ແລະ ໝັ້ນຄົງ; utilities stateless ຜ່ານ subpath.
- Singleton ຖືກຮັບປະກັນດ້ວຍ peerDependencies ບວກກັບ registry `globalThis` ທີ່ມີ version, ບໍ່ພຽງແຕ່ອີງໃສ່ peerDependencies.
- Kernel ຕ້ອງມີກ່ອນການຂຽນ quill ແລະ ຊັ້ນ bridge datagrid ↔ quill, ແທນທີ່ຈະລໍຖ້າໃຫ້ທຸກແພັກເກັດສົມບູນແລ້ວຈຶ່ງຖອດຖອນ.

## 2. ສະພາບແວດລ້ອມ & ສະພາບປັດຈຸບັນ

ແຕ່ລະແພັກເກັດ headless ແມ່ນ repo pnpm workspace ແຍກຕ່າງຫາກ, ປະກອບມີ `core` ແລະ ບັນດາ adapter `react`, `vue`, `svelte`, `vanilla`. ການສຳຫຼວດວັນທີ 23/11/2026 ໃຫ້ຜົນດັ່ງນີ້.

| ແພັກເກັດ | Version | Core (ແຖວ TS) | ການຂຶ້ນກັບແນວນອນ | ໝາຍເຫດ |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4.900 | ບໍ່ມີ | ມີ positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation ແລ້ວ. `overlay-core` ມີ `@floating-ui/dom` ໃນ dependencies. |
| omniselect | 1.0.0-beta.1 | \~2.500 | **ມີ**: ທຸກ adapter ປະກາດ `overlay-*` ໃນ `dependencies` | `omniselect-react` re-export type `Placement` ຂອງ overlay ອອກສູ່ API ສາທາລະນະ. |
| chrono | 1.0.0-beta.1 | \~21.000 | ມີ, ແຕ່ຖືກວິທີ | Popover ແຍກໄປ `chrono-picker-*`, ປະກາດ overlay ໃນ `peerDependencies`. ນີ້ແມ່ນຮູບແບບມາດຕະຖານເພື່ອຂະຫຍາຍຜົນ. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16.000 | ບໍ່ມີ | `datagrid-react` ສ້າງ context menu ເອງ, ບໍ່ໄດ້ລົງທະບຽນເຂົ້າ layer stack ລວມ. Build ດ້ວຍ rslib, ຕ່າງຈາກ repo ອື່ນໆ. |
| notice | 1.0.0-beta.1 | \~3.600 | ບໍ່ມີ | ມີ announcer, presence, animation, global-state ສະເພາະ. |
| disclosure | 1.1.0 | \~1.000 (vanilla) | ບໍ່ມີ | ບໍ່ມີແພັກເກັດ core; ໂລຈິກຢູ່ໃນ adapter vanilla. |
| pattern-input | 1.0.0-beta.1 | \~5.600 | ບໍ່ມີ | ໂລຈິກການປ້ອນຂໍ້ມູນສະເພາະ, ຊ້ຳກັນໜ້ອຍກັບແພັກເກັດອື່ນ. |
| quill | — | — | — | ຍັງບໍ່ມີ repo ໃນ `starup-projects`. |

ໂຄດຊ້ຳກັນທີ່ໄດ້ຢືນຢັນແລ້ວ:

- `global-state.ts` ຄືກັນໝົດໃນ overlay, omniselect, notice ແລະ chrono, ຕ່າງກັນພຽງແຕ່ namespace ຂອງ key `Symbol.for("@zealakit/<pkg>-core/v1/...")`.
- Announcer: 2 ສະບັບ (notice, chrono).
- Animation / presence: 4 ສະບັບ (overlay, notice, disclosure, omniselect).
- ຕົວນັບ id: ແຕ່ລະແພັກເກັດມີໜຶ່ງສະບັບ.

ຄວາມຄືບໜ້າ `ui-engine`: repo `starup-projects/ui-engine` ໄດ້ຖືກສ້າງແລ້ວ, ບັນຈຸສະບັບ copy kernel ຈາກ `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). ຍັງເຫຼືອ 3 ໄຟລ໌ type ທີ່ເກີນ (`animation`, `positioner`, `positioning`), ຍັງບໍ່ມີ test, ຍັງບໍ່ທັນຢືນຢັນ build ສະອາດ, `package.json` ຍັງເປັນ `private: true`.

## 3. ບັນຫາທີ່ຕ້ອງແກ້ໄຂ

ມີສີ່ບັນຫາທີ່ແຕກຕ່າງກັນ. ມີພຽງ P2 ເທົ່ານັ້ນທີ່ຈຳເປັນຕ້ອງມີ engine ແທ້ໆ.

| ລະຫັດ | ບັນຫາ | ຜົນກະທົບ | ຕ້ອງການ engine ບໍ່? |
| --- | --- | --- | --- |
| P1 | ການຂຶ້ນກັບແນວນອນ: omniselect ດຶງ overlay ຜ່ານ `dependencies`, ເປີດເຜີຍ type ຂອງ overlay ອອກ API | ຜູ້ໃຊ້ຕິດຕັ້ງ omniselect ຖືກດຶງ overlay ມານຳ; ການປ່ຽນ overlay ອາດເຮັດໃຫ້ omniselect ພັງ | ບໍ່. ໃຊ້ຮູບແບບ `chrono-picker` |
| P2 | ສະຖານະທົ່ວໜ້າຖືກແບ່ງແຍກ: ແຕ່ລະແພັກເກັດມີ layer stack, id, announcer ສະເພາະຍ້ອນ namespace ຕ່າງກັນ | ຊ້ອນ quill → datagrid → omniselect ແລ້ວ Esc ແລະ ຄລິກນອກປິດຜິດຊັ້ນ, focus ຮົ່ວໄຫຼ | **ຕ້ອງການ** |
| P3 | ໂຄດຊ້ຳກັນ (global-state, announcer, animation, id) | ແກ້ໄຂບັກບ່ອນໜຶ່ງ, ລືມສາມບ່ອນ; ພຶດຕິກຳບໍ່ກົງກັນລະຫວ່າງແພັກເກັດ | ຄວນມີ |
| P4 | ຄຳໝັ້ນສັນຍາ Zero-Dependency ຖືກລະເມີດ: `overlay-core` ໃຊ້ `@floating-ui/dom` | ຂັດແຍ້ງກັບຂໍ້ຄວາມຜະລິດຕະພັນ | ຕ້ອງການ, ຖ້າ engine ສະໜອງ positioning ເອງ |

ນອກຈາກນັ້ນ, ແຕ່ລະແພັກເກັດແມ່ນ repo ແຍກຕ່າງຫາກ, ດັ່ງນັ້ນເມື່ອ engine ປ່ຽນຕ້ອງ publish ແລ້ວອັບ version ໃນ 6–7 repo. ນີ້ແມ່ນອຸປະສັກດ້ານການດຳເນີນງານ, ບໍ່ແມ່ນຂໍ້ຜິດພາດທາງເທັກນິກ (ເບິ່ງໝວດ 10).

## 4. ເປົ້າໝາຍ

ເປົ້າໝາຍທາງທຸລະກິດ:

1. **ຕິດຕັ້ງຕາມຄວາມຕ້ອງການ:** ຜູ້ໃຊ້ຕິດຕັ້ງພຽງແຕ່ `ui-engine` ແລະ ແພັກເກັດທີ່ເຂົາເຈົ້າຕ້ອງການ. ບໍ່ມີແພັກເກັດໃດດຶງແພັກເກັດອົງປະກອບອື່ນມານຳ.
2. **ປະສົມປະສານໄດ້:** ຊ້ອນຫຼາຍອົງປະກອບ (omniselect ໃນຫ້ອງ datagrid, datagrid ໃນເອກະສານ quill) ໂດຍບໍ່ແຍ່ງຊິງປຸ່ມລັດ, ຄລິກຂວາ ຫຼື focus. ນີ້ແມ່ນຈຸດເດັ່ນໃນການແຂ່ງຂັນຂອງ Zealakit.
3. **ປະສົບການທີ່ເປັນເອກະພາບ:** ທຸກແພັກເກັດຕອບສະໜອງຄືກັນກັບແປ້ນພິມ, ເມົາສ໌, ການສຳຜັດ ແລະ ຕົວອ່ານໜ້າຈໍ.
4. **ຮັກສາຄຳໝັ້ນສັນຍາ Zero-Dependency** ໃນ runtime ຂອງຜູ້ໃຊ້.

ເປົ້າໝາຍທາງເທັກນິກ:

1. ມີ runtime ປະສານງານໜຶ່ງດຽວຕໍ່ແຕ່ລະໜ້າ, ເຖິງແມ່ນວ່າຈະມີຫຼາຍສະບັບ engine ຖືກຕິດຕັ້ງຊ້ຳ ຫຼື ປະສົມຫຼາຍ framework ໃນໜ້າດຽວກັນ.
2. Kernel ມີ API ນ້ອຍ, ປ່ຽນແປງໜ້ອຍ; ແຕ່ລະ breaking change ຂອງ kernel ແມ່ນເຫດການທີ່ເກີດຂຶ້ນຍາກ.
3. ເຫຼືອພຽງໜຶ່ງສະບັບການຈັດຕັ້ງປະຕິບັດສຳລັບແຕ່ລະພຶດຕິກຳທີ່ໃຊ້ຮ່ວມກັນ.
4. ຫັນປ່ຽນແຕ່ລະ repo ໂດຍບໍ່ເຮັດໃຫ້ຜູ້ໃຊ້ປັດຈຸບັນພັງ ຖ້າບໍ່ມີ major version ແລະ ຄູ່ມື migration.

## 5. ສະຖາປັດຕະຍະກຳເປົ້າໝາຍ & ກົດລະບຽບການຂຶ້ນກັບ

ການຂຶ້ນກັບຈະໄປຈາກຊັ້ນເທິງລົງຊັ້ນລຸ່ມເທົ່ານັ້ນ. ບັນດາ core import engine; engine ບໍ່ບັນຈຸ ແລະ ບໍ່ຮູ້ຈັກຫຍັງກ່ຽວກັບ core ໃດໆ.

&#91;embedded content: ສະຖາປັດຕະຍະກຳເປົ້າໝາຍ · 4 ຊັ້ນ, ການຂຶ້ນກັບໄປທາງລຸ່ມເທົ່ານັ້ນ&#93;

ກົດລະບຽບບັງຄັບ, ກວດສອບດ້ວຍ lint ຫຼື CI:

1. `ui-engine` ບໍ່ import ແພັກເກັດ `@zealakit/*` ໃດໆ.
2. ໜຶ່ງ `*-core` ອະນຸຍາດໃຫ້ import ພຽງແຕ່ `ui-engine`, ບໍ່ import `*-core` ອື່ນ.
3. ໜຶ່ງ adapter ອະນຸຍາດໃຫ້ຂຶ້ນກັບ core ຂອງຕົນເອງ, ບວກກັບ engine ໃນ peer.
4. ການຂຶ້ນກັບຂ້າມກັນລະຫວ່າງສອງອົງປະກອບອະນຸຍາດໃຫ້ຢູ່ໃນແພັກເກັດປະກອບເທົ່ານັ້ນ, ແລະ ໃນຮູບແບບ `peerDependencies` ເທົ່ານັ້ນ.
5. ບໍ່ re-export type ຂອງແພັກເກັດອື່ນອອກສູ່ API ສາທາລະນະ. Type ທີ່ໃຊ້ຮ່ວມກັນ (ຕົວຢ່າງ `Placement`) ວາງໄວ້ໃນ engine.

## 6. ຂອບເຂດ ui-engine

Engine ມີສອງຊັ້ນທີ່ມີລະດັບຄຳໝັ້ນສັນຍາຄວາມໝັ້ນຄົງແຕກຕ່າງກັນ. Kernel ແມ່ນໂປຣໂຕຄໍລະຫວ່າງແພັກເກັດ ດັ່ງນັ້ນຈຶ່ງເກືອບບໍ່ໄດ້ປ່ຽນ. Utilities ອະນຸຍາດໃຫ້ປ່ຽນແປງໄວກວ່າ.

| Module | ຊັ້ນ | Entry | ແຫຼ່ງຖອດຖອນ | ແພັກເກັດທີ່ໃຊ້ຫຼັກ |
| --- | --- | --- | --- | --- |
| global-state (registry ມີ version) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | ທັງໝົດ |
| Layer stack & dismissal (Esc, ຄລິກນອກ, ລຳດັບຊັ້ນ) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (containment, restore, ແຍກແປ້ນພິມ/ເມົາສ໌) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, ກ່ອງໂຕ້ຕອບ |
| Id | Kernel | `@zealakit/ui-engine` | ທຸກແພັກເກັດ | ທັງໝົດ |
| Announcer (live region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (ຂຽນເອງ, ແທນ `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, ແຖບເຄື່ອງມື quill |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Store ເບົາ (subscribe/notify) | Utility | `/store` | omniselect, chrono | ບັນດາ `*-core` |

ຂອບເຂດ 1.0: kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) ພ້ອມກັບ /pointer, /keyboard, /position. /presence ແລະ /store ຢູ່ຫຼັງ 1.0, ຕາມຄວາມຕ້ອງການ; ສະນັ້ນການທີ່ notice, disclosure ແລະ omniselect ປ່ຽນ animation ໄປໃຊ້ /presence ຈະເຮັດເມື່ອ /presence ອອກມາເທົ່ານັ້ນ.

ນອກຂອບເຂດ:

- CSS, ສີ, ຮູບແບບຕົວອັກສອນ: ຂຶ້ນກັບຊັ້ນໜ້າຕາໃນອະນາຄົດ, ຍັງບໍ່ທັນໄດ້ສ້າງ ແລະ ຍັງບໍ່ມີຊື່ທາງການ.
- ທຸລະກິດສະເພາະຂອງແຕ່ລະແພັກເກັດ: grid navigation ຂອງ datagrid, drag engine ຂອງ chrono, lexer ຂອງ pattern-input. ຖອດຖອນສະເພາະເມື່ອມີ 2 ແພັກເກັດຂຶ້ນໄປໃຊ້ຄວາມໝາຍດຽວກັນ.
- ໂຄດທີ່ຕິດກັບ framework (hook, composable, rune): ຂຶ້ນກັບ adapter.
- Controller ຂອງ overlay (tooltip, context menu, popover): ຍັງຄົງຢູ່ໃນ `overlay-core`.

ໂປຣໂຕຄໍ singleton: ທຸກສະຖານະທົ່ວໜ້າຢູ່ພາຍໃຕ້ key `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. ສອງສະບັບ engine ທີ່ມີ `v<N>` ດຽວກັນຈະໃຊ້ສະຖານະຮ່ວມກັນ. ເມື່ອໂຄງສ້າງສະຖານະປ່ຽນໃຫ້ເພີ່ມ `N`; ອະນຸຍາດໃຫ້ເພີ່ມພ້ອມກັບ major ໜຶ່ງຂອງ engine ເທົ່ານັ້ນ.

## 7. ການປ່ຽນແປງຕາມແຕ່ລະແພັກເກັດ

| ແພັກເກັດ | ການປ່ຽນແປງ | ລະດັບ version | Breaking ກັບຜູ້ໃຊ້ບໍ່? |
| --- | --- | --- | --- |
| ui-engine (ໃໝ່) | ສຳເລັດ kernel, ຂຽນ test, ເອົາ `private` ອອກ, publish `1.0.0-beta.1` ແລ້ວ `1.0.0` | 1.0.0-beta.1 → 1.0.0 | ບໍ່ (ແພັກເກັດໃໝ່) |
| overlay | `overlay-core` import kernel ຈາກ engine, ຮັກສາທຸກ export ເກົ່າດ້ວຍ re-export; ປະກາດ engine ໃນ peer; ຫຼັງຈາກນັ້ນປ່ຽນ `@floating-ui/dom` ດ້ວຍ `/position` | 1.x minor, ແລ້ວ 2.0 ເມື່ອເອົາ export ເກົ່າອອກ | ສະເພາະເມື່ອຂຶ້ນ 2.0 |
| omniselect | ແຍກ popover ໄປ `omniselect-popover-*` (ຮູບແບບ chrono-picker), overlay ຍ້າຍໄປ peer; ເອົາ re-export `Placement` ອອກ; core ໃຊ້ engine ສຳລັບ id, announcer, presence, typeahead | 1.0.0 (ກຳລັງ beta) ຫຼື 2.0 | **ມີ**, ຕ້ອງການ migration guide |
| chrono | `chrono-core` ໃຊ້ engine ສຳລັບ id, announcer, global-state; picker ຮັກສາຮູບແບບປັດຈຸບັນ | minor | ບໍ່ |
| datagrid | Context menu ແລະ ຕົວແກ້ໄຂຫ້ອງລົງທະບຽນເຂົ້າ layer stack ແລະ focus scope ຂອງ engine; ປັບມາດຕະຖານ toolchain ໃຫ້ເປັນວິທີ build ດຽວກັນກັບ repo ອື່ນໆ (ກຳລັງໃຊ້ rslib) | ກ່ອນ 1.0 | ບໍ່ (ຍັງບໍ່ໝັ້ນຄົງ) |
| notice | ໃຊ້ announcer, presence, id, global-state ຂອງ engine; region focus ແລະ hotkey ໃຊ້ focus scope | minor | ບໍ່ |
| disclosure | Animation ໃຊ້ `/presence`; ພິຈາລະນາແຍກ `disclosure-core` ເພື່ອໃຫ້ໂຄງສ້າງສອດຄ່ອງກັນ | minor | ບໍ່ |
| pattern-input | ໃຊ້ພຽງແຕ່ id ແລະ announcer ຂອງ engine | minor | ບໍ່ |
| quill (ໃໝ່) | ສ້າງຈາກເລີ່ມຕົ້ນເທິງ engine; ແຖບເຄື່ອງມືລອຍໃຊ້ `/position`, menu ໃຊ້ layer stack | — | — |
| Editor bridge datagrid ↔ quill | ແພັກເກັດປະກອບ, peer: `datagrid-*` + `quill-*` + engine; ແຍກເຫດການ ແລະ ຊິງຄ໌ undo/redo | — | — |

## 8. ສະຖານະການນຳໃຊ້ຫຼັກ

**ສະຖານະການ 1: ຕິດຕັ້ງຕາມຄວາມຕ້ອງການ.** ຜູ້ໃຊ້ຕິດຕັ້ງ `@zealakit/ui-engine`, `@zealakit/datagrid-react` ແລະ `@zealakit/omniselect-react`. ບໍ່ມີແພັກເກັດ overlay ໃດປາກົດໃນ `node_modules`. ຖ້າຕ້ອງການ dropdown ລອຍສຳລັບ omniselect ໃຫ້ຕິດຕັ້ງເພີ່ມ `omniselect-popover-react` ແລະ `overlay-react`.

**ສະຖານະການ 2: ຊ້ອນ 3 ຊັ້ນ quill → datagrid → omniselect.** ຜູ້ໃຊ້ແຊກຕາຕະລາງເຂົ້າໃນເອກະສານຜ່ານ bridge, ຄລິກຂວາເປີດເມນູຖັນ, ແລ້ວເປີດ omniselect ໃນຫ້ອງໜຶ່ງ. ທັງໝົດລົງທະບຽນເຂົ້າ layer stack ແລະ focus scope ດຽວກັນ.

1. Esc ຄັ້ງທີ 1: ປິດລາຍການ omniselect, focus ກັບຄືນໄປຫ້ອງທີ່ກຳລັງແກ້ໄຂ.
2. Esc ຄັ້ງທີ 2: ອອກຈາກໂໝດແກ້ໄຂຫ້ອງ, focus ກັບຄືນໄປຫ້ອງໃນຕາຕະລາງ.
3. Esc ຄັ້ງທີ 3: ສົ່ງຕົວກະພິບກັບຄືນໄປຂໍ້ຄວາມ quill ທັນທີຫຼັງຕາຕະລາງ.
4. ຄລິກອອກນອກ omniselect ແຕ່ຍັງຢູ່ໃນຕາຕະລາງ: ປິດພຽງແຕ່ຊັ້ນເທິງສຸດ, ບໍ່ອອກຈາກໂໝດແກ້ໄຂຫ້ອງ.
5. ຄລິກຂວາໃນຕາຕະລາງເປີດເມນູຂອງ datagrid, ບໍ່ເປີດເມນູຂອງ quill.

**ສະຖານະການ 3: ການແຈ້ງເຕືອນລະບົບ.** ເມື່ອ toast ໃໝ່ປາກົດຂຶ້ນ, `/presence` ປະສານງານເອັບເຟັກເຂົ້າ/ອອກ, announcer ປະກາດເນື້ອໃນຜ່ານ live region ລວມ. ຕຳແໜ່ງການພິມປັດຈຸບັນຂອງຜູ້ໃຊ້ບໍ່ຖືກສູນເສຍ.

**ສະຖານະການ 4: ປະສົມ framework ຫຼື ຕິດຕັ້ງຊ້ຳ.** ໜ້າມີ overlay-react ແລະ omniselect-vue (ຕົວຢ່າງໃນ micro-frontend), ຫຼື npm ຕິດຕັ້ງສອງສະບັບ engine ຍ້ອນ range ຜິດດ່ຽງກັນ. ທັງສອງຍັງຄົງໃຊ້ layer stack ດຽວກັນຜ່ານ registry `globalThis`, ຕາບໃດທີ່ໃຊ້ໂປຣໂຕຄໍ `v<N>` ດຽວກັນ.

## 9. ຄວາມຕ້ອງການທີ່ບໍ່ແມ່ນໜ້າທີ່

| ລະຫັດ | ຄວາມຕ້ອງການ | ວິທີກວດສອບ |
| --- | --- | --- |
| NFR-1 | Zero-dependency: `ui-engine` ບໍ່ມີ `dependencies` | CI ກວດສອບ `package.json` ຂອງ engine ແລະ ທຸກ `*-core` |
| NFR-2 | Tree-shake: `sideEffects: false`, ແຕ່ລະກຸ່ມ utility ແມ່ນ subpath export ໜຶ່ງ | Bundle ທົດລອງ import ພຽງແຕ່ `/position`, ຢືນຢັນວ່າບໍ່ດຶງ focus ຫຼື announcer ມານຳ |
| NFR-3 | ວັດແທກ ແລະ ຕິດຕາມຂະໜາດຂອງ kernel ແລະ ແຕ່ລະ subpath ເພື່ອກວດພົບການເພີ່ມຂຶ້ນຜິດປົກກະຕິ; ບໍ່ກີດຂວາງ release ຍ້ອນຂະໜາດ, ໃຫ້ບູລິມະສິດບັກໜ້ອຍ | `size-budgets.json` ຕາມຮູບແບບ repo chrono, ແລ່ນໃນ CI |
| NFR-4 | Framework-agnostic: ບໍ່ import React, Vue, Svelte; ແລ່ນໄດ້ໃນ Tauri/Electron webview | Lint ຫ້າມ import; example vanilla ແລ່ນໃນ webview |
| NFR-5 | SSR-safe: ບໍ່ແຕະຕ້ອງ `window`/`document` ຕອນ import | Test import ໃນ Node ທີ່ບໍ່ມີ DOM |
| NFR-6 | ປະສິດທິພາບ: listener ທົ່ວໂລກ (keydown, pointerdown) ຕິດຕັ້ງຄັ້ງດຽວສຳລັບທັງໜ້າ, ບໍ່ຕິດຕັ້ງຕາມແຕ່ລະຊັ້ນ | Benchmark datagrid ທີ່ມີຢູ່ບໍ່ຊ້າລົງຫຼັງຈາກປ່ຽນມາໃຊ້ engine |
| NFR-7 | ການທົດສອບອິດສະຫຼະ: ທຸກກົດລະບຽບຂອງ kernel ມີ unit test ດ້ວຍ happy-dom; ສະຖານະການຊ້ອນກັນມີ e2e ເທິງບຣາວເຊີແທ້ | Test ຍ້າຍຈາກ `overlay-core/tests`; e2e ດ້ວຍ Playwright (datagrid ມີການຕັ້ງຄ່າແລ້ວ) |
| NFR-8 | ການເຂົ້າເຖິງ: ປະຕິບັດຕາມຮູບແບບ WAI-ARIA APG ສຳລັບ dialog, menu, listbox, grid | ກວດສອບດ້ວຍມືດ້ວຍ VoiceOver ແລະ NVDA ສຳລັບສະຖານະການ 2 ແລະ 3 |

## 10. Versioning, ຄວາມເຂົ້າກັນໄດ້ & migration

ຫຼັກການ: publish engine ກ່ອນ, ແກ້ໄຂບັນດາ repo ຕາມຫຼັງ. Repo ໃດທີ່ຍັງບໍ່ອັບເກຣດຍັງຄົງແລ່ນສະບັບເກົ່າທີ່ publish ແລ້ວ, ດັ່ງນັ້ນຜູ້ໃຊ້ປັດຈຸບັນບໍ່ໄດ້ຮັບຜົນກະທົບຈົນກວ່າເຂົາເຈົ້າຈະເປັນຝ່າຍອັບ version ເອງ.

1. **ການປະກາດ engine:** ແຕ່ລະ adapter ແລະ ແພັກເກັດປະກອບປະກາດ `@zealakit/ui-engine` ໃນ `peerDependencies` (range `^1`) ແລະ `devDependencies`. Engine ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ bundle ເຂົ້າໃນ adapter.
2. **ການຫັນປ່ຽນທີ່ບໍ່ breaking (minor):** ແພັກເກັດປ່ຽນມາໃຊ້ engine ແຕ່ຮັກສາທຸກ export ສາທາລະນະເກົ່າດ້ວຍ re-export. Export ເກົ່າຕິດ `@deprecated` ແລະ ເອົາອອກໃນ major ຕໍ່ໄປເທົ່ານັ້ນ.
3. **Breaking (major):** ເອົາການຂຶ້ນກັບແນວນອນອອກ (omniselect → overlay), ລຶບ type ທີ່ຖືກເປີດເຜີຍ, ຫຼື ເອົາ export ເກົ່າອອກ. ແຕ່ລະ major ມີຄູ່ມື migration ໃນ README ແລະ CHANGELOG.
4. **Peer ໃໝ່ກໍເປັນ breaking:** ຜູ້ໃຊ້ຕ້ອງຕິດຕັ້ງ engine ເອງ. ຖ້ານຳ peer ເຂົ້າໃນ minor ຕ້ອງມີຄຳເຕືອນທີ່ຊັດເຈນເມື່ອຂາດ engine ໃນ runtime, ພ້ອມຄຳແນະນຳການຕິດຕັ້ງ.
5. **Engine 1.0.0-beta:** ໄລຍະ API ຍັງບໍ່ລັອກ. ໃຫ້ overlay ທົດລອງໃຊ້ກ່ອນເທົ່ານັ້ນ. ເມື່ອ kernel ຜ່ານ overlay, omniselect ແລະ datagrid ແລ້ວຈຶ່ງສະຫຼຸບ `1.0.0`.
6. **ໂປຣໂຕຄໍ `v<N>`:** ແຍກຕ່າງຫາກຈາກ semver ຂອງແພັກເກັດ. ເພີ່ມສະເພາະເມື່ອໂຄງສ້າງສະຖານະທີ່ໃຊ້ຮ່ວມກັນປ່ຽນ, ແລະ ມາພ້ອມກັບ major ຂອງ engine ສະເໝີ.
7. **ການເຜີຍແຜ່:** ໃຊ້ changesets ເພື່ອບັນທຶກການປ່ຽນແປງ ແລະ ຊິງຄ໌ version, ເພາະແຕ່ລະແພັກເກັດແມ່ນ repo ແຍກຕ່າງຫາກ.

ໃນລະຫວ່າງການພັດທະນາ, ບັນດາ repo ຜູ້ໃຊ້ສາມາດຊີ້ໄປຫາ engine local ດ້ວຍ `link:` ຫຼື `pnpm link`. ຕ້ອງສົ່ງກັບຄືນເປັນ version ທີ່ publish ແລ້ວກ່ອນ release.

## 11. ແຜນການຈັດຕັ້ງປະຕິບັດ

ການປ່ຽນແປງທຽບກັບ BRD 1.1: kernel ຖືກເຮັດກ່ອນ, quill ແລະ bridge ເຮັດຫຼັງສຸດ. ແຜນການຍັງບໍ່ໄດ້ຕິດວັນທີ; ແຕ່ລະໄລຍະຈະເລີ່ມຕົ້ນສະເພາະເມື່ອຜ່ານປະຕູຄວບຄຸມທາງໜ້າ.

&#91;embedded content: ແຜນການ · 5 ໄລຍະ, 3 ປະຕູຄວບຄຸມ&#93;

ຢຸດພັດທະນາໄລບຣາຣີອື່ນໆຊົ່ວຄາວຈົນກວ່າ ui-engine release ເພື່ອຫຼີກລ່ຽງການເສຍ context. ຫຼັງຈາກ release, ເພີ່ມ headless UI ທັງໝົດຄືນໃໝ່. ການເອົາການຂຶ້ນກັບແນວນອນອອກ (omniselect → overlay) ຢູ່ໃນໄລຍະທີ 2 (GĐ2), ເພາະເຮັດກ່ອນຈະເຮັດໃຫ້ app ເກີດຂໍ້ຜິດພາດ.

## 12. ຄວາມສ່ຽງ & ມາດຕະການ

| ຄວາມສ່ຽງ | ຜົນກະທົບ | ມາດຕະການ |
| --- | --- | --- |
| Engine ຂະຫຍາຍຕົວເປັນ "god package" | ແຕ່ລະ breaking change ດຶງ major ຂອງທັງລະບົບນິເວດ | ແຍກ kernel ແລະ utilities; ຖອດຖອນເຂົ້າ engine ສະເພາະເມື່ອມີ 2 ແພັກເກັດຂຶ້ນໄປໃຊ້ຄວາມໝາຍດຽວກັນ; review API kernel ກ່ອນ 1.0 |
| ຊ້ຳສະບັບ engine ໃນ `node_modules` | ສອງ layer stack, Esc ປິດຜິດຊັ້ນ | Peer `^1` ບວກກັບ registry `globalThis` ທີ່ມີ version (ສະຖານະການ 4) |
| ເຮັດໃຫ້ຜູ້ໃຊ້ປັດຈຸບັນພັງເມື່ອແຍກ omniselect | ຂໍ້ຜິດພາດຂາດ module, ເສຍ type `Placement` | Release major ຫຼື ສວຍໂອກາດຕອນຍັງເປັນ beta; migration guide; ຮັກສາ re-export deprecated ໜຶ່ງ version |
| ຂຽນ positioning ຄືນໃໝ່ແທນ `@floating-ui/dom` ເຮັດໃຫ້ເກີດບັກກຳນົດຕຳແໜ່ງ | Popover ບ່ຽງ, ປີ້ນຜິດເມື່ອແຕະຂອບ | ເຮັດຫຼັງ kernel; ແລ່ນ test ປຽບທຽບຜົນກັບ floating-ui ເທິງຊຸດກໍລະນີດຽວກັນກ່ອນປ່ຽນແທນ |
| Repo ແຍກຕ່າງຫາກເຮັດໃຫ້ການພັດທະນາພ້ອມກັນ engine ແລະ ແພັກເກັດຜູ້ໃຊ້ຊ້າ | ຕ້ອງ publish ແລະ ອັບ version ຢ່າງຕໍ່ເນື່ອງ, ງ່າຍຕໍ່ການຜິດດ່ຽງ version | ຮັກສາ repo ແຍກຕ່າງຫາກໃນ org (ສະຫຼຸບແລ້ວ, ບໍ່ monorepo); ເມື່ອພັດທະນາຂະໜານກັນໃຊ້ `pnpm link` |
| ຄວາມໝາຍຜິດດ່ຽງລະຫວ່າງສະບັບຊ້ຳ (ຕົວຢ່າງ 4 ສະບັບ animation) | ລວມແລ້ວພຶດຕິກຳຂອງແພັກເກັດໜຶ່ງປ່ຽນໄປຢ່າງງຽບໆ | ຂຽນ test ພຶດຕິກຳໃຫ້ແຕ່ລະສະບັບກ່ອນລວມ; ລວມຕາມແຕ່ລະແພັກເກັດ, ບໍ່ລວມເທື່ອດຽວ |
| quill ແລະ bridge ຖືກຂຽນກ່ອນ kernel ໝັ້ນຄົງ | ເພີ່ມໜຶ່ງສະບັບ layer/focus ສະເພາະທີ່ຕ້ອງລວມໃນພາຍຫຼັງ | ກີດຂວາງ: quill ເລີ່ມຕົ້ນສະເພາະຫຼັງຈຸດໝາຍ G1 (ໝວດ 11) |
| ຊັບພະຍາກອນຄົນດຽວ, ຫຼາຍ repo | ຄວາມຄືບໜ້າແກ່ຍາວ, ງ່າຍຕໍ່ການປະຖິ້ມກາງຄັນ | ແຕ່ລະໄລຍະມີຄຸນຄ່າສະເພາະຕົວເມື່ອຢຸດ; ໃຫ້ບູລິມະສິດ overlay, omniselect, datagrid |

## 13. ມາດຖານການກວດຮັບ

- [ ] ບໍ່ມີແພັກເກັດ `*-core` ຫຼື adapter ໃດມີແພັກເກັດອົງປະກອບອື່ນໃນ `dependencies`. ການຂຶ້ນກັບຂ້າມກັນຢູ່ໃນແພັກເກັດປະກອບເທົ່ານັ້ນ, ໃນຮູບແບບ peer.
- [ ] ຕິດຕັ້ງ datagrid-react + omniselect-react ໃນໂຄງການວ່າງ: `node_modules` ມີພຽງໜຶ່ງ `@zealakit/ui-engine` ແລະ ບໍ່ມີແພັກເກັດ overlay ໃດໆ.
- [ ] `ui-engine` ແລະ ທຸກ `*-core` ມີ `dependencies` ວ່າງເປົ່າ (ລວມທັງການເອົາ `@floating-ui/dom` ອອກ).
- [ ] ບໍ່ມີໄຟລ໌ `global-state.ts` ຫຼື announcer ສະເພາະໃນແພັກເກັດອີກຕໍ່ໄປ; ທຸກ key ສະຖານະທົ່ວໜ້າຢູ່ພາຍໃຕ້ namespace `@zealakit/ui-engine/v<N>`.
- [ ] E2e ສະຖານະການ 2 ຜ່ານເທິງ Chromium, Firefox, WebKit: 3 ຄັ້ງ Esc ປິດຖືກລຳດັບ, ຄລິກນອກປິດພຽງແຕ່ຊັ້ນເທິງສຸດ, ຄລິກຂວາເປີດຖືກເມນູ.
- [ ] E2e ສະຖານະການ 4 ຜ່ານ: overlay-react ແລະ omniselect-vue ໃນໜ້າດຽວກັນໃຊ້ layer stack ຮ່ວມກັນ.
- [ ] ຂະໜາດແຕ່ລະ entry ຖືກວັດແທກ ແລະ ບັນທຶກໄວ້ (ບໍ່ກີດຂວາງ release); benchmark datagrid ບໍ່ຊ້າລົງ.
- [ ] ແຕ່ລະ major ມີ migration guide; ຜູ້ໃຊ້ສະບັບ minor ບໍ່ຕ້ອງແກ້ໂຄດ.

## 14. ການຕັດສິນໃຈອອກແບບ

| ຄຳຖາມ | ທາງເລືອກ | ຂໍ້ສະເໜີ |
| --- | --- | --- |
| ການຈັດຕັ້ງ repo | ແຕ່ລະແພັກເກັດໜຶ່ງ repo ແຍກໃນ org zealakit (ສະຫຼຸບແລ້ວ). Monorepo ຖືກປະຕິເສດ | ຮັກສາ repo ແຍກ; engine ນ້ອຍທີ່ສຸດ, ໃຊ້ຮ່ວມກັນຜ່ານ npm. ສະຫຼຸບແລ້ວ |
| Positioning | ຮັກສາ `@floating-ui/dom` / ຂຽນເອງໃນ `/position` | ຂຽນເອງໃນ /position ເພື່ອຮັກສາ Zero-Dependency; ຢູ່ໃນ 1.0, overlay ຕ້ອງເອົາ @floating-ui/dom ອອກກ່ອນ engine ຂຶ້ນ 1.0. ສະຫຼຸບແລ້ວ |
| ແຍກ omniselect | Major ໃໝ່ / ສວຍໂອກາດຕອນຍັງ `1.0.0-beta` | ເຮັດໃນ GĐ2, ຫຼັງຈາກ engine release; ຖ້າ omniselect ຍັງ beta ໃຫ້ລວມເຂົ້າ 1.0.0 |
| ງົບປະມານຂະໜາດ kernel ແລະ subpath | ວັດແທກ ແລະ ຕິດຕາມ; ບໍ່ກີດຂວາງ release ຍ້ອນຂະໜາດ | ວັດແທກຫຼັງ build ສະອາດ, ບັນທຶກໃນ README; ຄຸນນະພາບ ແລະ ບັກໜ້ອຍສຳຄັນກວ່າຂະໜາດ. ສະຫຼຸບແລ້ວ |
| disclosure ມີແພັກເກັດ core ສະເພາະບໍ່ | ຮັກສາໂລຈິກໃນ vanilla / ແຍກ `disclosure-core` | ແຍກ, ເພື່ອໃຫ້ທຸກແພັກເກັດມີໂຄງສ້າງດຽວກັນ |
| ຊື່ເອີ້ນ | `ui-engine` (BRD) / `client engine` (ແຜນວາດເກົ່າ) | ເປັນເອກະພາບ `@zealakit/ui-engine` |
| Toolchain build | tsc (ສ່ວນໃຫຍ່ repo) / rslib (datagrid) | ເປັນເອກະພາບວິທີດຽວ, ຕັດສິນໃຈເມື່ອອັບເກຣດແຕ່ລະ repo |
| Background inert ສຳລັບ modal | ໃນ overlay / ໃນ engine | ຮັກສາໃນ overlay (ນັບອ້າງອີງພາຍໃນ), ນຳໃຊ້ສະເພາະຊັ້ນ modal; ຍ້າຍເຂົ້າ engine ເມື່ອແພັກເກັດທີສອງຕ້ອງການ modal. ສະຫຼຸບແລ້ວ |
| Overlay ຂະໜານ (ບໍ່ modal) | ຄ່າເລີ່ມຕົ້ນຄື modal / ໃຫ້ປິດແຕ່ລະພຶດຕິກຳ | ຄ່າເລີ່ມຕົ້ນແມ່ນພຶດຕິກຳທີ່ປອດໄພ; dev ປິດແຕ່ລະຕົວເລືອກເທິງ layer ເອງ (modal, outsidePress, escapeKey). ລາຍລະອຽດໃນສະເປັກທາງເທັກນິກໝວດ 4. ສະຫຼຸບແລ້ວ |
| ຂໍ້ກຳນົດ API | type ຫຼື interface; ຊື່ຟັງຊັນ; ຄຳນຳໜ້າ id | ໃຊ້ type, ບໍ່ໃຊ້ interface; ຟັງຊັນສ້າງຊັບພະຍາກອນທີ່ຕ້ອງປ່ອຍຕັ້ງຊື່ create\*; id ມີຄຳນຳໜ້າ zealakit-. ລາຍລະອຽດໃນສະເປັກທາງເທັກນິກ. ສະຫຼຸບແລ້ວ |
