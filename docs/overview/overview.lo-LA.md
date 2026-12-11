# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

ແກນກາງ (kernel) ທີ່ບໍ່ຂຶ້ນກັບເຟຣມເວີກ ເຊິ່ງໃຊ້ຮ່ວມກັນໂດຍແພັກເກັດ Zealakit UI: runtime ດຽວທົ່ວທັງໜ້າເວັບທີ່ປະສານງານການປິດຊັ້ນ (layer dismissal), focus scopes, ການລັອກການເລື່ອນ (scroll locking), ແລະ ids ສຳລັບທຸກສຳເນົາຂອງ engine ໃນໜ້າເວັບ. ບໍ່ມີ runtime dependencies, ບໍ່ມີ framework runtime, ແລະບໍ່ມີ styling.

ສະຖານະ: **`1.0.0-beta.3` — ລຸ້ນທົດສອບກ່ອນເປີດຕົວ; APIs ອາດມີການປ່ຽນແປງຈົນກວ່າຈະເຖິງ `1.0.0`.** ຂໍ້ກຳນົດທາງເທັກນິກ ແລະ ການຕັດສິນໃຈໃນການພັດທະນາຢູ່ໃນ [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` ແມ່ນແກນກາງທີ່ບໍ່ຂຶ້ນກັບເຟຣມເວີກ ແລະ ຊຸດເຄື່ອງມືສຳລັບສ້າງ overlays, ເມນູ, ແລະ UI ຫຼາຍຊັ້ນອື່ນໆ. ມັນບໍ່ແມ່ນ component library: ມັນບໍ່ມີ components, ບໍ່ມີ CSS, ແລະ ບໍ່ມີ framework adapters. ຕິດຕັ້ງມັນພຽງຄັ້ງດຽວຕໍ່ໜ້າ; ແພັກເກັດ Zealakit ໃຊ້ມັນເປັນ peer dependency.

## API reference

ເລີ່ມຕົ້ນດ້ວຍ [ຄູ່ມືການເຊື່ອມຕໍ່](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) ແລະ [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). ທຸກ export ສາທາລະນະມີ TSDoc ແລະ ຖືກຕິດຕາມໃນລາຍງານ API ພາຍໃຕ້ [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (ໜຶ່ງລາຍງານຕໍ່ໜຶ່ງ subpath). ສັນຍາລະດັບໜ້າເວັບລະຫວ່າງສຳເນົາ engine ຖືກຂຽນໄວ້ໃນ [`docs/specs/protocol-v1/protocol-v1.lo-LA.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.lo-LA.md).

ຈຸດເຂົ້າສາທາລະນະ: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag`, ແລະ `/clipboard`. ຈຸດເຂົ້າ `@zealakit/ui-engine/internal` ແມ່ນສຳລັບແພັກເກັດ Zealakit ເທົ່ານັ້ນ: ມັນບໍ່ມີການຮັບປະກັນ SemVer ແລະ ບໍ່ໄດ້ຖືກອະທິບາຍໄວ້ທີ່ນີ້. ມັນຈະປ່ຽນແປງສະເພາະໃນລຸ້ນ **minor** ຂອງ engine ເທົ່ານັ້ນ, ບໍ່ແມ່ນ patch, ແລະ ແພັກເກັດທີ່ import ມັນຈະປະກາດ peer ເປັນ `~<minor>` (ໃນໄລຍະ beta: ແມ່ນ `1.0.0-beta.3`).

## Install

ໃນແອັບພລິເຄຊັນ, ຕິດຕັ້ງ engine ຄັ້ງດຽວຄຽງຄູ່ກັບແພັກເກັດ Zealakit ທີ່ໃຊ້:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

ໃນແພັກເກັດທີ່ໃຊ້ engine, ໃຫ້ປະກາດມັນເປັນ peer **ແລະ** dev dependency, ແລະ ຢ່າໃສ່ເປັນ dependency ປົກກະຕິ:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

ແອັບເປັນເຈົ້າຂອງສຳເນົາທີ່ຕິດຕັ້ງພຽງອັນດຽວ. ບໍ່ມີແພັກເກັດໃດຄວນໃສ່ engine ໃນ `dependencies` ຫຼື bundle ມັນເຂົ້າໃນ `dist` ຂອງຕົນເອງ. ຮັກສາການຕິດຕັ້ງໃຫ້ມີບໍ່ເກີນໜຶ່ງສຳເນົາ; ເບິ່ງພາກຕໍ່ໄປ.

## One engine per page

ສະຖານະທົ່ວໜ້າເວັບຖືກເກັບໄວ້ໃນ `globalThis` ພາຍໃຕ້ຄີ `Symbol.for` ທີ່ມີເວີຊັນ, ບໍ່ແມ່ນໃນຕົວແປຂອງ module. ດັ່ງນັ້ນ ສອງສຳເນົາຂອງ engine (ການຕິດຕັ້ງຊ້ຳ, ສອງ micro-frontends) ຈຶ່ງໃຊ້ layer stack, focus stack, scroll-lock count, ແລະ id counter ຮ່ວມກັນ.

`v1` ໃນແຕ່ລະຄີແມ່ນເວີຊັນຂອງ **protocol**. ສຳເນົາທີ່ໃຊ້ protocol ດຽວກັນຈະແບ່ງປັນສະຖານະກັນ; ຮູບຮ່າງສະຖານະຈະເພີ່ມໄດ້ສະເພາະ optional fields ເທົ່ານັ້ນ. ການເພີ່ມເວີຊັນ protocol ຈະເກີດຂຶ້ນສະເພາະເມື່ອ engine ປ່ຽນ major version, ແລະ ເມື່ອນັ້ນລຸ້ນເກົ່າ ແລະ ລຸ້ນໃໝ່ຈະບໍ່ເຫັນກັນອີກ. ຖ້າສອງເວີຊັນຂອງ engine ໃຊ້ `v1` ຮ່ວມກັນ, engine ຈະແຈ້ງເຕືອນຄັ້ງດຽວໃນໂໝດພັດທະນາເພື່ອໃຫ້ກວດພົບການຕິດຕັ້ງປະປົນໄດ້ງ່າຍ.

## Trust model

ສະຖານະລະດັບໜ້າເວັບພາຍໃຕ້ `Symbol.for("@zealakit/ui-engine/v1/...")` ສາມາດຂຽນໄດ້ໂດຍ script ໃດກໍໄດ້ໃນ origin ດຽວກັນ. ຕົວກວດສອບຈະປ້ອງກັນ engine ຈາກຮູບຮ່າງທີ່ຂາດຫາຍ ຫຼື ຜິດຮູບ — ລວມທັງສະຖານະທີ່ຂຽນໂດຍສຳເນົາອື່ນ ຫຼື ເວີຊັນເກົ່າ — ບໍ່ແມ່ນຈາກໂຄດທີ່ເປັນອັນຕະລາຍ. ດັ່ງນັ້ນ protocol ຈຶ່ງສົມມຸດວ່າໂຄດໃນ origin ດຽວກັນແມ່ນເຊື່ອຖືໄດ້; ຢ່າເອີ້ນໃຊ້ scripts ທີ່ບໍ່ໜ້າເຊື່ອຖືໃນ origin ດຽວກັນ.

## API overview

ທຸກຢ່າງລຸ່ມນີ້ຖືກ export ຈາກຮາກຂອງແພັກເກັດ, ພ້ອມ TSDoc ແລະ ຕົວຢ່າງໃນ type declarations.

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

ທຸກພື້ນຜິວທີ່ລອຍຕົວ — popover, ເມນູ, ໄດອາລັອກ, ຊ່ອງຕາຕະລາງທີ່ກຳລັງແກ້ໄຂ — ຈະລົງທະບຽນໜຶ່ງ layer ໃນ stack ດຽວທົ່ວໜ້າເວັບ. ມີພຽງ stack ເທົ່ານັ້ນທີ່ຕັດສິນວ່າ Escape ແລະ ການກົດດ້ານນອກຈະປິດອັນໃດ, ດັ່ງນັ້ນ components ຈຶ່ງບໍ່ຕ້ອງຕິດຕັ້ງ document listeners ຂອງຕົນເອງ.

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

`onDismiss` ແມ່ນສັນຍານດຽວ: engine ບໍ່ເຄີຍປິດ layer ໃຫ້ທ່ານເອງ (§4 ກົດຂໍ້ 5). Escape ປິດໄດ້ສູງສຸດໜຶ່ງ layer ຕໍ່ການກົດໜຶ່ງຄັ້ງ; ການກົດດ້ານນອກສາມາດປິດໄດ້ຫຼາຍອັນ, ໂດຍຢຸດຢູ່ທີ່ layer ໃຕ້ຕົວຊີ້ ຫຼື ທີ່ modal layer.

ຕົວເລືອກການປິດ ແລະ ສູດສຳລັບ overlay ແບບຂະໜານ (ບໍ່ແມ່ນ modal):

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | ໜ້າທີ່ຂອງ overlay, ຕາມ `modal` | ບໍ່ກ່ຽວຂ້ອງ |
| `trap` ໃນ focus scope ທີ່ເຊື່ອມໂຍງ | `false`; ໄດອາລັອກເປີດໃຊ້ມັນ | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (ຫຼື `true` ເພື່ອປິດດ້ວຍ Escape) |
| `dismiss.focusOutside` | `false` | `false` |

ສາມກົດເກນປ້ອງກັນບໍ່ໃຫ້ parallel overlays ເຮັດໃຫ້ layers ອື່ນເສຍຫາຍ: `escapeKey: false` ດູດກືນ Escape (E1) ໃນຂະນະທີ່ `"ignore"` ສົ່ງຜ່ານລົງລຸ່ມ (E15); `outsidePress: false` ຖືກຂ້າມ, ບໍ່ແມ່ນຈຸດຢຸດ (E16); modal ທີ່ເປີດທັບເທິງ parallel overlay ຈະລັອກມັນ (E17).

### Layer stack recipes

ສາມຮູບແບບຄອບຄຸມການນຳໃຊ້ສ່ວນໃຫຍ່: toolbar ທີ່ຍຶດຕິດກັບ editor, ການລາກທີ່ເຮັດໜ້າທີ່ເປັນ layer ຊົ່ວຄາວ, ແລະ panel ໃນ native top layer ຂອງບຣາວເຊີ. ແພັກເກັດ Zealakit ໃຊ້ gesture claim ພາຍໃນເພື່ອໃຫ້ມີການລາກພຽງຄັ້ງດຽວຕໍ່ໜ້າ.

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

Focus scope ຈະຍ້າຍ focus ເຂົ້າໄປດ້ານໃນເມື່ອເປີດໃຊ້ງານ, ສາມາດກັກ Tab ໄວ້ໄດ້ (trap), ແລະ ສົ່ງ focus ຄືນເມື່ອປິດການໃຊ້ງານ.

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

ການສົ່ງ focus ຄືນຈະຖືກຂ້າມເມື່ອຜູ້ໃຊ້ຍ້າຍອອກນອກ scope ແລ້ວ (§5 ກົດຂໍ້ 3). `getModality()` ລາຍງານປະເພດການປ້ອນຂໍ້ມູນຫຼ້າສຸດ (`"keyboard"`, `"pointer"`, `"virtual"`) ສຳລັບການແຕ່ງ focus-ring; `subscribeModality` ຕິດຕາມການປ່ຽນແປງ.

`createRegion({ element, parent, label })` ແລະ `getOwningRegion(target)` ລົງທະບຽນ F6 landmark regions ຈາກຈຸດເຂົ້າຮາກ (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

ມີການນັບການອ້າງອີງທົ່ວໜ້າເວັບ ແລະ ລະຫວ່າງສຳເນົາ engine: ການລັອກທຳອິດຈະເຊື່ອງ overflow ໃນ `documentElement` ແລະ ຊົດເຊີຍ scrollbar, ການປົດລັອກສຸດທ້າຍຈະຟື້ນຟູຄ່າ inline `overflow` ແລະ `padding-right` ເດີມຢ່າງຖືກຕ້ອງ (ລວມທັງ `!important`).

`createModalBackground(roots, { exempt })` ກໍນັບການອ້າງອີງຕໍ່ເອກະສານເຊັ່ນດຽວກັນ (`E48`), ໂດຍໝາຍອົງປະກອບພີ່ນ້ອງຂອງ `body` ທີ່ບໍ່ໄດ້ຮັບການຍົກເວັ້ນເປັນ `inert` ແລະ `aria-hidden="true"` ພ້ອມທັງຮັກສາ live regions ແລະ ຟື້ນຟູ attributes ເດີມເມື່ອລ້າງຄ່າ.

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

ຄູ່ຂອງ live regions ທີ່ເຊື່ອງໄວ້ທາງສາຍຕາຈະຖືກສ້າງແບບ lazy ສຳລັບທັງໜ້າ ແລະ ໃຊ້ຮ່ວມກັນໂດຍທຸກສຳເນົາ engine. ຂໍ້ຄວາມຖືກຂຽນຜ່ານ `textContent` ເທົ່ານັ້ນ (ບໍ່ມີການຕີຄວາມ markup), ຂໍ້ຄວາມທີ່ຊ້ຳກັນຈະຖືກລຶບ ແລະ ຂຽນໃໝ່ໃນ frame ຕໍ່ໄປເພື່ອໃຫ້ອ່ານຊ້ຳອີກ, ແລະ region ຈະລ້າງຕົນເອງຫຼັງຈາກ 7 ວິນາທີໂດຍຄ່າເລີ່ມຕົ້ນ (D10). `announce` ບໍ່ເຄີຍຍ້າຍ focus; ໃຫ້ໃຊ້ components ຈິງສຳລັບເນື້ອຫາທີ່ໂຕ້ຕອບໄດ້. ຂໍ້ຈຳກັດທີ່ຮູ້ແລ້ວ: ໂປຣແກຣມອ່ານໜ້າຈໍບາງອັນຈະຂ້າມ live regions ທີ່ຢູ່ນອກ `aria-modal` dialog (ກວດສອບດ້ວຍຕົນເອງໃນແຜນທົດສອບບຣາວເຊີ).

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

`/pointer` ບໍ່ເກັບສະຖານະ: ມັນເພີ່ມ listeners ຕໍ່ element ແລະ ສົ່ງຄືນຟັງຊັນທຳຄວາມສະອາດ. ການກົດຄ້າງ (long press) ມີຄ່າເລີ່ມຕົ້ນ 500 ms ແລະ ໄລຍະເຄື່ອນຍ້າຍ 10 px, ສຳລັບ touch ແລະ pen ເທົ່ານັ້ນ. `onContextMenu` ປັບໃຫ້ການຄລິກຂວາເມົ້າ, ປຸ່ມ ContextMenu / Shift+F10 (ກາງ element), ແລະ ການກົດຄ້າງດ້ວຍນິ້ວ (iOS Safari) ເປັນມາດຕະຖານດຽວກັນ, ແລະ ປ້ອງກັນເມນູຂອງບຣາວເຊີ.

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

`createRovingFocus` ຮັກສາໃຫ້ມີພຽງໜຶ່ງ item ທີ່ tab ໄດ້, ຍ້າຍ focus ດ້ວຍລູກສອນ (ຮອງຮັບທິດທາງ ແລະ RTL), ວົນຮອບ, ຮອງຮັບ Home/End, ແລະ ຂ້າມ items ທີ່ປິດການໃຊ້ງານ. `createTypeahead` ແມ່ນ buffer ພິມຄົ້ນຫາ 500 ms ທີ່ບໍ່ຕິດ listeners ເອງ (ສົ່ງແຕ່ລະ `keydown` ໃຫ້ມັນ), ເລີ່ມຫຼັງຈາກ item ທີ່ເປີດໃຊ້ ແລະ ວົນຮອບ, ໝູນວຽນຕົວອັກສອນຊ້ຳ, ແລະ ຈັບຄູ່ໂດຍບໍ່ສົນໃຈຕົວພິມໃຫຍ່-ນ້ອຍ ແລະ ເຄື່ອງໝາຍວັນນະຍຸດ, ລວມທັງຕົວ `đ` ພາສາຫວຽດນາມ (`"dau"` ຊອກພົບ `"Đậu"`). ຍະຫວ່າງສືບຕໍ່ການຄົ້ນຫາ ແຕ່ບໍ່ເຄີຍເລີ່ມການຄົ້ນຫາໃໝ່.

ທັງສອງ helpers ຍັງມີ **index mode** ສຳລັບ collections ແບບ virtualized, ເຊິ່ງສະແດງຜົນພຽງແຕ່ບາງສ່ວນຂອງ items: ສົ່ງ `count` + `getItemAt` (ແລະ `ensureRendered` ຖ້າຕ້ອງການ) ໃຫ້ `createRovingFocus`, ຫຼື `count` + `getTextAt` ໃຫ້ `createTypeahead`. ການເຄື່ອນຍ້າຍ ແລະ typeahead ຈະເຮັດວຽກກັບ logical indexes, ສະແດງຜົນ item ກ່ອນ focus ມັນ, ແລະ ບໍ່ສະແກນເກີນ `count` items ຕໍ່ການກົດປຸ່ມໜຶ່ງຄັ້ງ. ສອງໂໝດນີ້ເປັນ discriminated union, ດັ່ງນັ້ນການປົນ `items` ກັບ `count` ຈະບໍ່ compile.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` ຕິດຕາມການພິມ IME composition ຂອງ input ໜຶ່ງອັນ: `composing`, `data` ທີ່ໝາຍໄວ້, ແລະ `justEnded(event)`, ເຊິ່ງຍັງຄົງເປັນ `true` ຕະຫຼອດ task ຫຼັງຈາກ `compositionend` ເພື່ອບໍ່ໃຫ້ Enter ຢືນຢັນໃນ Safari ຖືກເຂົ້າໃຈວ່າເປັນຄຳສັ່ງ. `isImeComposing` ຖືກ re-export ເພື່ອໃຫ້ທຸກ handler ໃຊ້ນິຍາມດຽວກັນ (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` ຂັບເຄື່ອນການນຳທາງ `aria-activedescendant` ໂດຍຮັກສາ DOM focus ໄວ້ທີ່ `container` (`E43`), ຮອງຮັບ `ensureRendered` ແບບ async ພ້ອມການຍົກເລີກການເຄື່ອນຍ້າຍທີ່ລ້າສະໄໝ (`E27`), ການເລື່ອນໃຫ້ເຫັນໃກ້ສຸດ (`E44`), ແລະ ຂ້າມ IME composition (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) ໃຫ້ການຈັບຄູ່ທາງລັດຂ້າມແພລດຟອມ (`Mod`) ແລະ ບໍ່ຂຶ້ນກັບແປ້ນພິມ (`event.code`) ພ້ອມທັງກັ່ນຕອງ AltGr, dead keys, ແລະ IME composition. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) ປະຕິບັດການນຳທາງແປ້ນພິມ WAI-ARIA Window Splitter ພ້ອມຮອງຮັບ RTL ແລະ ການອັບເດດ `aria-value*`.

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

`computePosition` ເປັນແບບ synchronous (D19) ແລະ ສົ່ງຄືນ `x`, `y`, `placement` ສຸດທ້າຍ, `strategy`, `rects` ທີ່ວັດແທກໄດ້, ແລະ `shift` ທີ່ນຳໃຊ້. ຕຳແໜ່ງແມ່ນ 12 ຄ່າຂອງ floating-ui ທີ່ຮອງຮັບ RTL; ຕົວເລືອກແມ່ນ `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary`, ແລະ `strategy`. ມັນບໍ່ມີ middleware array:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | ຄຳນວນຈາກ `result.rects` ແລະ `result.shift` (D11) |

`autoUpdate` ເປັນເຈົ້າຂອງ listeners ແລະ observers ສະເພາະ instance (D20), ລວມການອັບເດດເປັນໜຶ່ງຄັ້ງຕໍ່ frame, ແລະ ລຶບທຸກຢ່າງເມື່ອທຳຄວາມສະອາດ. ຊຸດທົດສອບ parity ຂອງ engine ເອງປຽບທຽບມັນກັບ `@floating-ui/dom` ໃນ Chromium, Firefox, ແລະ WebKit.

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

`createFloating` ເຊື່ອມຕໍ່ການຈັດວາງຕຳແໜ່ງ, `autoUpdate`, ການຫາເປົ້າໝາຍ portal (`resolvePortalTarget`), ການປິດ layer, ແລະ ການກັກ focus ທາງເລືອກເຂົ້າເປັນ handle ດຽວ (`open()`, `close()`, `setOptions()`, `destroy()`). ໃຊ້ `portal: "auto"` ເພື່ອໃຫ້ popovers ທີ່ເປີດພາຍໃນ modal dialog ຢູ່ນອກ ancestors ທີ່ເປັນ `inert`.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` ຈະສຳເລັດເມື່ອ CSS/WAAPI animations ທີ່ມີຈຸດສິ້ນສຸດຂອງ element ຈົບລົງ: ທັນທີເມື່ອບໍ່ມີຫຍັງເຄື່ອນໄຫວ (E32), ແລະ ຫຼັງຈາກ `timeout` ປ້ອງກັນເທົ່ານັ້ນເມື່ອ animations ບໍ່ສິ້ນສຸດ (E33). `createPresence` ຫຸ້ມມັນດ້ວຍ `exit()`, `cancel()` (ບໍ່ມີ completion ຫຼັງຈາກ cancel, E34), ແລະ `destroy()`. ຄ່າເລີ່ມຕົ້ນຂອງ timeout ແມ່ນ 1000 ms; notice ສົ່ງ 10000 ms ສຳລັບ toast ທີ່ຍາວກວ່າ. `prefers-reduced-motion` ແມ່ນການຕັດສິນໃຈຂອງແພັກເກັດ: presence ລໍຖ້າສິ່ງທີ່ກຳລັງແລ່ນຢູ່ຈິງ, ແລະ ສຳເລັດທັນທີເມື່ອແພັກເກັດລຶບ animation ອອກ (E36). `/presence` ຍັງ export ປະເພດເວລາທີ່ໃຊ້ຮ່ວມກັນໂດຍ components (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): ສະເພາະ types ເທົ່ານັ້ນ, ແລະ ແຕ່ລະ component ຮັກສາຄ່າເລີ່ມຕົ້ນຂອງຕົນເອງ (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` ຈັບ gesture ທົ່ວໜ້າເວັບທີ່ຂີດຈຳກັດກ່ອນທີ່ຈະເອົາ pointer capture (E23), ເຄົາລົບເຈົ້າຂອງ `data-zealakit-gesture-handle` ພາຍນອກ (E25), ຍົກເລີກເມື່ອເກີດ native `dragstart` (E26) ຫຼື Escape ຜ່ານ temporary layer, ຈັບ interaction lock, ລວມການເຄື່ອນທີ່ ແລະ ການອັບເດດ `createAutoScroll` ເປັນໜຶ່ງຮອບ `requestAnimationFrame` (NP9), ແລະ ລະງັບ `click` ທີ່ຕາມມາ. ຍັງ export `clampPoint`, `snapToStep`, `snapToGrid`, ແລະ `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` ດຶງຄ່າດິບຂອງ `files`, `text`, `html`, `uriList` (`parseUriList`), ແລະ custom MIME ໂດຍບໍ່ເຄີຍ parse HTML ເຂົ້າໃນ DOM (`E49`, `NS8`), ໃນຂະນະທີ່ `isSafeUrlScheme` ບລັອກ URLs ທີ່ຖືກປິດບັງແບບ `javascript:`, `vbscript:`, ແລະ `data:` ທີ່ບໍ່ແມ່ນຮູບພາບ (`E50`, `NS9`).

## Server rendering

ການ import ແພັກເກັດບໍ່ມີຜົນຂ້າງຄຽງ: ບໍ່ແຕະຕ້ອງ `window`, `document`, listeners, ຫຼື timers ຈົນກວ່າຈະເອີ້ນໃຊ້ API. ສະຖານະໜ້າເວັບຖືກສ້າງແບບ lazy ແລະ ບໍ່ເກັບ DOM references ເມື່ອຢູ່ຊື່ໆ.

`createId` ໃຊ້ຕົວນັບດຽວທົ່ວໜ້າເວັບ ແລະ **ບໍ່** ຮັບປະກັນຄ່າດຽວກັນລະຫວ່າງ server ແລະ client. ໃນ SSR, ໃຫ້ໃຊ້ກົນໄກຂອງເຟຣມເວີກ (ເຊັ່ນ `useId` ຂອງ React) ສຳລັບ markup ແລະ ສະຫງວນ `createId` ໄວ້ສຳລັບໂຄດ client-only ຫຼື vanilla.

## Browser support

Baseline "widely available". ຕາຕະລາງການປ່ອຍລຸ້ນແລ່ນການທົດສອບໃນບຣາວເຊີຈິງ Chromium, Firefox, ແລະ WebKit, ບວກກັບ unit tests ໃນ Node ດ້ວຍ `happy-dom`; ເບິ່ງ `docs/specs/` ແລະ CI workflows.

## Security

- ບໍ່ມີ `innerHTML`, `outerHTML`, ຫຼື `insertAdjacentHTML`; ເນື້ອຫາຖືກຂຽນຜ່ານ nodes ແລະ `textContent`.
- ບໍ່ມີ `eval`, `new Function`, ການແຊກ `<style>` elements, ແລະ ບໍ່ມີ `setAttribute("style")`. Styles ຖືກຂຽນຜ່ານ CSSOM (`element.style.setProperty`), ດັ່ງນັ້ນ CSP ທີ່ເຂັ້ມງວດຈຶ່ງບໍ່ຕ້ອງການ `unsafe-inline`, ແລະ Trusted Types ບໍ່ໄດ້ຮັບຜົນກະທົບ.
- ບໍ່ມີຂໍ້ມູນລັບໃດຖືກເກັບໄວ້ໃນ `globalThis`: ທຸກ script ໃນໜ້າເວັບສາມາດອ່ານຄີ `Symbol.for` ໄດ້.

## Size

ຂະໜາດ byte ຫຼັງ minify ຕໍ່ entry, ວັດແທກດ້ວຍ `pnpm size` (ລວມ gzip/brotli). ຂະໜາດແມ່ນລາຍງານໃຫ້ຮູ້, ບໍ່ໄດ້ບັງຄັບ; ບໍ່ເຄີຍບລັອກການປ່ອຍລຸ້ນ.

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
