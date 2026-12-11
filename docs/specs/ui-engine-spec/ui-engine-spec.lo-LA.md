# @zealakit/ui-engine — ສະເປັກທາງເທັກນິກ

Nov 23, 2026 · @nqhed

## 1. ພາບລວມ

`@zealakit/ui-engine` ແມ່ນຊັ້ນ 0 ຂອງລະບົບນິເວດ Zealakit headless: runtime ໜຶ່ງດຽວຕໍ່ແຕ່ລະໜ້າ, ປະສານງານຊັ້ນລອຍ, focus ແລະ ການແຈ້ງເຕືອນສຳລັບທຸກແພັກເກັດ. ເອກະສານນີ້ແມ່ນ **ການອອກແບບເປົ້າໝາຍ**, ບໍ່ໄດ້ອະທິບາຍໂຄດທີ່ມີຢູ່. ໂຄດທີ່ copy ຈາກ `overlay-core` ຍັງບໍ່ທັນໄດ້ກວດສອບ; ເມື່ອຈັດຕັ້ງປະຕິບັດ, ໂຄດຕ້ອງຖືກແກ້ໄຂໃຫ້ກົງກັບສະເປັກນີ້, ບໍ່ແມ່ນກົງກັນຂ້າມ.

ຫຼັກການອອກແບບ:

1. **Kernel ນ້ອຍ ແລະ ໝັ້ນຄົງ.** Kernel ແມ່ນໂປຣໂຕຄໍລະຫວ່າງແພັກເກັດ. ແຕ່ລະ export ຂອງ kernel ແມ່ນຄຳໝັ້ນສັນຍາໄລຍະຍາວ.
2. **ຖອດຖອນສະເພາະເມື່ອມີ 2 ແພັກເກັດຂຶ້ນໄປໃຊ້ຄວາມໝາຍດຽວກັນ.** ບໍ່ເພີ່ມເຄື່ອງມືຊ່ວຍ "ໃຫ້ຄົບຊຸດ". ບໍ່ບັນຈຸຟັງຊັນ generic ແບບ lodash.
3. **Zero-dependency, framework-agnostic, SSR-safe.** ບໍ່ມີ `dependencies`; ບໍ່ import React/Vue/Svelte; ບໍ່ແຕະຕ້ອງ `window`/`document` ຕອນ import.
4. **ບໍ່ຮູ້ຈັກຫຍັງກ່ຽວກັບແພັກເກັດຜູ້ບໍລິໂພກ.** Engine ບໍ່ import ແພັກເກັດ `@zealakit/*` ໃດໆ ແລະ ບໍ່ມີແນວຄວາມຄິດ "popover", "select", "grid".
5. **Singleton ຕາມໜ້າ.** ຫຼາຍສະບັບ engine, ຫຼາຍ framework ໃນໜ້າດຽວກັນຍັງຄົງໃຊ້ສະຖານະໜຶ່ງດຽວຮ່ວມກັນ (ໝວດ 3).

ຂອບເຂດ 1.0:

| ອົງປະກອບ | ຊັ້ນ | ມີໃນ 1.0.0-beta.1 | ມີໃນ 1.0.0 |
| --- | --- | --- | --- |
| ໂປຣໂຕຄໍສະຖານະທົ່ວໜ້າ | Kernel | ມີ | ມີ |
| Layer stack & dismissal | Kernel | ມີ | ມີ |
| Focus scope | Kernel | ມີ | ມີ |
| Scroll lock | Kernel | ມີ | ມີ |
| Id | Kernel | ມີ | ມີ |
| Announcer | Kernel | ບໍ່ມີ | ມີ |
| `/pointer`, `/keyboard`, /position | Utility | ບໍ່ມີ | ມີ |
| `/p``resence`, `/store` | Utility | ບໍ່ມີ | ຫຼັງ 1.0, ຕາມຄວາມຕ້ອງການ |

## 2. ໂຄງສ້າງ repo & ແພັກເກັດ

`zealakit` ແມ່ນ org ເທິງ GitHub ແລະ npm. ແຕ່ລະແພັກເກັດແມ່ນ repo ແຍກຕ່າງຫາກໃນ org; `ui-engine` ກໍເປັນ repo ແຍກຕ່າງຫາກ. ບໍ່ໃຊ້ monorepo.

### 2.1. ບັນດາ repo ໃນ org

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

ບັນດາ repo ແພັກເກັດບໍ່ບັນຈຸໂຄດຂອງ ui-engine. ພວກມັນເອົາ ui-engine ຈາກ npm ຄືກັບທຸກໄລບຣາຣີອື່ນໆ.

### 2.2. ປະກາດ ui-engine ຢູ່ໃສ

| ບ່ອນ | ປະກາດໃນ | ເປັນຫຍັງ |
| --- | --- | --- |
| Repo ແພັກເກັດ (overlay, omniselect...) ທີ່ໃຊ້ engine | `devDependencies` | ເພື່ອ build ແລະ test ໃນ repo |
| Repo ແພັກເກັດ, ແພັກເກັດດຽວກັນນັ້ນ | `peerDependencies` (`^1`) | ບອກໃຫ້ app ຜູ້ໃຊ້ຮູ້ວ່າຕ້ອງການ engine, ແຕ່ບໍ່ຕິດຕັ້ງສະບັບສະເພາະເພີ່ມເອງ |
| App ຂອງຜູ້ໃຊ້ | `dependencies` | ຕິດຕັ້ງພຽງໜຶ່ງສະບັບ engine ສຳລັບທັງ app; ທຸກແພັກເກັດ Zealakit ໃຊ້ສະບັບນີ້ຮ່ວມກັນ |

ແພັກເກັດທີ່ບໍ່ໃຊ້ engine ແມ່ນບໍ່ປະກາດຫຍັງ. ບໍ່ມີແພັກເກັດໃດໄດ້ຮັບອະນຸຍາດໃຫ້ເອົາ engine ໄວ້ໃນ `dependencies` ຫຼື bundle engine ເຂົ້າໃນ `dist` ຂອງຕົນເອງ.

**ຂອບເຂດ peer ເມື່ອໃຊ້ `/internal` (D36, X23):** ແພັກເກັດທີ່ໃຊ້ພຽງ entry ສາທາລະນະປະກາດ peer `^1.0.0-beta.1`. ແພັກເກັດທີ່ import `@zealakit/ui-engine/internal` ປະກາດ peer `~<minor>` — ໃນໄລຍະ beta ແມ່ນ **ຕ້ອງເປັນ** `1.0.0-beta.1` ພໍດີ — ເພາະ `/internal` ອະນຸຍາດໃຫ້ປ່ຽນສະເພາະໃນ minor, ບໍ່ເຄີຍປ່ຽນໃນ patch. ຍ້ອນແນວນັ້ນ app ຈຶ່ງບໍ່ສາມາດດຶງສະບັບ engine minor ທີ່ເຮັດໃຫ້ coordinator ທາງລຸ່ມແພັກເກັດທີ່ publish ແລ້ວປ່ຽນແປງໂດຍພະລະການ.

ຕົວຢ່າງ `package.json` ຂອງ `@zealakit/overlay-react`:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

App ຜູ້ໃຊ້:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

ເມື່ອພັດທະນາ engine ແລະ ແພັກເກັດໜຶ່ງພ້ອມກັນ, repo ແພັກເກັດຊີ້ຊົ່ວຄາວໄປຫາ engine local ດ້ວຍ `pnpm link`, ແລະ ຕ້ອງສົ່ງກັບຄືນເປັນ version ເທິງ npm ກ່ອນ release.

### 2.3. ໂຄງສ້າງ repo ui-engine

```
ui-engine/
├── src/
│   ├── index.ts         # entry ກົກ: kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — ບໍ່ export ສາທາລະນະ
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # type ໃຊ້ຮ່ວມກັນ: Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

`package.json` ຂອງ engine:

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

ກົດລະບຽບ:

- Engine ບໍ່ມີ `dependencies`. CI fail ຖ້າຊ່ອງຂໍ້ມູນນີ້ບໍ່ວ່າງ.
- ສະເພາະສິ່ງທີ່ຢູ່ໃນ `exports` ເທົ່ານັ້ນຈຶ່ງແມ່ນ API ສາທາລະນະ. ບໍ່ import ເລິກແບບ `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` ບໍ່ເຄີຍປາກົດໃນ `exports`. ຂໍ້ຍົກເວັ້ນໜຶ່ງດຽວ (D36): subpath `./internal` ຊີ້ໄປຫາໂຟນເດີບາງໆ `src/internal-api/`, ສະເພາະ export ຕົວປະສານງານທົ່ວໜ້າ (ລາກວາງ, ເຂດ focus F6) ຕາມລາຍຊື່ທີ່ອະນຸຍາດ, ຕິດ `@internal`, ບໍ່ຢູ່ໃນ barrel ກົກ ແລະ ເອກະສານສາທາລະນະ, ບໍ່ມີຄຳໝັ້ນສັນຍາ SemVer. ໂຟນເດີ `src/internal/` ຍັງຄົງບໍ່ເຄີຍຖືກ export.
- ບັນດາ subpath ບໍ່ import ເຊິ່ງກັນແລະກັນ, ຍົກເວັ້ນ `types/` ແລະ `internal/`.

## 3. ໂປຣໂຕຄໍສະຖານະທົ່ວໜ້າ

ທຸກສະຖານະທີ່ໃຊ້ຮ່ວມກັນຢູ່ເທິງ `globalThis` ພາຍໃຕ້ key `Symbol.for` ທີ່ມີ version. ຍ້ອນແນວນັ້ນ ສອງສະບັບ engine (ຕິດຕັ້ງຊ້ຳ, ຫຼື bundle ໃນສອງ micro-frontend) ຍັງຄົງໃຊ້ layer stack ດຽວກັນ.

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

ກົດລະບຽບ:

1. **ລາຍຊື່ຊື່ປິດ.** `StateName` ແມ່ນ union ຄົງທີ່. ການເພີ່ມຊື່ໃໝ່ໄດ້ຮັບອະນຸຍາດໃນ minor; ປ່ຽນ ຫຼື ລຶບຊື່ຕ້ອງເພີ່ມ `PROTOCOL`.
2. **ໂຄງສ້າງສະຖານະແມ່ນສ່ວນໜຶ່ງຂອງໂປຣໂຕຄໍ.** ສະບັບ engine ເກົ່າ ແລະ ສະບັບ engine ໃໝ່ທີ່ມີ `v1` ດຽວກັນຈະອ່ານສະຖານະຂອງກັນແລະກັນ. ອະນຸຍາດໃຫ້ **ເພີ່ມ** ຊ່ອງຂໍ້ມູນທາງເລືອກເທົ່ານັ້ນ; ບໍ່ປ່ຽນ type, ບໍ່ປ່ຽນຄວາມໝາຍ, ບໍ່ລຶບຊ່ອງຂໍ້ມູນ.
3. **ເພີ່ມ `PROTOCOL` ໄປພ້ອມກັບ major ຂອງ engine ເທົ່ານັ້ນ.** ເມື່ອນັ້ນ `v1` ແລະ `v2` ຄົງຢູ່ຂະໜານກັນ ແລະ ບໍ່ເຫັນກັນ. Release note ຕ້ອງບອກເລື່ອງນີ້ຢ່າງຊັດເຈນ.
4. **Lazy ແລະ SSR-safe.** ສະຖານະຖືກສ້າງຄັ້ງທຳອິດທີ່ໃຊ້ເທົ່ານັ້ນ. ເທິງ server, ແຕ່ລະ request ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ຂຽນສະຖານະ DOM ເຂົ້າໃນ `globalThis` (layer, focus ຖືກສ້າງສະເພາະເມື່ອມີ `document`).
5. **Listener hub.** Kernel ຕິດຕັ້ງພຽງໜຶ່ງ listener `keydown` ແລະ ໜຶ່ງ `pointerdown` (capture) ເທິງ `document` ສຳລັບທັງໜ້າ, ເກັບໄວ້ໃນ `listeners`. Listener ຖືກຖອດອອກເມື່ອບໍ່ມີຊັ້ນໃດລົງທະບຽນອີກ.
6. **ກວດພົບສະບັບຊ້ຳ.** ສະຖານະ `layers` ບັນທຶກ version ຂອງ engine ທີ່ສ້າງມັນ. ໃນໂໝດ dev, ຖ້າກວດພົບສອງ version ທີ່ແຕກຕ່າງກັນໃຊ້ພ້ອມກັນ ໃຫ້ພິມຄຳເຕືອນໜຶ່ງຄັ້ງ.

## 4. Kernel: Layer stack & dismissal

ທຸກຊັ້ນລອຍເທິງໜ້າ (popover, menu, dialog, ຫ້ອງທີ່ກຳລັງແກ້ໄຂຂອງ grid, toolbar ຂອງ editor) ລົງທະບຽນເຂົ້າໃນ **ໜຶ່ງ** stack. ມີພຽງ stack ເທົ່ານັ້ນທີ່ຕັດສິນວ່າຊັ້ນໃດໄດ້ຮັບ Esc ຫຼື ຄລິກນອກ; component ບໍ່ຟັງເຫດການເຫຼົ່ານີ້ເອງ.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // ເຂດທີ່ຂຶ້ນກັບຊັ້ນ
  parent?: LayerHandle | null;       // ແມ່ຕາມໂລຈິກ (ໃຊ້ເມື່ອຊັ້ນຖືກ portal ອອກນອກ DOM ຂອງແມ່)
  inside?: ElementSource[];          // ເຂດອື່ນທີ່ຖືວ່າ "ຢູ່ດ້ານໃນ", ຕົວຢ່າງປຸ່ມ trigger
  modal?: boolean;                   // ຄ່າເລີ່ມຕົ້ນ false; true = ກີດຂວາງຄລິກນອກຊອດລົງຊັ້ນລຸ່ມ (inert ພື້ນຫຼັງໂດຍ overlay ຈັດການ)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // ຄ່າເລີ່ມຕົ້ນ true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // ຄ່າເລີ່ມຕົ້ນ true
    focusOutside?: boolean;          // ຄ່າເລີ່ມຕົ້ນ false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = ຊັ້ນລຸ່ມສຸດ
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // ເອີ້ນເມື່ອຊັ້ນປິດ ຫຼື unmount
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

ຄວາມໝາຍ:

1. **ລຳດັບ.** ຊັ້ນທີ່ລົງທະບຽນທີຫຼັງຢູ່ເທິງ. `parent` ໃຊ້ພຽງແຕ່ເພື່ອຮູ້ສາຍພົວພັນແມ່–ລູກ ແລະ ເຂດ "ດ້ານໃນ", ບໍ່ປ່ຽນລຳດັບ.
2. **ເຂດດ້ານໃນຂອງຊັ້ນໜຶ່ງ** = `element` + `inside` + ເຂດດ້ານໃນຂອງທຸກຊັ້ນລູກ (ລວມທັງຊັ້ນລູກທີ່ຖືກ portal).
3. **Esc.** ສະເພາະຊັ້ນເທິງສຸດເທົ່ານັ້ນທີ່ໄດ້ຮັບ. ຖ້າຊັ້ນນັ້ນມີ `escapeKey: false`, ເຫດການຖືກກືນກິນ ແລະ ບໍ່ມີຊັ້ນໃດປິດ (E1). ຖ້າຊັ້ນນັ້ນມີ `escapeKey: "ignore"` ຊັ້ນຈະຖືກຂ້າມ ແລະ Esc ໄປຕໍ່ລົງຊັ້ນທາງລຸ່ມຂອງມັນ (E15). ລະເລີຍຖ້າ `event.defaultPrevented` ຫຼື `event.isComposing` (ກຳລັງພິມ IME).
4. **ຄລິກນອກ.** ຍ່າງຈາກຊັ້ນເທິງສຸດລົງມາ. ແຕ່ລະຊັ້ນທີ່ຈຸດກົດຢູ່ນອກເຂດດ້ານໃນຈະໄດ້ຮັບ `outside-press`. ຢຸດຢູ່ຊັ້ນທຳອິດທີ່ບັນຈຸຈຸດກົດ, ຫຼື ຢູ່ຊັ້ນ `modal`. ຜົນໄດ້ຮັບ: ຄລິກໃສ່ເຂດວ່າງຂອງໜ້າປິດທັງສາຍເມນູ; ຄລິກໃສ່ຊັ້ນແມ່ປິດພຽງແຕ່ຊັ້ນລູກ. ຊັ້ນທີ່ມີ `outsidePress: false` ຖືກຂ້າມບໍ່ແມ່ນຈຸດຢຸດ, ເພື່ອໃຫ້ຊັ້ນທາງລຸ່ມຍັງປິດໄດ້ (E16).
5. **ການຕັດສິນໃຈປິດຂຶ້ນກັບ component.** Engine ພຽງແຕ່ເອີ້ນ `onDismiss`. Component ປ່ຽນ state ເອງ ແລະ ເອີ້ນ `release()`. ຖ້າ component ບໍ່ປິດ, ຊັ້ນຍັງຄົງຢູ່ໃນ stack.
6. **ປິດເປັນສາຍຕ່ອງໂສ້.** ເມື່ອຊັ້ນແມ່ `release()`, ທຸກຊັ້ນລູກທີ່ຍັງເປີດຢູ່ໄດ້ຮັບ `parent-dismissed` ກ່ອນ, ຈາກລູກທີ່ເລິກສຸດຂຶ້ນມາ.
7. **ຊ່ວງເວລາຟັງ.** `pointerdown` ໃນໄລຍະ capture ເທິງ `document`; `keydown` ໃນໄລຍະ bubble ເພື່ອໃຫ້ component ດ້ານໃນ (ຕົວຢ່າງ ຊ່ອງ input) ມີໂອກາດ `preventDefault` ກ່ອນ.

&#91;embedded content: ກະແສ dismissal · Esc ແລະ ຄລິກນອກ&#93;

Esc ບໍ່ເຄີຍປິດເກີນໜຶ່ງຊັ້ນ. ຄລິກນອກສາມາດປິດໄດ້ຫຼາຍຊັ້ນ, ແຕ່ຢຸດທັນທີຢູ່ຊັ້ນທີ່ບັນຈຸຈຸດກົດ ຫຼື ຊັ້ນ modal.

### ຊັ້ນບໍ່ແມ່ນ modal ແລະ overlay ຂະໜານ

ຄ່າເລີ່ມຕົ້ນຂອງຊັ້ນ modal ແມ່ນກີດຂວາງທຸກສ່ວນທີ່ເຫຼືອ: focus ຖືກ trap, ຄລິກນອກບໍ່ຊອດລົງ, ພື້ນຫຼັງຖືກ inert. ບາງ overlay ຕ້ອງການຄົງຢູ່ຮ່ວມກັບໜ້າ (ແຜງປັກໝຸດ, chat bubble, toast ທີ່ມີປຸ່ມ): ເປີດຂຶ້ນມາແຕ່ຍັງໃຫ້ໂຕ້ຕອບກັບດ້ານນອກໄດ້, ປິດດ້ວຍປຸ່ມດ້ວຍມື. ນີ້ບໍ່ແມ່ນຄ່າເລີ່ມຕົ້ນ; dev ເລືອກເອງດ້ວຍຕົວເລືອກອິດສະຫຼະລຸ່ມນີ້.

| ຕົວເລືອກ | ຄ່າເລີ່ມຕົ້ນ | Overlay ຂະໜານ |
| --- | --- | --- |
| modal | false ສຳລັບ popover, true ສຳລັບ dialog | false |
| inert ພື້ນຫຼັງ (ໂດຍ overlay ຈັດການ, ບໍ່ຂຶ້ນກັບ engine) | ຕາມ modal | ບໍ່ນຳໃຊ້ |
| trap ຂອງ focus scope | false, dialog ເປີດ | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (ຫຼື true ຖ້າຕ້ອງການໃຫ້ Esc ປິດໄດ້) |

ສາມກົດລະບຽບເພື່ອໃຫ້ overlay ຂະໜານບໍ່ທຳລາຍຊັ້ນອື່ນ:

- `escapeKey: false` ຍັງຄົງເປັນ E1 (ກືນກິນ Esc, ຊັ້ນມີວຽກທີ່ກຳລັງຄ້າງຢູ່). ຕ້ອງການ "Esc ບໍ່ກ່ຽວຂ້ອງກັບຊັ້ນນີ້" ໃຫ້ໃຊ້ `"ignore"`.
- `outsidePress: false` ໝາຍຄວາມວ່າຊັ້ນບໍ່ແມ່ນຈຸດຢຸດເມື່ອກວດຄລິກນອກ, ດັ່ງນັ້ນ popover ທາງລຸ່ມຍັງປິດເມື່ອກົດອອກນອກ.
- Modal ເປີດຂຶ້ນມາເທິງ overlay ຂະໜານແລ້ວລັອກຊັ້ນນັ້ນນຳ (inert ນຳໃຊ້ກັບທຸກ sibling). Overlay ຂະໜານທີ່ເປີດເມື່ອກຳລັງມີ modal ຕ້ອງຢູ່ໃນຕົ້ນໄມ້ຂອງ modal, ຖ້າບໍ່ດັ່ງນັ້ນມັນຍັງໂຕ້ຕອບໄດ້ໃນຂະນະທີ່ສ່ວນທີ່ເຫຼືອຖືກລັອກ (E17).

## 5. Kernel: Focus scope

Focus scope ຮັກສາ focus ໃນເຂດທີ່ກຳລັງປະຕິບັດການ ແລະ ສົ່ງ focus ກັບຄືນສູ່ບ່ອນທີ່ຖືກຕ້ອງເມື່ອປິດ. ບັນດາ scope ກໍຈັດລຽງເປັນໜຶ່ງ stack ທົ່ວໜ້າ, ແຍກຕ່າງຫາກຈາກ layer stack ແຕ່ສາມາດເຊື່ອມໂຍງກັບຊັ້ນໜຶ່ງໄດ້.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab ໝູນວຽນດ້ານໃນ; ຄ່າເລີ່ມຕົ້ນ false
  initialFocus?: ElementSource | "first" | "container" | "none"; // ຄ່າເລີ່ມຕົ້ນ "first"
  returnFocus?: boolean | ElementSource;            // ຄ່າເລີ່ມຕົ້ນ true: ອົງປະກອບທີ່ມີ focus ຕອນ activate
  layer?: LayerHandle;                              // focus ອອກຈາກ scope -> ຊັ້ນໄດ້ຮັບ "focus-outside" ຖ້າເປີດ
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// ເຄື່ອງມືຊ່ວຍທີ່ບໍ່ມີສະຖານະ
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// ວິທີການປ້ອນຂໍ້ມູນຫຼ້າສຸດ (ສຳລັບ focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

ຄວາມໝາຍ:

1. **Stack.** Scope ທີ່ຫາກໍ activate ຢູ່ເທິງສຸດ ແລະ ຢຸດຊົ່ວຄາວ scope ທາງລຸ່ມ. ສະເພາະ scope ເທິງສຸດເທົ່ານັ້ນທີ່ຖືກ trap. Deactivate ແລ້ວ scope ທາງລຸ່ມທັນທີຈະຖືກຟື້ນຟູ.
2. **ສົ່ງ focus ຄືນ.** ອົງປະກອບຖືກບັນທຶກຕອນ activate. ເມື່ອ deactivate, ຖ້າອົງປະກອບນັ້ນຍັງຢູ່ໃນ DOM ແລະ focus ໄດ້ ໃຫ້ focus ໃສ່ບ່ອນນັ້ນ; ຖ້າບໍ່, ກົດລະບຽບສຳຮອງໃນໝວດ 8.
3. **ບໍ່ແຍ່ງ focus ເມື່ອຜູ້ໃຊ້ຍ້າຍໄປແລ້ວ.** ຖ້າຕອນ deactivate focus ກຳລັງຢູ່ທີ່ອົງປະກອບອື່ນນອກ scope (ຕົວຢ່າງ ຜູ້ໃຊ້ໄດ້ຄລິກໃສ່ຊ່ອງ input ອື່ນແລ້ວ), ບໍ່ສົ່ງ focus ຄືນ.
4. **Trap.** Tab ຢູ່ອົງປະກອບສຸດທ້າຍກັບຄືນໄປອົງປະກອບທຳອິດ, ແລະ ກົງກັນຂ້າມ. ບໍ່ມີອົງປະກອບທີ່ focus ໄດ້ ໃຫ້ຮັກສາ focus ຢູ່ `container` (container ຕ້ອງການ `tabindex="-1"`).
5. **Modality.** ອັບເດດຈາກ `keydown` (keyboard), `pointerdown` (pointer), ແລະ focus ທີ່ບໍ່ມີເຫດການໃດກ່ອນໜ້ານັ້ນ (virtual, ຕົວຢ່າງ ຕົວອ່ານໜ້າຈໍ). ໃຊ້ຮ່ວມກັນ listener hub ຂອງໝວດ 3.

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // ສົ່ງຄືນຟັງຊັນປົດລັອກ
```

- ນັບອ້າງອີງທົ່ວໜ້າ: ລັອກຄັ້ງທຳອິດຈຶ່ງປ່ຽນ style, ປົດລັອກຄັ້ງສຸດທ້າຍຈຶ່ງຟື້ນຟູ. ສອງ dialog ຊ້ອນກັນບໍ່ເຮັດໃຫ້ໜ້າເລື່ອນໄດ້ຄືນເມື່ອ dialog ລູກປິດ.
- ບັນທຶກ ແລະ ຟື້ນຟູຢ່າງແນ່ນອນຄ່າ `overflow` ແລະ `padding-right` ເກົ່າຂອງ `document.documentElement`; ຊົດເຊີຍຄວາມກວ້າງແຖບເລື່ອນເພື່ອບໍ່ໃຫ້ໜ້າກະໂດດ.
- ເອີ້ນຟັງຊັນປົດລັອກສອງຄັ້ງບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ເຮັດໃຫ້ການນັບຕິດລົບ.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- ຕົວນັບທົ່ວໜ້າ, ໃຊ້ຮ່ວມກັນທຸກແພັກເກັດ ດັ່ງນັ້ນ id ຈຶ່ງບໍ່ເຄີຍຊ້ຳເຖິງແມ່ນວ່າຈະປະສົມ framework.
- ບໍ່ຮັບປະກັນຄວາມກົງກັນລະຫວ່າງ server ແລະ client. Adapter ໃຊ້ກົນໄກສະເພາະຂອງ framework ເມື່ອຕ້ອງການ SSR (ຕົວຢ່າງ `useId` ຂອງ React) ແລະ ໃຊ້ `createId` ສະເພາະຢູ່ client ຫຼື vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- ໜຶ່ງຄູ່ live region ທົ່ວໜ້າ (`polite` ແລະ `assertive`), ສ້າງແບບຊ້າເມື່ອເອີ້ນ `announce` ຄັ້ງທຳອິດ, ເຊື່ອງດ້ວຍ CSS visually-hidden, ຕິດໃສ່ `document.body`.
- ການແຈ້ງເຕືອນທີ່ຄືກັນກັບການແຈ້ງເຕືອນກ່ອນໜ້າຍັງຕ້ອງໄດ້ຮັບການອ່ານຄືນ: ລຶບເນື້ອໃນແລ້ວຂຽນຄືນໃນ frame ຖັດໄປ.
- `announce` ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ເອົາ focus. ບໍ່ໃຊ້ສຳລັບເນື້ອໃນທີ່ຕ້ອງການໂຕ້ຕອບ (ນັ້ນແມ່ນໜ້າທີ່ຂອງ component, ຕົວຢ່າງ toast ທີ່ມີປຸ່ມ).

## 7. Utilities

Utilities ບໍ່ຮັກສາສະຖານະທົ່ວໜ້າ ແລະ ສາມາດປ່ຽນໄດ້ໄວກວ່າ kernel. ແຕ່ລະ subpath ຖືກເພີ່ມສະເພາະເມື່ອມີ 2 ແພັກເກັດຂຶ້ນໄປຕ້ອງການ.

| Subpath | API ທີ່ຄາດໄວ້ | ແພັກເກັດທີ່ຕ້ອງການ | ຈຸດໝາຍ |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — ປັບມາດຕະຖານຄລິກຂວາ ແລະ ກົດຄ້າງເທິງສຳຜັດ | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (ລູກສອນ, Home/End, wrap, orientation, RTL), `createActiveDescendant(opts)` (ຍ້າຍ `aria-activedescendant` ໂດຍບໍ່ແຍ່ງ DOM focus, `ensureRendered` async + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (ພິມໄວເພື່ອຊອກຫາ, reset ຫຼັງໄລຍະລໍຖ້າ), `createCompositionGuard(el, { onEnd })` (ສະຖານະ composition ຂອງໜຶ່ງ input: `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (ປຸ່ມລັດຫຼາຍແພລດຟອມ `Mod`, fallback `code`, ກີດຂວາງ AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (Window Splitter ຕາມ APG). ທັງ `createRovingFocus` ແລະ `createTypeahead` ມີ **index mode** ສຳລັບຊຸດສະສົມທີ່ຈຳລອງ (virtualized): `{ count, getItemAt, ensureRendered? }` ສຳລັບ roving ແລະ `{ count, getTextAt, onMatch(item \| null, index) }` ສຳລັບ typeahead; ສົ່ງຜ່ານພຽງໜຶ່ງໃນສອງ mode ເທົ່ານັ້ນ (union, `exactOptionalPropertyTypes` ປະຕິເສດການປະສົມ) | omniselect, overlay menu, disclosure, chrono, treeview (virtualized), quill (mention menu) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — ແທນ `@floating-ui/dom`. `autoUpdate` ຕິດຕາມ `contextElement` ຂອງ virtual reference ສຳລັບ scroll/resize ແລະ ຟັງເພີ່ມ `scroll` ຂອງ visual viewport (A.1, D11) | overlay, omniselect, chrono-picker, quill toolbar | 1.0 (ບັງຄັບເພື່ອໃຫ້ overlay ເອົາ @floating-ui/dom ອອກ) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` ແລະ `waitForExit(el, { timeout?, subtree? })`; ລໍຖ້າ animation/transition ສິ້ນສຸດກ່ອນເອົາອອກຈາກ DOM, ມີ timeout ທີ່ປອດໄພ, ບວກກັບ animation timing types (E37). **ໄດ້ build ໃນ beta.1 ແລ້ວ** ຕາມ X14 (user OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, ບວກກັບ `claimGesture` / `acquireInteractionLock` re-exports | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (ການສະກັດ `DataTransfer` ດິບໂດຍບໍ່ມີການ parse DOM HTML + ການກວດສອບ URL scheme) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` ພ້ອມ `get`, `set`, `subscribe` | ບັນດາ `*-core` | ຫຼັງ 1.0, ສະເພາະຖ້າບັນດາແພັກເກັດເປັນເອກະພາບຄວາມໝາຍໄດ້ |

ບໍ່ຂຶ້ນກັບ engine: grid navigation ຂອງ datagrid, drag engine ຂອງ chrono, lexer ຂອງ pattern-input, ແລະ ທຸກຟັງຊັນ generic ທີ່ບໍ່ກ່ຽວຂ້ອງກັບການໂຕ້ຕອບບຣາວເຊີ.

## 8. ກົດລະບຽບພຶດຕິກຳຂອບ

ສະຖານະການລຸ່ມນີ້ແມ່ນບ່ອນທີ່ແພັກເກັດມັກປະມວນຜົນຜິດດ່ຽງກັນ. ແຕ່ລະແຖວແມ່ນຂໍ້ສະເໜີ; ເມື່ອໄດ້ສະຫຼຸບແລ້ວ, ແຖວນັ້ນຈະກາຍເປັນ test case ບັງຄັບ (ໝວດ 9).

| # | ສະຖານະການ | ກົດລະບຽບທີ່ສະເໜີ |
| --- | --- | --- |
| E1 | ຊັ້ນເທິງສຸດມີ `escapeKey: false` | Esc ຖືກກືນກິນ, ບໍ່ມີຊັ້ນໃດປິດ, ບໍ່ສົ່ງຕໍ່ລົງຊັ້ນລຸ່ມ (ສະຫຼຸບແລ້ວ) |
| E2 | Esc ເມື່ອກຳລັງພິມ IME (ພາສາຫວຽດ, ພາສາຍີ່ປຸ່ນ) | ລະເລີຍຖ້າ `isComposing` ຫຼື `keyCode === 229` |
| E3 | Input ດ້ານໃນຊັ້ນຈັດການ Esc ເອງ (ຕົວຢ່າງ ລຶບຊ່ອງຊອກຫາ) | Input ເອີ້ນ `preventDefault`; engine ລະເລີຍເຫດການທີ່ຖືກ prevent ແລ້ວ |
| E4 | ຄລິກໃສ່ trigger ຂອງຊັ້ນທີ່ກຳລັງເປີດເອງ | ບໍ່ນັບເປັນຄລິກນອກຖ້າ trigger ຢູ່ໃນ `inside`; component toggle ເອງ. ຫຼີກລ່ຽງບັກປິດແລ້ວເປີດຄືນທັນທີ |
| E5 | ຄລິກນອກແຕ່ເປັນປຸ່ມເມົາສ໌ຂວາ ຫຼື ປຸ່ມກາງ | ສະເພາະປຸ່ມຫຼັກ (`button === 0`) ຫຼື ການສຳຜັດເທົ່ານັ້ນຈຶ່ງນັບເປັນຄລິກນອກ. ຄລິກຂວານອກຊັ້ນຈະເປີດເມນູໃໝ່; ເມນູໃໝ່ລົງທະບຽນຊັ້ນຂອງມັນ ແລະ ເມນູເກົ່າປິດຜ່ານ `parent-dismissed` ຫຼື ໂດຍ component |
| E6 | ກົດເລີ່ມໃນຊັ້ນ, ລາກ ແລະ ປ່ອຍອອກນອກ (ທາສີເລືອກຂໍ້ຄວາມ) | ບໍ່ປິດ: ພິຈາລະນາສະເພາະຕຳແໜ່ງ `pointerdown` |
| E7 | ຄລິກໃສ່ແຖບເລື່ອນຂອງໜ້າ | ບໍ່ປິດຖ້າຈຸດກົດຢູ່ນອກ `clientWidth`/`clientHeight` ຂອງ `documentElement` |
| E8 | ຄລິກໃສ່ iframe ຕ່າງແຫຼ່ງ | ບໍ່ໄດ້ຮັບ `pointerdown`. ສະເພາະຊັ້ນທີ່ມີ `focusOutside: true` ເທົ່ານັ້ນຈຶ່ງປິດ (ຜ່ານ blur) |
| E9 | ອົງປະກອບທີ່ຕ້ອງສົ່ງ focus ຄືນຖືກເອົາອອກຈາກ DOM ແລ້ວ | ລອງຕາມລຳດັບ: `container` ຂອງ scope ທາງລຸ່ມທັນທີ, `container` ຂອງຊັ້ນແມ່, `document.body`. ບໍ່ໂຍນຂໍ້ຜິດພາດ |
| E10 | ຊັ້ນຖືກ unmount ໂດຍບໍ່ເອີ້ນ `release()` | ເມື່ອປະມວນຜົນເຫດການ, engine ເອົາຊັ້ນທີ່ມີ `element` ບໍ່ `isConnected` ອອກເອງ ແລະ ເຕືອນໃນ dev |
| E11 | ສອງຊັ້ນລົງທະບຽນໃນ frame ດຽວກັນ | ລຳດັບຕາມຄັ້ງທີ່ເອີ້ນ `createLayer`, ບໍ່ແມ່ນຕາມລຳດັບ DOM |
| E12 | ຊັ້ນລູກຖືກ portal ອອກໄປ `body` | ຍັງຄົງຢູ່ດ້ານໃນຂອງແມ່ຍ້ອນ `parent`. ຄລິກໃສ່ລູກບໍ່ປິດແມ່ |
| E13 | ຫ້ອງທີ່ກຳລັງແກ້ໄຂຂອງ datagrid ແມ່ນ "ຊັ້ນ" ເຖິງແມ່ນວ່າບໍ່ລອຍ | ອະນຸຍາດ: ທຸກສະຖານະທີ່ສາມາດອອກດ້ວຍ Esc ລ້ວນແຕ່ລົງທະບຽນຊັ້ນ. ນີ້ແມ່ນເງື່ອນໄຂເພື່ອໃຫ້ສະຖານະການ Esc 3 ຊັ້ນເຮັດວຽກໄດ້ |
| E14 | ສອງສະບັບ engine ຕ່າງ version ແຕ່ໃຊ້ `v1` ດຽວກັນ | ໃຊ້ສະຖານະຮ່ວມກັນ; ເຕືອນໃນ dev (ໝວດ 3) |
| E15 | ຊັ້ນເທິງສຸດມີ `escapeKey: "ignore"` (overlay ຂະໜານ) | ຊັ້ນຖືກຂ້າມເມື່ອພິຈາລະນາ Esc; Esc ລົງໄປຊັ້ນຖັດໄປທີ່ຮັບ Esc. ຕ່າງຈາກ E1: ບໍ່ກືນກິນ |
| E16 | ຊັ້ນເທິງສຸດມີ `outsidePress: false` | ຖືກຂ້າມເມື່ອກວດຄລິກນອກ, ບໍ່ເປັນຈຸດຢຸດ; ຊັ້ນທາງລຸ່ມຍັງໄດ້ຮັບ outside-press ຖ້າຈຸດກົດຢູ່ນອກເຂດຂອງມັນ |
| E18 | ສອງບ່ອນພ້ອມກັນຂ້າມເກນການເຄື່ອນໄຫວໃນໜຶ່ງ `pointermove` | Listener ທີ່ແລ່ນກ່ອນຊະນະ (§13.3); ບ່ອນທີ່ເຫຼືອໄດ້ຮັບ `null` ແລະ ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ເລີ່ມລາກ (ສະຫຼຸບແລ້ວ) |
| E19 | ອົງປະກອບຂອງເຈົ້າຂອງ gesture ຖືກເອົາອອກລະຫວ່າງການລາກໂດຍບໍ່ `release()` | ຖືກອະນາໄມຕາມ §13.6; ການ claim ຄັ້ງຕໍ່ໄປສຳເລັດ, dev ເຕືອນໜຶ່ງຄັ້ງ (ສະຫຼຸບແລ້ວ) |
| E20 | F6 ເມື່ອ focus ກຳລັງຢູ່ໃນ iframe ຕ່າງແຫຼ່ງ | ໜ້າແມ່ບໍ່ໄດ້ຮັບປຸ່ມ ດັ່ງນັ້ນຈຶ່ງບໍ່ມີຫຍັງເກີດຂຶ້ນ; ບໍ່ມີ workaround (ສະຫຼຸບແລ້ວ) |
| E21 | ອົງປະກອບຂອງໜຶ່ງ region ຖືກເອົາອອກໂດຍບໍ່ `release()` | ຖືກອະນາໄມໃນຄັ້ງ F6, `getOwningRegion` ຫຼື `update()` ຖັດໄປ, dev ເຕືອນໜຶ່ງຄັ້ງ (ແບບ E10, ສະຫຼຸບແລ້ວ); ເຂດທີ່ຍັງບໍ່ເຄີຍ mount ຈະບໍ່ຖືກອະນາໄມ (ລໍຖ້າ portal ຫຼື render ແບບຊ້າ) |
| E17 | Overlay ຂະໜານເປີດເມື່ອກຳລັງມີຊັ້ນ modal | ຕ້ອງຢູ່ໃນຕົ້ນໄມ້ຂອງ modal (ຫຼື ຖືກຍົກເວັ້ນອອກຈາກລາຍຊື່ inert); ຖ້າບໍ່ດັ່ງນັ້ນຍັງໂຕ້ຕອບໄດ້ໃນຂະນະທີ່ພື້ນຫຼັງຖືກລັອກ. Modal ເປີດຂຶ້ນມາເທິງ overlay ຂະໜານແລ້ວລັອກມັນນຳ |
| E22 | ເຂດ focus ຢູ່ໃນ shadow root, ແລະ ລຳດັບ F6 ລະຫວ່າງບັນດາ shadow host | ເຈົ້າຂອງ ແລະ ລຳດັບ F6 ໄປຕາມ **ຕົ້ນໄມ້ composed**. ໜຶ່ງ target ທີ່ຢູ່ໃນ shadow root ຂຶ້ນກັບເຂດດ້ານໃນສຸດທີ່ອົງປະກອບຂອງມັນບັນຈຸສາຍ host ຂອງ target. ສອງເຂດໃນສອງ shadow tree ຕ່າງກັນຖືກຈັດລຽງຕາມ host ດ້ານນອກສຸດທີ່ພວກມັນໃຊ້ຮ່ວມກັນໜຶ່ງ tree, ແລ້ວຕາມຕຳແໜ່ງໃນ host ນັ້ນ (ສະຫຼຸບແລ້ວ) |
| E23 | `setPointerCapture` ກ່ອນທີ່ຈະ claim gesture | Capture **ຫຼັງຈາກ** `claimGesture` ສຳເລັດເທົ່ານັ້ນ. Session ທີ່ capture ກ່ອນຈະທຳລາຍ §13.3 ເພາະທຸກ `pointermove` ຫຼັງຈາກນັ້ນຖືກ retarget ໄປຫາມັນ, ດັ່ງນັ້ນອົງປະກອບດ້ານໃນຈຶ່ງບໍ່ເຄີຍເຫັນເກນ (ສະຫຼຸບແລ້ວ) |
| E24 | ບ່ອນກວດພົບເກນການເຄື່ອນໄຫວ | ຟັງເທິງ **ອົງປະກອບຂອງ gesture ເອງ** (ໄລຍະ bubble) ຫຼື ເທິງ capture target, ບໍ່ເຄີຍຟັງເທິງ `window`/`document`. `window` ໃຊ້ໄດ້ສະເພາະສຳລັບ `blur` ເປັນສັນຍານຍົກເລີກ (ສະຫຼຸບແລ້ວ) |
| E25 | ບູລິມະສິດມືຈັບເມື່ອ gesture ຊ້ອນກັນ | ອົງປະກອບທີ່ມີ `data-zealakit-gesture-handle="<owner>"` ຂຶ້ນກັບ component ຊື່ `<owner>`. ໜຶ່ງ session ລະເລີຍ `pointerdown` ທີ່ `composedPath()` ພົບມືຈັບຂອງ owner ອື່ນ **ກ່ອນ** root ຂອງຕົນເອງ. ຍ້ອນແນວນັ້ນແຖບຫົວຂໍ້ dashboard ຫຼື separator ຂອງ pane ຈຶ່ງຊະນະສ່ວນເນື້ອໃນດ້ານໃນ (ສະຫຼຸບແລ້ວ) |
| E26 | Drag native ຂອງບຣາວເຊີແຊກເຂົ້າ pointer session | ມືຈັບລາກ pointer ຕັ້ງ `draggable="false"` ເທິງຕົວມັນເອງ ແລະ ເທິງຮູບພາບດ້ານໃນ. ໜຶ່ງ `dragstart` native ເກີດຂຶ້ນໃນ session ແລ້ວຍົກເລີກ session ດ້ວຍເຫດຜົນ `"native-drag"` (ສະຫຼຸບແລ້ວ) |
| E27 | ການຍ້າຍໃໝ່ໜຶ່ງຄັ້ງມາຮອດໃນຂະນະທີ່ `ensureRendered` ຂອງຄັ້ງກ່ອນຍັງບໍ່ແລ້ວ | ຄັ້ງໃໝ່ຊະນະ: focus ທີ່ກຳລັງລໍຖ້າຂອງຄັ້ງເກົ່າຖືກຍົກເລີກ, ສະເພາະ index ຫຼ້າສຸດເທົ່ານັ້ນທີ່ຖືກ focus ຫຼັງຈາກ render (ສະຫຼຸບແລ້ວ) |
| E28 | `count` ຂອງຊຸດສະສົມຫຼຸດລົງຕ່ຳກວ່າ index ທີ່ກຳລັງ active | Index active ຖືກໜີບກັບໄປຫາ item ທີ່ເປີດໃຊ້ງານສຸດທ້າຍ; `count === 0` ແລ້ວບໍ່ມີ index active ອີກ (`-1`) (ສະຫຼຸບແລ້ວ) |
| E32 | `waitForExit` ເມື່ອອົງປະກອບບໍ່ມີ animation ໃດໆ | Resolve ທັນທີໃນ task ດຽວກັນ, ບໍ່ລໍຖ້າ timeout (ສະຫຼຸບແລ້ວ) |
| E33 | `waitForExit` ເມື່ອ animation ແລ່ນບໍ່ມີທີ່ສິ້ນສຸດ (`iteration-count: infinite`) | Animation ບໍ່ມີທີ່ສິ້ນສຸດຖືກລະເລີຍ (ບໍ່ມີ `endTime` ທີ່ຈຳກັດ); ສະເພາະ timeout ທີ່ປອດໄພເທົ່ານັ້ນຈຶ່ງ resolve (ສະຫຼຸບແລ້ວ) |
| E34 | `cancel()` ໃນ `createPresence` ເມື່ອ exit ກຳລັງລໍຖ້າ | `onExitComplete` ບໍ່ຖືກເອີ້ນ; ຄັ້ງ `exit()` ຕໍ່ໄປເລີ່ມຕົ້ນໃໝ່ແຕ່ຕົ້ນ (ສະຫຼຸບແລ້ວ) |
| E35 | ອົງປະກອບຖືກເອົາອອກຈາກ DOM ລະຫວ່າງລໍຖ້າ exit | Timeout ທີ່ປອດໄພ resolve; `onExitComplete` ແລ່ນພໍດີໜຶ່ງຄັ້ງ. ບໍ່ອ່ານ layout ຫຼັງຈາກອົງປະກອບຂາດການເຊື່ອມຕໍ່ (ສະຫຼຸບແລ້ວ) |
| E36 | `prefers-reduced-motion: reduce` | Presence ບໍ່ປ່ຽນພຶດຕິກຳຂອງມັນ: ແພັກເກັດຕັດສິນ animation (ປົກກະຕິແມ່ນຕັດອອກ), presence ພຽງແຕ່ລໍຖ້າອັນທີ່ກຳລັງແລ່ນ. ໝົດ animation ທັນທີກໍ resolve ທັນທີ (E32) (ສະຫຼຸບແລ້ວ) |
| E37 | Animation timing types ທີ່ໃຊ້ຮ່ວມກັນໂດຍ components | `/presence` exports `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` ແລະ `ResolvedAnimationTiming` ເປັນ types ເທົ່ານັ້ນ (ບໍ່ມີ runtime code). ແຕ່ລະ component ກຳນົດຄ່າເລີ່ມຕົ້ນຂອງຕົນເອງ ແລະ ຂະຫຍາຍພວກມັນດ້ວຍ fields ຂອງຕົນເອງ |
| E30 | ປຸ່ມມາຮອດທັນທີຫຼັງ `compositionend` (Safari ສົ່ງ `compositionend` ກ່ອນ `keydown` ຂອງ Enter ສະຫຼຸບ) | `justEnded(event)` ສົ່ງຄືນ `true` ສຳລັບສ່ວນທີ່ເຫຼືອຂອງ **task ປັດຈຸບັນ** ແລະ ລຶບຕົນເອງໃນ task ຖັດໄປ. Consumer ລະເລີຍປຸ່ມນັ້ນເມື່ອ `composing` ຫຼື `justEnded` ຖືກຕ້ອງ (ສະຫຼຸບແລ້ວ) |
| E31 | ຫຼາຍບ່ອນຕ້ອງການນິຍາມ "ກຳລັງພິມ IME" | ໜຶ່ງນິຍາມໜຶ່ງດຽວໃນ `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), ໃຊ້ສຳລັບ Escape (E2), typeahead ແລະ `createCompositionGuard`; ບໍ່ມີບ່ອນໃດຂຽນການປຽບທຽບຄືນເອງ (ສະຫຼຸບແລ້ວ) |
| E29 | Typeahead ໃນ index mode | ຊອກຫາຈາກ `activeIndex + 1`, ພັນອ້ອມພໍດີໜຶ່ງຮອບ, ບໍ່ສະແກນເກີນ `count` item ສຳລັບໜຶ່ງປຸ່ມ; `onMatch` ໄດ້ຮັບ `item === null` ເພາະອົງປະກອບອາດຈະຍັງບໍ່ທັນ render. ເມື່ອ item active ຍັງບໍ່ທັນ render, roving ຮັກສາ `tabindex="0"` ເທິງ container ເພື່ອໃຫ້ Tab ກັບຄືນໄດ້ (ສະຫຼຸບແລ້ວ) |
| E38 | Pure drag helpers (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | ເຮັດວຽກໃນ Node/SSR ໂດຍບໍ່ມີ DOM ແລະ ຈັດການພິກັດລົບ ແລະ RTL ຢ່າງແນ່ນອນ |
| E39 | ການແບ່ງສ່ວນ `getDropZone` | ແບ່ງ `"before"` / `"after"` (50/50 ເມື່ອ `inside: false`) ຫຼື `"before"` / `"inside"` / `"after"` (ກາງ `insideRatio`, ຄ່າເລີ່ມຕົ້ນ `0.5`, ເມື່ອ `inside: true`), ປີ້ນ `"before"` / `"after"` ເທິງແກນນອນໃນ RTL |
| E40 | ພຶດຕິກຳ stateless frame ຂອງ `createAutoScroll` | ບໍ່ເຄີຍເລີ່ມ `requestAnimationFrame` loop ຂອງຕົນເອງ (`NP9`); ເລື່ອນບັນພະບຸລຸດທີ່ເລື່ອນໄດ້ທີ່ໃກ້ທີ່ສຸດ ຫຼື container ທີ່ລະບຸຕາມໄລຍະຫ່າງຈາກຂອບ ແລະ ຢຸດເມື່ອ `stop()` |
| E41 | ຄ່າຜິດດ່ຽງການລາກທີ່ແກ້ໄຂ scale ແລະ ການລະງັບຄລິກ | ຫານ pointer deltas ດ້ວຍ CSS transform scale ເທິງ `element` ແລະ ລະງັບ `click` ທີ່ຕາມມາຫຼັງຈາກການລາກສຳເລັດ |
| E42 | ຕົວກະຕຸ້ນການຍົກເລີກການລາກ | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape ເທິງຊັ້ນຊົ່ວຄາວ, native `dragstart` (E26), ຫຼື ການຕັດການເຊື່ອມຕໍ່ຂອງອົງປະກອບຈະຍົກເລີກ session, ປ່ອຍ claim/lock/layer, ແລະ ເອີ້ນ `onCancel(reason)` ໜຶ່ງຄັ້ງ |
| E43 | `createActiveDescendant` ຮັກສາ DOM focus ໄວ້ເທິງ container | ການຍ້າຍ active index ອັບເດດ `container.setAttribute("aria-activedescendant", id)` ແລະ ລຶບມັນອອກເມື່ອລ້າງ (`index === -1`) ໃນຂະນະທີ່ `document.activeElement` ຍັງຄົງຢູ່ເທິງ `container` |
| E44 | `createActiveDescendant` scroll-into-view | ເລື່ອນ `getItemAt(index)` ເຂົ້າສູ່ມຸມມອງດ້ວຍ `block: "nearest"` / `inline: "nearest"` ໂດຍບໍ່ແຍ່ງ DOM focus, ແລະ ເຄົາລົບ `scrollIntoView: false` |
| E45 | `createActiveDescendant` IME composition guard | ປຸ່ມໃນລະຫວ່າງການປະກອບ IME ທີ່ກຳລັງເຮັດວຽກ (`isImeComposing(event)`) ຖືກລະເລີຍໂດຍບໍ່ປ່ຽນ `aria-activedescendant` |
| E46 | `matchShortcut` ຂ້າມ layout | ຈັບຄູ່ຕົວອັກສອນໂດຍບໍ່ແຍກຕົວພິມໃຫຍ່-ນ້ອຍ, fallback ໄປ `event.code` ສຳລັບຕົວເລກ/ເຄື່ອງໝາຍວັກຕອນໃນ layout ທີ່ບໍ່ແມ່ນ Latin, ແມັບ `Mod` ໄປ `metaKey` ໃນ macOS ຫຼື `ctrlKey` ໃນກໍລະນີອື່ນ, ລະເລີຍ `AltGr` ຂອງ Windows/Linux, dead keys, ແລະ `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | ຈັດການ `ArrowUp`/`ArrowDown` (`horizontal`) ຫຼື `ArrowLeft`/`ArrowRight` ພ້ອມການສະຫຼັບ RTL (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, ຕົວເລືອກ `Enter` toggle, ອັບເດດ `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ລະເລີຍ IME, ແລະ prevent default ສະເພາະເມື່ອຈັດການແລ້ວ |
| E48 | `createModalBackground` ref-counted inert manager | ໝາຍ `document.body` siblings ລະດັບເທິງສຸດທີ່ບໍ່ໄດ້ຮັບການຍົກເວັ້ນດ້ວຍ `inert` ແລະ `aria-hidden="true"`, ຍົກເວັ້ນ live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), ແທັກທີ່ບໍ່ສະແດງຜົນ (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`), ແລະ ອົງປະກອບ `exempt` ທາງເລືອກ; nested modals ຊ້ອນຂອບເຂດ ແລະ ຟື້ນຟູ attributes ກ່ອນໜ້າຢ່າງສະອາດ (ການປ່ອຍແບບ idempotent) |
| E49 | ການສະກັດ raw payload ຂອງ `readDataTransfer` | ສົ່ງຄືນ `{ files, text, html, uriList, custom, truncated }` ຈາກ `DataTransfer` (ກຳຈັດການຊ້ຳຊ້ອນຂອງ `files` ທຽບກັບ `items` `getAsFile()`), ຈຳກັດ text/html ທີ່ `maxTextLength` (ຄ່າເລີ່ມຕົ້ນ 10 MB), ແລະ ບໍ່ເຄີຍ parse HTML ໃນ DOM (`NS8`) |
| E50 | ການກວດສອບ URL ຂອງ `isSafeUrlScheme` | ຕັດ ASCII whitespace/control chars, decode HTML entities ແລະ percent-encoding ໜຶ່ງຄັ້ງ, ອະນຸຍາດ `http`/`https`/`mailto`/`tel`/relative/`#hash`, ອະນຸຍາດ `data:image/(png\|jpeg\|gif\|webp)` ສະເພາະເມື່ອ `allowDataImage: true`, ແລະ ປະຕິເສດ `javascript:`/`vbscript:`/`data:text/html` (`NS9`) |

## 9. ການທົດສອບບັງຄັບ

Test ແມ່ນເອກະສານທີ່ມີຊີວິດຂອງສະເປັກນີ້: ແຕ່ລະກົດລະບຽບໃນໝວດ 4, 5, 6 ແລະ ແຕ່ລະແຖວທີ່ສະຫຼຸບແລ້ວໃນໝວດ 8 ມີຢ່າງໜ້ອຍໜຶ່ງ test ທີ່ຖືລະຫັດດຽວກັນ.

| ຊັ້ນ | ເຄື່ອງມື | ຂອບເຂດ |
| --- | --- | --- |
| Unit | `node:test` + happy-dom (ຄື overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state; ບັນດາແຖວ E1–E14 |
| ບຣາວເຊີແທ້ | Playwright: Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), ແຖບເລື່ອນ (E7), iframe (E8) — ສິ່ງທີ່ happy-dom ຈຳລອງບໍ່ຖືກຕ້ອງ |
| ໂປຣໂຕຄໍ | Unit | ສອງສະບັບ engine ທີ່ໂຫຼດແຍກກັນ (ສອງ module instance) ໃຊ້ stack ດຽວກັນ; `v1` ແລະ `v2` ບໍ່ເຫັນກັນ |
| SSR | Node ບໍ່ມີ DOM | Import ທຸກ entry ບໍ່ໂຍນຂໍ້ຜິດພາດ, ບໍ່ຂຽນຫຍັງເຂົ້າ `globalThis` |
| Package | Script CI | `dependencies` ວ່າງເປົ່າ; `exports` ບໍ່ເປີດເຜີຍ `src/internal/` (ສະເພາະ `./internal` → `src/internal-api/` ຕາມ D36); ງົບປະມານຂະໜາດແຕ່ລະ entry; ບໍ່ມີ export ທີ່ບໍ່ມີໃຜໃຊ້ (knip) |
| Tree-shake | Bundle ທົດລອງດ້ວຍ esbuild | Import ພຽງແຕ່ `createId` ແລ້ວ bundle ບໍ່ບັນຈຸ layer ຫຼື focus |

ສະຖານະການລວມ (ແລ່ນຢູ່ repo engine ດ້ວຍ component ຈຳລອງ, ບໍ່ຂຶ້ນກັບແພັກເກັດແທ້):

1. ສາມຊັ້ນຊ້ອນກັນ (editor → ຫ້ອງທີ່ກຳລັງແກ້ໄຂ → dropdown): 3 ຄັ້ງ Esc ປິດຖືກລຳດັບ, focus ກັບຄືນຖືກບ່ອນຫຼັງແຕ່ລະຄັ້ງ.
2. ຄລິກໃສ່ຊັ້ນກາງປິດພຽງແຕ່ຊັ້ນເທິງສຸດ; ຄລິກໃສ່ເຂດວ່າງປິດທັງສາມ.
3. Dialog modal ຊ້ອນ dialog modal: scroll lock ຮັກສາໄວ້ຈົນກວ່າ dialog ນອກສຸດປິດ; Tab ບໍ່ອອກໄປ dialog ນອກເມື່ອ dialog ໃນກຳລັງເປີດ.

## 10. ຄວາມຕ້ອງການຄຸນນະພາບ

ແຕ່ລະຄວາມຕ້ອງການມີວິທີກວດສອບສະເພາະເພື່ອໃຫ້ CI ກີດຂວາງອັດຕະໂນມັດ. ຕົວເລກທີ່ຂຽນ "ສະເໜີ" ຈະຖືກສະຫຼຸບຫຼັງຈາກວັດແທກສະບັບ build ສະອາດທຳອິດ.

### 10.1. Security

| ລະຫັດ | ຄວາມຕ້ອງການ | ວິທີກວດສອບ |
| --- | --- | --- |
| S1 | ບໍ່ໃຊ້ `innerHTML`, `outerHTML`, `insertAdjacentHTML`. Announcer ຂຽນຜ່ານ `textContent` ເທົ່ານັ້ນ (ປ້ອງກັນ XSS ເມື່ອ app ເອົາເນື້ອໃນຜູ້ໃຊ້ໃສ່ໃນການແຈ້ງເຕືອນ) | Lint ຫ້າມບັນດາ API ເຫຼົ່ານີ້ |
| S2 | ບໍ່ `eval`, `new Function`, ບໍ່ແຊກແທັກ `<style>`. Style ຕັ້ງຜ່ານ CSSOM (`el.style.overflow = ...`) ເທົ່ານັ້ນ, ບໍ່ຜ່ານ `setAttribute('style')`. ຍ້ອນແນວນັ້ນ engine ຈຶ່ງແລ່ນໄດ້ກັບ CSP ເຂັ້ມງວດ (ບໍ່ຕ້ອງການ `unsafe-inline`) ແລະ Trusted Types | Test e2e ແລ່ນພາຍໃຕ້ header CSP ເຂັ້ມງວດ |
| S3 | ສະຖານະເທິງ `globalThis` ໃຊ້ `Map` ຫຼື `Object.create(null)`. ອ່ານສະຖານະທີ່ສະບັບ engine ອື່ນຂຽນຕ້ອງກວດສອບໂຄງສ້າງກ່ອນໃຊ້. ບໍ່ເກັບຂໍ້ມູນລະອຽດອ່ອນຢູ່ບ່ອນນັ້ນ, ເພາະທຸກ script ເທິງໜ້າລ້ວນແຕ່ອ່ານ `Symbol.for` ໄດ້ | Unit test ກັບສະຖານະທີ່ຖືກຂຽນຜິດໂຄງສ້າງ |
| S4 | ຕ່ອງໂສ້ການສະໜອງ: zero dependency, ບໍ່ມີ script `postinstall`, publish ຈາກ GitHub Actions ພ້ອມ `--provenance`, ເປີດ 2FA ສຳລັບ org npm | CI ກວດສອບ `package.json`; ການຕັ້ງຄ່າ org |

### 10.2. Performance

| ລະຫັດ | ຄວາມຕ້ອງການ | ວິທີກວດສອບ |
| --- | --- | --- |
| P1 | ບໍ່ມີຊັ້ນໃດລົງທະບຽນແລ້ວ engine ບໍ່ແລ່ນຫຍັງ: ບໍ່ມີ listener, ບໍ່ມີ timer | Test ນັບ listener ກັບສູ່ 0 ຫຼັງຈາກ `release` ໝົດ |
| P2 | ແຕ່ລະປະເພດເຫດການມີພຽງໜຶ່ງ listener ສຳລັບທັງໜ້າ. Listener ທີ່ບໍ່ຕ້ອງການ `preventDefault` ໃຫ້ຕັ້ງ `passive` | Unit test listener hub |
| P3 | ເສັ້ນທາງຮ້ອນ (`keydown`, `pointerdown`) ບໍ່ອ່ານ layout ໃນວົງຮອບ. ສູງສຸດໜຶ່ງຄັ້ງການອ່ານ (ກວດສອບແຖບເລື່ອນ, E7), ແລະ ອ່ານໃຫ້ໝົດກ່ອນຂຽນ | Review code; Performance panel ເທິງ datagrid ໃຫຍ່ |
| P4 | ບໍ່ຮົ່ວໄຫຼໜ່ວຍຄວາມຈຳ: ລົງທະບຽນແລ້ວເອົາອອກ 10.000 ຊັ້ນແລ້ວ stack ວ່າງເປົ່າ, ບໍ່ຍັງເຫຼືອການອ້າງອີງເຖິງ element | Unit test ແລະ heap snapshot ໃນ e2e |
| P5 | Import ບໍ່ມີ side effect; tree-shake ໄດ້ຕາມແຕ່ລະ subpath | Bundle ທົດລອງດ້ວຍ esbuild (ໝວດ 9) |
| P6 | ວັດແທກ ແລະ ຕິດຕາມຂະໜາດແຕ່ລະ entry ເພື່ອກວດພົບການເພີ່ມຂຶ້ນຜິດປົກກະຕິ. ບໍ່ກີດຂວາງ release ຍ້ອນຂະໜາດ; ໃຫ້ບູລິມະສິດບັກໜ້ອຍກວ່າຂະໜາດ | `size-limit` ຫຼື `size-budgets.json` ໃນ CI |
| P7 | Benchmark ຂອງ datagrid ບໍ່ຊ້າລົງຫຼັງຈາກປ່ຽນມາໃຊ້ engine | Benchmark ທີ່ມີຢູ່ໃນ repo datagrid |

### 10.3. Quality

| ລະຫັດ | ຄວາມຕ້ອງການ | ວິທີກວດສອບ |
| --- | --- | --- |
| Q1 | TypeScript `strict` ບວກກັບ `exactOptionalPropertyTypes`. ບໍ່ມີ `any` ໃນ API ສາທາລະນະ. ເປັນເອກະພາບໃຊ້ `type`, ບໍ່ໃຊ້ `interface` | `tsc`, lint |
| Q2 | API ສາທາລະນະຖືກລັອກ: ທຸກການປ່ຽນແປງລາຍເຊັນລ້ວນແຕ່ປາກົດໃນ PR | API Extractor ສ້າງໄຟລ໌ລາຍງານ API; CI fail ເມື່ອໄຟລ໌ປ່ຽນແຕ່ບໍ່ມີ changeset |
| Q3 | `exports` ແລະ `.d.ts` ຖືກຕ້ອງສຳລັບ ESM, TypeScript ແລະ bundler | `publint` ແລະ `@arethetypeswrong/cli` ໃນ CI |
| Q4 | ແຕ່ລະກົດລະບຽບໃນສະເປັກມີ test ທີ່ຖືລະຫັດດຽວກັນ. ຄວາມຄອບຄຸມ kernel ≥ 90% ແຖວ (ສະເໜີ) | `node --test --experimental-test-coverage` |
| Q5 | ແລ່ນຖືກຕ້ອງເທິງ Chromium, Firefox, WebKit. ຂອບເຂດການຮອງຮັບບຣາວເຊີຂຽນໄວ້ຊັດເຈນ (ຕົວຢ່າງ Baseline "widely available") | Playwright matrix |
| Q6 | ຄຳເຕືອນ dev ຖືກຕັດອອກຢ່າງສົມບູນຈາກສະບັບ production | Bundle ທົດລອງໃນໂໝດ production, ກວດສອບບໍ່ຍັງເຫຼືອຂໍ້ຄວາມຄຳເຕືອນ |
| Q7 | ບໍ່ມີ export ເກີນ | knip ໃນ CI |
| Q8 | ທຸກ export ມີ TSDoc; API reference ສ້າງອັດຕະໂນມັດ | Lint TSDoc |
| Q9 | ແຕ່ລະ release ມີ changeset, ຕາມ semver | changesets |

## 11. ມາດຖານ release

**1.0.0-beta.1: kernel ທົດລອງໃຊ້.** API ຍັງອະນຸຍາດໃຫ້ປ່ຽນໄດ້.

- [ ] ໂຄດ kernel ກົງກັບໝວດ 3–6 (ໂຄດ copy ຈາກ overlay-core ໄດ້ຖືກກວດກາ ແລະ ແກ້ໄຂຕາມສະເປັກແລ້ວ).
- [ ] Build ສະອາດ, typecheck ສະອາດ, ບໍ່ຍັງເຫຼືອໄຟລ໌ເກີນ (type positioning, animation).
- [ ] Unit test ສຳລັບ layer stack, focus scope, scroll lock, id, global-state pass.
- [ ] `package.json` ເອົາ `private` ອອກ, ມີ README ສັ້ນ ແລະ LICENSE.
- [ ] Publish ຂຶ້ນ npm ພາຍໃຕ້ tag `next`.

**1.0.0: ລັອກໂປຣໂຕຄໍ.** ຫຼັງຈາກຈຸດໝາຍນີ້ທຸກການປ່ຽນແປງ API kernel ແມ່ນ breaking.

- [ ] ທຸກແຖວໃນໝວດ 8 ໄດ້ສະຫຼຸບ ແລະ ມີ test ແລ້ວ.
- [ ] ມີ announcer, `/pointer`, `/keyboard`, /position; overlay ໄດ້ເອົາ @floating-ui/dom ອອກແລ້ວ.
- [ ] Test ບຣາວເຊີແທ້ pass ເທິງ Chromium, Firefox, WebKit.
- [ ] ສາມສະຖານະການລວມໃນໝວດ 9 pass.
- [ ] ຢ່າງໜ້ອຍໜຶ່ງແພັກເກັດແທ້ (overlay) ໄດ້ປ່ຽນມາໃຊ້ engine ສະບັບ `next` ໂດຍບໍ່ຕ້ອງປ່ຽນ API kernel.
- [ ] ຂະໜາດແຕ່ລະ entry ໄດ້ຖືກວັດແທກ ແລະ ບັນທຶກໃນ README.
- [ ] API reference ສ້າງຈາກ TSDoc.

## 12. ການຕັດສິນໃຈອອກແບບ

| ຫົວຂໍ້ | ການຕັດສິນໃຈ | ສະຖານະ |
| --- | --- | --- |
| `/position` ແລະ zero-dependency | ຮັບປະກັນ zero-dependency ທັງລະບົບ. `/position` ຢູ່ໃນ 1.0; overlay ຕ້ອງເອົາ `@floating-ui/dom` ອອກກ່ອນ engine ຂຶ້ນ 1.0 | ສະຫຼຸບແລ້ວ |
| ຄຳນຳໜ້າ id | `zealakit-` (ຂຽນຊື່ຊັດເຈນເພື່ອບໍ່ຄ່ອຍຊ້ຳກັບໄລບຣາຣີອື່ນ) | ສະຫຼຸບແລ້ວ |
| E1: ຊັ້ນເທິງສຸດປິດ Esc | ກືນກິນເຫດການ, ບໍ່ສົ່ງຕໍ່ລົງຊັ້ນລຸ່ມ. ເຫດຜົນ: ຊັ້ນລູກປິດ Esc ປົກກະຕິຍ້ອນມີວຽກກຳລັງຄ້າງ (form ຍັງບໍ່ບັນທຶກ, ການລາກວາງ); ຖ້າ Esc ຕົກລົງໄປປິດຊັ້ນແມ່ແລ້ວຊັ້ນລູກກໍເສຍໄປນຳ, ກົງກັບສິ່ງທີ່ມັນຢາກກີດຂວາງ | ສະຫຼຸບແລ້ວ |
| ຂະໜາດ | ຍິ່ງນ້ອຍຍິ່ງດີ, ແຕ່ໃຫ້ບູລິມະສິດຄຸນນະພາບ ແລະ ບັກໜ້ອຍ. ວັດແທກ ແລະ ຕິດຕາມ, ບໍ່ກີດຂວາງ release ຍ້ອນຂະໜາດ | ສະຫຼຸບແລ້ວ |
| ຊື່ຟັງຊັນ | ເປັນເອກະພາບຄຳນຳໜ້າ `create*` ສຳລັບຟັງຊັນສ້າງຊັບພະຍາກອນທີ່ຕ້ອງປ່ອຍ: `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. ຟັງຊັນການກະທຳ ຫຼື ຄົ້ນຫາຮັກສາຄຳກິລິຍາ: `announce`, `getTopLayer`, `subscribeLayers` | ສະຫຼຸບແລ້ວ |
| Background inert ສຳລັບ modal | ໄວ້ໃນ overlay, ມີການນັບອ້າງອີງພາຍໃນ, ເພາະປັດຈຸບັນມີພຽງ overlay ສ້າງ modal (ກົດລະບຽບ 2 ແພັກເກັດຂຶ້ນໄປ). ຍ້າຍເຂົ້າ engine ເມື່ອແພັກເກັດທີສອງຕ້ອງການ modal; ນັ້ນແມ່ນການປ່ຽນແປງເພີ່ມເຕີມໃນ minor, ບໍ່ທຳລາຍ API. Inert ນຳໃຊ້ສະເພາະສຳລັບຊັ້ນ modal | ສະຫຼຸບແລ້ວ |

## 13. ຕົວປະສານງານພາຍໃນ: gesture (D26, D36)

`@zealakit/ui-engine/internal` ຮັກສາສະຖານະ `gestures` ເພື່ອໃຫ້ທັງໜ້າມີພຽງໜຶ່ງ gesture ທີ່ກຳລັງເຮັດ ວຽກ (ລາກວາງ, resize ຖັນ, ລາກ block). ແພັກເກັດໃຊ້ມັນຜ່ານ subpath ພາຍໃນ, ບໍ່ອ່ານ `globalThis`.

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

ກົດລະບຽບ:

1. **`§13.1` ໜຶ່ງເຈົ້າຂອງຕໍ່ໜ້າ.** ສະຖານະຢູ່ເທິງ `globalThis` ພາຍໃຕ້ key protocol `v1`, ດັ່ງນັ້ນທຸກ
   ສະບັບ engine ເທິງໜ້າຈຶ່ງໃຊ້ໜຶ່ງເຈົ້າຂອງຮ່ວມກັນ.
2. **`§13.2` `claimGesture(options)` ສົ່ງຄືນ claim ເມື່ອຍັງບໍ່ມີເຈົ້າຂອງ, ກົງກັນຂ້າມ `null`.** ໃຜ claim
   ກ່ອນຊະນະ; ບໍ່ມີ preemption.
3. **`§13.3` Claim ຢູ່ເຫດການທີ່ຂ້າມເກນການເຄື່ອນໄຫວແລ້ວ, ຈາກ listener bubble.** ຍ້ອນແນວນັ້ນອົງປະກອບ
   ໂຕ້ຕອບດ້ານໃນສຸດ (ມືຈັບ resize ໃນໜຶ່ງ block ຂອງ editor) claim ກ່ອນ, gesture ນອກ
   ໄດ້ຮັບ `null`.
4. **`§13.4` `claim.release()` idempotent.** Release ໜຶ່ງ claim ເກົ່າ (ເຈົ້າຂອງປ່ຽນແລ້ວ) ບໍ່ເຮັດຫຍັງ.
5. **`§13.5` `cancelActiveGesture(reason)` ເອີ້ນ `cancel` ຂອງເຈົ້າຂອງພໍດີໜຶ່ງຄັ້ງແລ້ວລຶບເຈົ້າຂອງ.** ຖ້າ
   `cancel` ໂຍນຂໍ້ຜິດພາດໃຫ້ລາຍງານຜ່ານ `reportLayerError` ແລະ ເຈົ້າຂອງຍັງຖືກລຶບ.
6. **`§13.6` Claim ທີ່ມີ `element` ເຊິ່ງເຄີຍເຊື່ອມຕໍ່ແລ້ວຂາດການເຊື່ອມຕໍ່ຈຶ່ງຖືກອະນາໄມໃນຄັ້ງ
   `claimGesture`, `getActiveGesture` ຫຼື `cancelActiveGesture` ຖັດໄປ** (ແບບ E10, dev ເຕືອນ
   ໜຶ່ງຄັ້ງ). Claim ທີ່ຍັງບໍ່ເຄີຍ mount ຍັງຄົງເປັນເຈົ້າຂອງ: ມັນສິ້ນສຸດດ້ວຍ `release()` ຫຼື
   `cancelActiveGesture` ເທົ່ານັ້ນ, ເພາະອົງປະກອບສາມາດ mount ຕາມຫຼັງ (portal, render ແບບຊ້າ).

ຕົວປະສານງານ **ບໍ່ເພີ່ມ listener ແລະ ບໍ່ເພີ່ມ timer** (P1). Pointer event, Escape (ຜ່ານໜຶ່ງຊັ້ນ ຊົ່ວຄາວ) ແລະ `pointercancel` ຂຶ້ນກັບ drag session ໃນແພັກເກັດ.

### `§13.7` ການລັອກການໂຕ້ຕອບທົ່ວໜ້າ (interaction lock)

ເມື່ອໜຶ່ງ gesture ແລ່ນ, ຕົວຊີ້ ແລະ ການທາສີເລືອກຂໍ້ຄວາມແມ່ນຜົນກະທົບ **ທົ່ວໜ້າ**. ຖ້າແຕ່ລະແພັກເກັດ ບັນທຶກ ແລະ ຟື້ນຟູ `body.style` ເອງ, ສອງ gesture ຊ້ອນກັນ (ຫຼື ສອງສະບັບ engine) ຈະຂຽນທັບຄ່າຂອງ ກັນແລະກັນ ແລະ ປະໃຫ້ໜ້າຖືກລັອກ. ດັ່ງນັ້ນມັນຈຶ່ງເປັນສະຖານະພາຍໃນຂອງ engine, ນັບອ້າງອີງຄື scroll lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // ຕົວຢ່າງ "grabbing", "col-resize"
  userSelect?: string | null;  // ຄ່າເລີ່ມຕົ້ນ "none"
  gestureId?: string | null;   // claim ທີ່ lock ນີ້ຂຶ້ນກັບ
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

ກົດລະບຽບ:

1. `acquireInteractionLock` ຄັ້ງທຳອິດບັນທຶກຄ່າທີ່ມີຢູ່ຂອງ `document.documentElement` (cursor) ແລະ
   `body` (`user-select`, `-webkit-user-select`); ຄັ້ງຕໍ່ໄປພຽງແຕ່ເພີ່ມຕົວນັບ. ແຕ່ລະ lock ຮັກສາຄຳຮ້ອງຂໍ
   ຂອງຕົນໃນ `owners`; ຄັ້ງ `update`/`acquire` ທີຫຼັງຊະນະເມື່ອຂຽນ style.
2. Style ອະນຸຍາດໃຫ້ຂຽນດ້ວຍ CSSOM `style.setProperty(name, value, "important")` ເທົ່ານັ້ນ. ບໍ່
   `setAttribute("style")`, ບໍ່ `cssText` (S2).
3. `release()` ຄັ້ງສຸດທ້າຍຟື້ນຟູ **ຢ່າງແນ່ນອນ** ຄ່າທີ່ໄດ້ບັນທຶກໄວ້, ລວມທັງຄ່າວ່າງ ແລະ ລະດັບບູລິມະສິດ
   ເບື້ອງຕົ້ນ. `release()` idempotent; ເອີ້ນເກີນບໍ່ເຮັດໃຫ້ຕົວນັບຕິດລົບ.
4. Lock ສາມາດປະກາດ `gestureId`. ເມື່ອ `cancelActiveGesture` ແລ່ນ, ຫຼື §13.6 ອະນາໄມ owner, ບັນດາ lock ຂອງ
   gesture ນັ້ນຖືກປ່ອຍຕາມ.
5. ບໍ່ມີ listener, ບໍ່ມີ timer (P1). SSR: ບໍ່ແຕະຕ້ອງ `document` ເມື່ອຍັງບໍ່ມີ.
6. Validator (S3) ສຳລັບ state ທີ່ອ່ານຈາກ `globalThis`; state ຜິດໂຄງສ້າງຖືກປ່ຽນແທນພ້ອມຄຳເຕືອນ dev.

## 14. ຕົວປະສານງານພາຍໃນ: ເຂດ focus F6 (D26, D36)

ສະຖານະ `regions` ຮັກສາຕົ້ນໄມ້ເຂດ focus ແລະ ເຂດໃດກຳລັງເປັນເຈົ້າຂອງແປ້ນພິມ. ແພັກເກັດໃຊ້ມັນຜ່ານ `@zealakit/ui-engine/internal`.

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

ກົດລະບຽບ:

1. **`§14.1` `createRegion({ element, parent?, label? })` ລົງທະບຽນໜຶ່ງເຂດ ແລະ ສົ່ງຄືນ
   `{ id, update(), release() }`.** `release()` idempotent ແລະ ຍ້າຍການເຊື່ອມໂຍງ `parent` ຂອງບັນດາ
   ເຂດລູກຂຶ້ນໄປເຂດແມ່ຂອງເຂດທີ່ຖືກເອົາອອກ (ຄວາມໝາຍດຽວກັນ D4). `update()` ແກ້ໄຂ `element` ຄືນໃໝ່ (ເອີ້ນ getter
   ໜຶ່ງຄັ້ງ): ຖ້າເຂດເຄີຍເຊື່ອມຕໍ່ແລ້ວແຕ່ອົງປະກອບຕອນນີ້ເສຍໄປ ເຂດຈະຖືກເອົາອອກພ້ອມຄຳເຕືອນ dev ໜຶ່ງຄັ້ງ
   (E21); ເຂດທີ່ຍັງບໍ່ເຄີຍ mount ຖືກຮັກສາໄວ້; `update()` ແມ່ນ no-op ຫຼັງ `release()` ແລະ ຫຼັງຈາກເຂດຖືກ
   ເອົາອອກແລ້ວ.
2. **`§14.2` `getOwningRegion(target)` ສົ່ງຄືນເຂດທີ່ລົງທະບຽນດ້ານໃນສຸດທີ່ອົງປະກອບຂອງມັນ
   ບັນຈຸ `target`.** ເຂດລູກທີ່ຖືກ portal ຍັງຄົງຖືກຊອກພົບຍ້ອນອົງປະກອບຂອງມັນເອງ, ດັ່ງນັ້ນ `parent`
   ຈຶ່ງບໍ່ມີສ່ວນຮ່ວມໃນການກຳນົດເຈົ້າຂອງ. `null` ເມື່ອບໍ່ມີ.
3. **`§14.3` F6 ຍ້າຍ focus ໄປເຂດຖັດໄປ, Shift+F6 ໄປເຂດກ່ອນໜ້າ, ຕາມລຳດັບເອກະສານຂອງ
   ອົງປະກອບເຂດ** (ຕາມພື້ນທີ່, ຕ່າງຈາກລຳດັບຊັ້ນ E11), ມີ wrap. ເຂດຊ້ອນກັນຢູ່ໃນ
   ວົງຮອບຮາບພຽງດຽວກັນ. ຂໍ້ຍົກເວັ້ນ: ເຂດທີ່ປະກາດ `parent` (ເມື່ອເຂດແມ່ໄດ້ລົງທະບຽນ ແລະ document ດຽວກັນ)
   ຖືກຢ້ຽມຢາມທັນທີຫຼັງເຂດແມ່, ຕາມລຳດັບເອກະສານລະຫວ່າງບັນດາເຂດລູກຂອງແມ່ດຽວກັນນັ້ນ, ແທນທີ່ຈະ
   ຕາມຕຳແໜ່ງເອກະສານຂອງຕົນເອງ; ຍ້ອນແນວນັ້ນເຂດທີ່ຖືກ portal ອອກໄປ `body` ຍັງຄົງຢູ່ຂ້າງເຂດທີ່ໄດ້ເປີດ
   ມັນ. ເມື່ອເຂດແມ່ຖືກ `release()`, ການເຊື່ອມໂຍງ `parent` ຂອງເຂດລູກຍ້າຍຂຶ້ນ (§14.1), ແລະ ຖ້າບໍ່ມີ
   ແມ່ອີກເຂດລູກຈະກັບຄືນຕາມລຳດັບເອກະສານ.
4. **`§14.4` ເປົ້າໝາຍ focus ໃນໜຶ່ງເຂດແມ່ນອົງປະກອບທີ່ຖືກ focus ຫຼ້າສຸດຖ້າຍັງ focusable, ຖ້າບໍ່
   ແມ່ນອົງປະກອບ tabbable ທຳອິດ, ຖ້າບໍ່ແມ່ນອົງປະກອບເຂດເອງ** (ຕ້ອງການ `tabindex="-1"`).
5. **`§14.5` ເມື່ອມີຊັ້ນ modal ກຳລັງເປີດ, F6 ວົນຮອບສະເພາະໃນບັນດາເຂດທີ່ຢູ່ໃນອົງປະກອບຂອງ modal ເທິງ
   ສຸດ.**
6. **`§14.6` F6 ຖືກລະເລີຍເມື່ອ `defaultPrevented`, ເມື່ອກຳລັງພິມ IME (`isImeComposing`), ແລະ ເມື່ອຍັງ
   ບໍ່ມີເຂດໃດ.** ເມື່ອຖືກປະມວນຜົນ, ມັນເອີ້ນ `preventDefault` (ເພື່ອບໍ່ໃຫ້ບຣາວເຊີຍ້າຍ focus ໄປຫາ
   UI ຂອງມັນ). ນີ້ແມ່ນບ່ອນດຽວທີ່ engine prevent default, ບັນທຶກຂ້າງ D2.
7. **`§14.7` ຕົວປະສານງານໃຊ້ hub ທີ່ມີຢູ່ແລ້ວ: ໜຶ່ງ subscription `keydown` ແລະ ໜຶ່ງ `focusin` (ສຳລັບ
   `lastFocused`), ຕິດຕັ້ງຈາກເຂດທຳອິດ ແລະ ຖອດອອກຢູ່ເຂດສຸດທ້າຍ** (P1, P2). ບໍ່ປ່ຽນ protocol ຂອງ
   `listeners`.
8. **`§14.8` ເຂດຢູ່ໃນບັນດາ document ຕ່າງກັນ (iframe) ເປັນອິດສະຫຼະ: ແຕ່ລະ `Document` ມີວົງຮອບສະເພາະ.**
   Hub ຟັງສະເພາະເທິງ document ບ່ອນທີ່ສະບັບ engine ກຳລັງແລ່ນ, ດັ່ງນັ້ນ iframe ວົນຮອບເຂດຂອງມັນເອງຜ່ານສະບັບ engine
   ໃນ iframe ແລະ ໜ້າແມ່ບໍ່ເຄີຍເຫັນປຸ່ມນັ້ນ (ກົງກັບ E20). ເຂດທີ່ມີອົງປະກອບຂຶ້ນກັບ document
   ອື່ນຖືກລະເລີຍເມື່ອວົນຮອບ.

## 15. `/floating`: ແຜງທີ່ຍຶດຕິດກັບອົງປະກອບ (00-E3, FQ1–FQ7)

Public subpath `@zealakit/ui-engine/floating`. `createFloating` ວາງແຜງໄວ້ຂ້າງ anchor, ຍ້າຍມັນໄປຫາ portal target ໃນຂະນະທີ່ເປີດ, dismiss ມັນຜ່ານໜຶ່ງຊັ້ນ non-modal, ແລະ ປິດມັນ ຫຼັງຈາກ exit animation ຂອງມັນ. ການຈັດຕັ້ງປະຕິບັດຂອງມັນຢູ່ໃນ `src/internal/` ແລະ `src/floating/` (subpath ນີ້ import ສະເພາະໄຟລ໌ຂອງຕົນເອງ, `types/` ແລະ `internal/`).

| ລະຫັດ | ກົດລະບຽບ |
| --- | --- |
| F1 | ບໍ່ມີຫຍັງຟັງໃນຂະນະທີ່ປິດ. `destroy()` ບໍ່ປະໃຫ້ມີ listener, layer ຫຼື observer ໃດໆ |
| F2 | `open()` ຍ້າຍແຜງໄປຫາ portal target (`"auto"`: ຊັ້ນ modal ທີ່ເປີດຢູ່ດ້ານໃນສຸດທີ່ບັນຈຸ anchor, ຖ້າບໍ່ແມ່ນ `document.body`; `null`: ຢູ່ກັບບ່ອນ; element: ຕາມທີ່ໃຫ້ມາ), ເລີ່ມ `autoUpdate` ແລະ ສ້າງໜຶ່ງຊັ້ນ non-modal. ການເອີ້ນ `open()` ຊ້ຳບໍ່ເຮັດຫຍັງ |
| F3 | Escape ປິດສະເພາະແຜງນີ້, ລາຍງານ `escape-key`. `escapeKey: "ignore"` ປ່ອຍໃຫ້ Escape ຜ່ານໄປຫາຊັ້ນທາງລຸ່ມ |
| F4 | outside press ປິດແຜງນີ້ດ້ວຍ `outside-press`. ການກົດພາຍໃນ anchor, ແຜງ ຫຼື `inside` ບໍ່ປິດ |
| F5 | `close()` ລໍຖ້າ exit animation, ຈາກນັ້ນຍ້າຍແຜງກັບຄືນສູ່ບ່ອນເດີມຂອງມັນ. ມັນ resolve ຫຼັງຈາກການຟື້ນຟູ. ການເອີ້ນ `close()` ຄັ້ງທີສອງໃນຂະນະທີ່ກຳລັງປິດຈະສົ່ງຄືນ pending exit ດຽວກັນ, ລວມທັງເມື່ອຖືກເອີ້ນຈາກພາຍໃນ `onOpenChange(false)`; ການລໍຖ້າ animation ເລີ່ມຕົ້ນຫຼັງຈາກ callback ນັ້ນສົ່ງຄືນ |
| F6 | `open()` ໃນລະຫວ່າງ exit ຈະຍົກເລີກການຟື້ນຟູທີ່ລໍຖ້າ; ແຜງຍັງຄົງຢູ່ໃນ portal |
| F7 | `parent` ເຊື່ອມໂຍງ child floating panel ກັບ parent `FloatingHandle` ຫຼື `LayerHandle`. ການປິດ ຫຼື ການປ່ອຍ parent ຈະປິດ children ທີ່ເປີດຢູ່ດ້ວຍ `"parent-dismissed"`, ແລະ ການກົດພາຍໃນ child ນັບເປັນພາຍໃນ parent (E12) |
| F8 | `restoreFocus` ສົ່ງ focus ຄືນຫຼັງຈາກປິດດ້ວຍ Escape ຫຼື outside press, ຫຼື ເມື່ອ focus ຢູ່ພາຍໃນແຜງ |
| F9 | `destroy()` ໃນຂະນະທີ່ເປີດຈະປ່ອຍທຸກຢ່າງ, ຟື້ນຟູແຜງ ແລະ ບໍ່ເອີ້ນ `onOpenChange` |
| F10 | `onOpenChange` ຖືກເອີ້ນໜຶ່ງຄັ້ງຕໍ່ການປ່ຽນແປງສະຖານະເປີດ; ແຜງທີ່ປິດແລ້ວລາຍງານເຫດຜົນຂອງມັນໜຶ່ງຄັ້ງ |
| F11 | `resolvePortalTarget(anchor)` ສົ່ງຄືນ target ທີ່ `"auto"` ໃຊ້: ເນື້ອໃນຂອງຊັ້ນ modal ທີ່ເປີດຢູ່ດ້ານໃນສຸດທີ່ບັນຈຸ anchor, ຖ້າບໍ່ແມ່ນ `document.body`; `null` ເມື່ອບໍ່ມີ document. framework render ເຂົ້າໄປໃນມັນ ແລະ ສົ່ງຜ່ານ `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` ລະບຸ `body`, `td`, `th` ຫຼື `table` ທີ່ເປັນ static, ເຊິ່ງບໍ່ບັນຈຸ absolute child. ສິ່ງເຫຼົ່ານີ້ຖືກຂ້າມ; document element ທີ່ບໍ່ໄດ້ກຳນົດຕຳແໜ່ງ ແທນ initial containing block (viewport rect ບວກ page scroll). page scroll ບໍ່ເຄີຍຖືກ ບວກເພີ່ມເທິງ body ຫຼື html rect, ເຊິ່ງລວມມັນຢູ່ແລ້ວ.
