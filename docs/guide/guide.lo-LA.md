# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

ຄູ່ມືນີ້ອະທິບາຍວິທີການຕິດຕັ້ງ, ປະກອບ, ແລະ ເຜີຍແຜ່ແອັບພລິເຄຊັນ ຫຼື component libraries ທີ່ສ້າງຂຶ້ນເທິງ `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

ຕິດຕັ້ງ `@zealakit/ui-engine` ພຽງຄັ້ງດຽວຄຽງຄູ່ກັບແພັກເກັດ Zealakit UI ທີ່ທ່ານໃຊ້:

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

ປະກາດ `@zealakit/ui-engine` ໃນ `peerDependencies` ແລະ `devDependencies` ສະເໝີ — ຢ່າໃສ່ໃນ `dependencies`, ແລະ ຢ່າ bundle ມັນເຂົ້າໃນຜົນລັບຂອງແພັກເກັດ:

```json
{
  "peerDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  },
  "devDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  }
}
```

ທັງ 8 ຈຸດເຂົ້າສາທາລະນະປະຕິບັດຕາມ SemVer ພາຍໃຕ້ `1.0.0` (`@zealakit/ui-engine/internal` ຖືກລຶບອອກກ່ອນ `1.0.0` ຕາມ `D37`). ໃຫ້ import `acquireInteractionLock` ແລະ gesture helpers ຈາກ `@zealakit/ui-engine/drag`, ແລະ `createRegion` / `createModalBackground` ຈາກ `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Runtime kernel ທົ່ວໜ້າເວັບ | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | ວົງຈອນຊີວິດຄົບຖ້ວນຂອງ floating surface | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | ການຄຳນວນຕຳແໜ່ງແບບ synchronous ແລະ auto-update | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | ການປະສານງານ animation ຂາອອກ CSS/WAAPI | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME, shortcuts | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | ການກົດຄ້າງ touch/pen ແລະ context menu | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | ຊ່ວງການລາກ pointer ທີ່ປອດໄພຕໍ່ gesture | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | ການອ່ານ `DataTransfer` ແລະ ກວດ URL ຢ່າງປອດໄພ | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

ປະສົມປະສານ `createLayer`, `createFocusScope`, `createScrollLock`, ແລະ `createModalBackground` ເພື່ອໃຫ້ dialogs ທີ່ຊ້ອນກັນ, popovers, ແລະ scroll locks ປະສານງານກັນທົ່ວທັງໜ້າເວັບ:

```ts
import {
  createFocusScope,
  createLayer,
  createModalBackground,
  createScrollLock,
} from "@zealakit/ui-engine";

function openDialog(dialogEl: HTMLElement, onClose: () => void) {
  const unlockScroll = createScrollLock();
  const restoreBackground = createModalBackground(dialogEl);
  const scope = createFocusScope({
    container: dialogEl,
    trap: true,
    initialFocus: "first",
    returnFocus: true,
  });

  const layer = createLayer({
    element: dialogEl,
    modal: true,
    onDismiss: () => {
      cleanup();
      onClose();
    },
  });

  scope.activate();

  function cleanup() {
    layer.release();
    scope.deactivate();
    restoreBackground();
    unlockScroll();
  }

  return cleanup;
}
```

### Floating Popover or Menu

ໃຊ້ `@zealakit/ui-engine/floating` ເມື່ອທ່ານຕ້ອງການການຈັດວາງຕຳແໜ່ງ, auto-update, ການຫາ portal, layer dismissal, ແລະ ການຈັດການ focus ທາງເລືອກເຊື່ອມຕໍ່ເຂົ້າກັນ:

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: triggerButton,
  floating: () => popoverEl,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [triggerButton],
  onOpenChange: (open) => {
    popoverEl.hidden = !open;
  },
});

triggerButton.addEventListener("click", () => {
  if (floating.isOpen) {
    void floating.close();
  } else {
    floating.open();
  }
});
```

### Keyboard Roving Focus & Vietnamese Typeahead

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...listbox.querySelectorAll<HTMLElement>('[role="option"]')];

const roving = createRovingFocus({
  container: listbox,
  items: getItems,
  orientation: "vertical",
  loop: true,
});

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (el) => el.focus(),
});

listbox.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) {
    event.preventDefault();
  }
});
```

### Exit Animations (`@zealakit/ui-engine/presence`)

```ts
import { createPresence } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, {
  onExitComplete: () => panel.remove(),
});

panel.dataset.state = "closed";
presence.exit();
```

## 4. Server Rendering (SSR)

- ການ import subpath ໃດກໍຕາມຂອງ `@zealakit/ui-engine` ບໍ່ມີຜົນຂ້າງຄຽງ ແລະ ບໍ່ເຄີຍແຕະ `window` ຫຼື `document` ໃນເວລາປະເມີນ module.
- ສະຫງວນ `createId()` ໄວ້ສຳລັບໂຄດ client-only ຫຼື vanilla; ໃຫ້ໃຊ້ primitive ສ້າງ ID ທີ່ປອດໄພຕໍ່ hydration ຂອງເຟຣມເວີກ (`useId` ໃນ React/Vue, `$props.id()` ໃນ Svelte 5) ໃນລະຫວ່າງ SSR.

## 5. Security & CSP Guarantees

- ບໍ່ເຄີຍໃຊ້ `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, ຫຼື `style.cssText`.
- ຂຽນ styles ທັງໝົດຜ່ານ CSSOM (`element.style.setProperty`), ຮັກສານະໂຍບາຍ CSP ທີ່ເຂັ້ມງວດ ແລະ Trusted Types ໃຫ້ສົມບູນ.
- ການປະສານງານທົ່ວໜ້າເວັບໃຊ້ຄີ `Symbol.for("@zealakit/ui-engine/v1/...")` ທີ່ມີເວີຊັນໃນ `globalThis`, ໂດຍສົມມຸດວ່າ scripts ໃນ origin ດຽວກັນແມ່ນເຊື່ອຖືໄດ້.

## 6. Further Reading

- [ພາບລວມ (ລາວ)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md)
- [ສັນຍາ Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.lo-LA.md)
- [ຂໍ້ກຳນົດຂອງ Engine](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.lo-LA.md)
- [ການຕັດສິນໃຈດ້ານສະຖາປັດຕະຍະກຳ](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.lo-LA.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
