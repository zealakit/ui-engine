# @zealakit/ui-engine — 技术规范

Nov 23, 2026 · @nqhed

## 1. 概述

`@zealakit/ui-engine` 是 Zealakit headless 生态的第 0 层：每页唯一的运行时，为所有包协调浮动层、焦点与无障碍播报。本文档为**目标设计**，而非对现有代码的描述。从 `overlay-core` 复制的代码尚未经过验证；在实现时，必须修改代码以符合本规范，而非相反。

设计原则：

1. **小巧且稳定的内核。** 内核是各包之间的协议。内核的每一个导出都是一项长期承诺。
2. **仅当 2 个及以上包共享相同语义时才抽离。** 不为“凑齐一套”而添加工具。不包含 lodash 风格的通用函数。
3. **零依赖、框架无关、SSR 安全。** 无 `dependencies`；不导入 React/Vue/Svelte；导入时不触碰 `window`/`document`。
4. **对消费方包无感知。** 引擎不导入任何 `@zealakit/*` 包，也没有“popover”、“select”、“grid”等概念。
5. **按页面单例。** 同一页面上的多个引擎副本、多种框架仍共享同一份状态（第 3 节）。

1.0 范围：

| 组件 | 层级 | 包含在 1.0.0-beta.1 | 包含在 1.0.0 |
| --- | --- | --- | --- |
| 全页状态协议 | 内核 | 是 | 是 |
| Layer stack & dismissal | 内核 | 是 | 是 |
| Focus scope | 内核 | 是 | 是 |
| Scroll lock | 内核 | 是 | 是 |
| Id | 内核 | 是 | 是 |
| Announcer | 内核 | 否 | 是 |
| `/pointer`, `/keyboard`, `/position` | 工具 | 否 | 是 |
| `/presence`, `/store` | 工具 | 否 | 1.0 之后，按需 |

## 2. 仓库与包结构

`zealakit` 是 GitHub 和 npm 上的 org。每个包都是 org 下的独立仓库；`ui-engine` 也是独立仓库。不使用 monorepo。

### 2.1. org 中的仓库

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

各包仓库不包含 `ui-engine` 的代码。它们像使用其他任何库一样从 npm 获取 `ui-engine`。

### 2.2. 在何处声明 ui-engine

| 位置 | 声明在 | 原因 |
| --- | --- | --- |
| 使用引擎的包仓库（overlay、omniselect...） | `devDependencies` | 用于在仓库内构建和测试 |
| 包仓库，同一个包 | `peerDependencies`（`^1`） | 告知用户应用需要引擎，但不会自行额外安装一份副本 |
| 用户的应用 | `dependencies` | 为整个应用安装恰好一份引擎；所有 Zealakit 包共享这一份 |

不使用引擎的包无需任何声明。任何包都不得将引擎放入 `dependencies`，或将引擎打包进自己的 `dist`。

**使用 `/internal` 时的 peer 范围（D36，X23）：** 仅使用公开入口的包声明 peer 为 `^1.0.0-beta.1`。导入 `@zealakit/ui-engine/internal` 的包声明 peer 为 `~<minor>`——在 beta 阶段为**精确的** `1.0.0-beta.1`——因为 `/internal` 仅允许在 minor 版本中变更，绝不在 patch 版本中变更。借此防止应用擅自拉取一个更改了已发布包底层协调器的 minor 引擎版本。

`@zealakit/overlay-react` 的 `package.json` 示例：

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

用户应用：

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

当同时开发引擎和某个包时，包仓库可通过 `pnpm link` 临时指向本地引擎，并在发布前必须恢复为 npm 上的版本。

### 2.3. ui-engine 仓库结构

```
ui-engine/
├── src/
│   ├── index.ts         # 根入口：内核（layer、focus、scroll-lock、id、announcer）
│   ├── internal/        # global-state、listener hub — 不公开导出
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # 共享类型：Cleanup、DismissReason、...
│   ├── pointer/         # 子路径 @zealakit/ui-engine/pointer
│   ├── keyboard/        # 子路径 @zealakit/ui-engine/keyboard
│   └── position/        # 子路径 @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

引擎的 `package.json`：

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

规则：

- 引擎没有 `dependencies`。如果该字段非空，CI 失败。
- 只有位于 `exports` 中的内容才是公共 API。禁止类似 `@zealakit/ui-engine/dist/layer/manager.js` 的深层导入。
- `internal/` 永不出现在 `exports` 中。唯一例外（D36）：子路径 `./internal` 指向精简目录 `src/internal-api/`，仅按白名单导出全页协调器（拖拽、F6 焦点区域），标记 `@internal`，不包含在根桶文件和公开文档中，无 SemVer 承诺。`src/internal/` 目录本身永不导出。
- 各子路径之间互不导入，除了 `types/` 和 `internal/`。

## 3. 全页状态协议

所有共享状态均保存在 `globalThis` 上带版本的 `Symbol.for` 键下。因此，两份引擎副本（重复安装，或打包在两个微前端中）仍能共享同一个 layer stack。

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

规则：

1. **封闭的名称列表。** `StateName` 是固定联合类型。minor 版本允许新增名称；修改或删除名称必须递增 `PROTOCOL`。
2. **状态结构是协议的一部分。** 同属 `v1` 的旧版和新版引擎会互相读取对方的状态。仅允许**添加**可选字段；不得修改类型、修改语义或删除字段。
3. **递增 `PROTOCOL` 必须伴随引擎主版本。** 此时 `v1` 与 `v2` 并存且互不可见。发布说明必须明确指出这一点。
4. **延迟创建且 SSR 安全。** 状态仅在首次使用时创建。在服务端，每个请求不得将 DOM 状态写入 `globalThis`（layer、focus 仅在存在 `document` 时创建）。
5. **监听器中心。** 内核在 `document` 上为整页挂载恰好一个 `keydown` 和一个 `pointerdown`（捕获阶段）监听器，保存在 `listeners` 中。当不再有任何已注册的层时移除监听器。
6. **重复版本检测。** `layers` 状态记录创建它的引擎版本。在开发模式下，若检测到两个不同版本同时使用，则打印一次警告。

## 4. 内核：Layer stack & dismissal

页面上的所有浮动层（popover、menu、dialog、grid 单元格编辑器、编辑器工具栏）都注册到**同一个**栈中。仅由该栈决定哪个层接收 Esc 或外部点击；组件不自行监听这些事件。

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // 属于该层的区域
  parent?: LayerHandle | null;       // 逻辑父层（当层被 portal 到父层 DOM 外部时使用）
  inside?: ElementSource[];          // 视作“内部”的其他区域，例如触发按钮
  modal?: boolean;                   // 默认 false；true = 阻止外部点击穿透到下层（背景 inert 由 overlay 负责）
  dismiss?: {
    escapeKey?: boolean | "ignore";             // 默认 true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // 默认 true
    focusOutside?: boolean;          // 默认 false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = 最底层
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // 在层关闭或卸载时调用
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

语义：

1. **顺序。** 后注册的层位于上方。`parent` 仅用于表达父子关系和“内部”区域，不改变顺序。
2. **层的内部区域** = `element` + `inside` + 所有子层（包括被 portal 的子层）的内部区域。
3. **Esc。** 仅最顶层接收。若该层设置 `escapeKey: false`，事件被吞掉且任何层都不关闭（E1）。若该层设置 `escapeKey: "ignore"`，则跳过该层，Esc 继续向下传递到其下一层（E15）。若 `event.defaultPrevented` 或 `event.isComposing`（正在使用 IME 输入）则忽略。
4. **外部点击。** 从最顶层向下遍历。凡是点击位置不在其内部区域内的层都会收到 `outside-press`。在第一个包含点击位置的层，或 `modal` 层处停止。结果：点击页面空白处关闭整条菜单链；点击父层仅关闭子层。带有 `outsidePress: false` 的层会被跳过而非作为停止点，以便下层仍可关闭（E16）。
5. **关闭决策权归组件。** 引擎只调用 `onDismiss`。组件自行更新状态并调用 `release()`。若组件不关闭，该层仍保留在栈中。
6. **级联关闭。** 当父层调用 `release()` 时，所有仍打开的子层先收到 `parent-dismissed`，顺序从最深层子层向上。
7. **监听时机。** `pointerdown` 在 `document` 的捕获阶段；`keydown` 在冒泡阶段，以便内部组件（例如输入框）有机会先 `preventDefault`。

&#91;embedded content: dismissal 流程 · Esc 与外部点击\]

Esc 永不关闭超过一个层。外部点击可以关闭多个层，但会在包含点击位置的层或 modal 层处立即停止。

### 非模态层与并行浮层

模态层的默认行为是阻断其余所有部分：焦点被捕获、外部点击不穿透、背景被 inert。有些浮层需要与页面共存（固定面板、聊天气泡、带按钮的 toast）：打开的同时仍允许与外部交互，通过手动按钮关闭。这并非默认行为；开发者通过下方独立选项自行启用。

| 选项 | 默认值 | 并行浮层 |
| --- | --- | --- |
| modal | popover 为 false，dialog 为 true | false |
| 背景 inert（由 overlay 负责，不属于引擎） | 跟随 modal | 不适用 |
| focus scope 的 trap | false，dialog 开启 | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore"（若希望 Esc 可关闭则为 true） |

使并行浮层不破坏其他层的三条规则：

- `escapeKey: false` 仍是 E1（吞掉 Esc，层有未完成操作）。若希望表达“Esc 与本层无关”，应使用 `"ignore"`。
- `outsidePress: false` 表示在遍历外部点击时本层不作为停止点，因此其下方的 popover 在点击外部时仍会关闭。
- 在并行浮层上方打开模态框时同样会锁定该层（inert 应用于所有同级元素）。在已有模态框时打开的并行浮层必须位于该模态框的树内，否则在其余部分被锁定时它仍可交互（E17）。

## 5. 内核：Focus scope

Focus scope 将焦点保持在当前操作区域内，并在关闭时将焦点归还到正确位置。Scope 同样构成一个全页栈，与 layer stack 分离，但可关联到某个层。

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab 在内部循环；默认 false
  initialFocus?: ElementSource | "first" | "container" | "none"; // 默认 "first"
  returnFocus?: boolean | ElementSource;            // 默认 true：activate 时拥有焦点的元素
  layer?: LayerHandle;                              // 焦点离开 scope -> 若启用，层收到 "focus-outside"
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// 无状态工具
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// 最近一次输入模态（用于 focus-visible）
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

语义：

1. **栈。** 新 activate 的 scope 位于最顶层并暂停其下方的 scope。只有最顶层的 scope 启用 trap。Deactivate 时恢复紧邻其下的 scope。
2. **归还焦点。** 在 activate 时保存元素。当 deactivate 时，若该元素仍在 DOM 中且可聚焦，则聚焦到它；否则执行第 8 节的回退规则。
3. **用户已主动移走时不抢夺焦点。** 若在 deactivate 时焦点位于 scope 之外的另一个元素上（例如用户点击了另一个输入框），则不归还焦点。
4. **Trap。** 在最后一个元素按 Tab 回到第一个元素，反之亦然。若不存在可聚焦元素，则将焦点保持在 `container`（`container` 需要 `tabindex="-1"`）。
5. **Modality。** 根据 `keydown`（keyboard）、`pointerdown`（pointer）以及此前无输入事件的聚焦（virtual，例如屏幕阅读器）更新。共享第 3 节的监听器中心。

## 6. 内核：Scroll lock、Id、Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // 返回解锁函数
```

- 全页引用计数：仅首次加锁时修改样式，仅最后一次解锁时恢复样式。两个嵌套对话框在内层关闭时不会让页面恢复滚动。
- 精确保存并恢复 `document.documentElement` 原有的 `overflow` 和 `padding-right` 值；补偿滚动条宽度以防止页面跳动。
- 两次调用解锁函数不得使计数变为负数。

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- 全页计数器，所有包共享，因此即使混用框架，id 也永不重复。
- 不保证服务端与客户端一致。适配器在需要 SSR 时使用框架自身机制（例如 React 的 `useId`），仅在客户端或 vanilla 中使用 `createId`。

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- 全页一对 live region（`polite` 和 `assertive`），首次调用 `announce` 时延迟创建，通过 visually-hidden CSS 隐藏，挂载到 `document.body`。
- 与上一条完全相同的消息仍必须被重新播报：清空内容并在下一帧重新写入。
- `announce` 不得获取焦点。不得用于需要交互的内容（那是组件的职责，例如带按钮的 toast）。

## 7. 工具

工具不保存全页状态，且可以比内核更快地迭代。每个子路径仅在有 2 个及以上包需要时才添加。

| 子路径 | 计划 API | 需要方 | 里程碑 |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`、`isPointerInside(e, sources)`、`createLongPress(el, opts)`、`onContextMenu(el, handler)` — 统一右键与触摸长按 | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)`（方向键、Home/End、循环、方向、RTL）、`createActiveDescendant(opts)`（移动 `aria-activedescendant` 而不抢夺 DOM 焦点，异步 `ensureRendered` + `scrollIntoView: "nearest"`）、`createTypeahead(opts)`（快速键入搜索，超时重置）、`createCompositionGuard(el, { onEnd })`（单个输入框的组合输入状态：`composing`、`data`、`justEnded(event)`、`destroy()`）、`parseShortcut` / `matchShortcut`（跨平台 `Mod` 快捷键、`code` 回退、屏蔽 AltGr/Dead/IME）、`createSeparatorKeys` / `handleSeparatorKey`（符合 APG 的 Window Splitter）。`createRovingFocus` 和 `createTypeahead` 均支持用于虚拟化集合的**索引模式**：roving 为 `{ count, getItemAt, ensureRendered? }`，typeahead 为 `{ count, getTextAt, onMatch(item \| null, index) }`；只能传入两种模式之一（联合类型，`exactOptionalPropertyTypes` 禁止混用） | omniselect, overlay menu, disclosure, chrono, treeview（虚拟化）, quill（mention 菜单） | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`、`autoUpdate(...)` — 替代 `@floating-ui/dom`。`autoUpdate` 跟随虚拟参考的 `contextElement` 监听 scroll/resize，并额外监听 visual viewport 的 `scroll`（A.1，D11） | overlay, omniselect, chrono-picker, quill 工具栏 | 1.0（overlay 移除 `@floating-ui/dom` 所必需） |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` 以及 `waitForExit(el, { timeout?, subtree? })`；在从 DOM 移除前等待动画/过渡完成，带安全超时，以及动画时序类型（E37）。按 X14 **已在 beta.1 中构建**（用户 2026-11-24 确认） | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`、`createAutoScroll`、`autoScrollSpeed`、`autoScrollStep`、`clampPoint`、`snapToStep`、`snapToGrid`、`getDropZone`，以及 `claimGesture` / `acquireInteractionLock` 重导出 | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`、`parseUriList`、`isSafeUrlScheme`（不经 DOM HTML 解析的原始 `DataTransfer` 提取 + URL scheme 校验） | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)`，含 `get`、`set`、`subscribe` | 各 `*-core` | 1.0 之后，仅当各包就语义达成一致时 |

不属于引擎：datagrid 的网格导航、chrono 的拖拽引擎、pattern-input 的词法分析器，以及任何与浏览器交互无关的通用函数。

## 8. 边界行为规则

以下场景是各包容易出现行为偏差的地方。每一行都是一项建议；一旦定案，该行即成为强制测试用例（第 9 节）。

| # | 场景 | 建议规则 |
| --- | --- | --- |
| E1 | 最顶层设置 `escapeKey: false` | 吞掉 Esc，任何层都不关闭，不向下层传递（已定案） |
| E2 | IME 组合输入（越南语、日语）期间按 Esc | 若 `isComposing` 或 `keyCode === 229` 则忽略 |
| E3 | 层内输入框自行处理 Esc（例如清空搜索框） | 输入框调用 `preventDefault`；引擎忽略已被阻止默认行为的事件 |
| E4 | 点击当前打开层自身的触发器 | 若触发器位于 `inside` 中则不计为外部点击；组件自行切换。避免关闭后立即重新打开的缺陷 |
| E5 | 外部点击但为鼠标右键或中键 | 仅主键（`button === 0`）或触摸计为外部点击。在层外右键会打开新菜单；新菜单注册其层，旧菜单通过 `parent-dismissed` 或由组件关闭 |
| E6 | 在层内按下，拖拽并在层外释放（选中文本） | 不关闭：仅评估 `pointerdown` 位置 |
| E7 | 点击页面滚动条 | 若点击位置在 `documentElement` 的 `clientWidth`/`clientHeight` 之外则不关闭 |
| E8 | 点击跨源 iframe | 收不到 `pointerdown`。仅设置了 `focusOutside: true` 的层会关闭（通过 blur） |
| E9 | 需要归还焦点的元素已从 DOM 移除 | 依次尝试：紧邻下层 scope 的 `container`、父层的 `container`、`document.body`。不抛出错误 |
| E10 | 层卸载时未调用 `release()` | 处理事件时，引擎自动移除 `element` 不再 `isConnected` 的层，并在开发模式下警告 |
| E11 | 同一帧内注册两个层 | 按 `createLayer` 调用顺序排列，而非 DOM 顺序 |
| E12 | 子层被 portal 到 `body` | 借助 `parent` 仍属于父层内部。点击子层不会关闭父层 |
| E13 | datagrid 的编辑单元格虽非浮动元素但也作为“层” | 允许：任何可通过 Esc 退出的状态都注册一个层。这是 3 层 Esc 场景得以成立的前提 |
| E14 | 两个不同版本的引擎副本共享 `v1` | 共享状态；在开发模式下警告（第 3 节） |
| E15 | 最顶层设置 `escapeKey: "ignore"`（并行浮层） | 评估 Esc 时跳过该层；Esc 向下传递给下一个接收 Esc 的层。与 E1 不同：不吞掉事件 |
| E16 | 最顶层设置 `outsidePress: false` | 遍历外部点击时跳过，不作为停止点；若点击位置在其区域之外，下层仍收到 `outside-press` |
| E18 | 在同一次 `pointermove` 上有两个位置同时跨越移动阈值 | 先运行的监听器胜出（§13.3）；另一个收到 `null` 且不得开始拖拽（已定案） |
| E19 | 手势持有者的元素在拖拽中途被移除且未 `release()` | 按 §13.6 清理；下一次 claim 成功，开发模式警告一次（已定案） |
| E20 | 焦点位于跨源 iframe 内时按 F6 | 父页面收不到按键，因此无事发生；无变通方案（已定案） |
| E21 | 区域的元素被移除且未 `release()` | 在下一次 F6、`getOwningRegion` 或 `update()` 时清理，开发模式警告一次（E10 风格，已定案）；从未挂载的区域不被清理（等待 portal 或延迟渲染） |
| E17 | 在已有模态层时打开并行浮层 | 必须位于模态框树内（或从 inert 列表中排除）；否则在背景锁定时仍可交互。在并行浮层上方打开模态框时同样会锁定它 |
| E22 | 焦点区域位于 shadow root 内，以及跨 shadow host 的 F6 顺序 | 归属权与 F6 顺序遵循 **composed tree**。位于 shadow root 内的目标属于其元素包含该目标 host 链的最内层区域。不同 shadow tree 中的两个区域按它们共享同一棵树的最外层 host 排序，再按在该 host 内的位置排序（已定案） |
| E23 | 在声明手势前调用 `setPointerCapture` | 仅在 `claimGesture` 成功**之后**才捕获。提前捕获会破坏 §13.3，因为后续所有 `pointermove` 都会重定向到它，导致内部元素永远看不到阈值（已定案） |
| E24 | 检测移动阈值的位置 | 在**手势自身的元素**上监听（冒泡阶段）或在捕获目标上监听，绝不在 `window`/`document` 上监听。`window` 仅用于将 `blur` 作为取消信号（已定案） |
| E25 | 嵌套手势时的手柄优先级 | 带有 `data-zealakit-gesture-handle="<owner>"` 的元素属于名为 `<owner>` 的组件。若 `pointerdown` 的 `composedPath()` 在到达自身根节点**之前**遇到了其他 owner 的手柄，则会话忽略该事件。因此仪表盘标题栏或面板分隔条优先于内部内容（已定案） |
| E26 | 浏览器原生拖拽干扰指针会话 | 指针拖拽手柄在自身及其内部图片上设置 `draggable="false"`。会话期间若发生原生 `dragstart`，则以 `"native-drag"` 为由取消会话（已定案） |
| E27 | 上一次的 `ensureRendered` 尚未完成时到达新的移动 | 最新移动胜出：取消旧移动的待处理聚焦，渲染完成后仅聚焦最新索引（已定案） |
| E28 | 集合 `count` 缩减到低于当前活跃索引 | 活跃索引钳制到最后一个已启用项；若 `count === 0` 则无活跃索引（`-1`）（已定案） |
| E32 | 元素没有任何动画时的 `waitForExit` | 在同一任务中立即 resolve，不等待超时（已定案） |
| E33 | 动画无限循环（`iteration-count: infinite`）时的 `waitForExit` | 无限动画被忽略（无有限 `endTime`）；仅安全超时会 resolve（已定案） |
| E34 | 退出等待期间在 `createPresence` 中调用 `cancel()` | 不调用 `onExitComplete`；之后再调用 `exit()` 会从头开始（已定案） |
| E35 | 等待退出期间元素从 DOM 移除 | 安全超时 resolve；`onExitComplete` 恰好执行一次。元素断开连接后不再读取布局（已定案） |
| E36 | `prefers-reduced-motion: reduce` | Presence 不改变自身行为：由包决定动画（通常跳过），presence 只等待正在运行的动画。若动画立即结束则立即 resolve（E32）（已定案） |
| E37 | 组件共享的动画时序类型 | `/presence` 仅作为类型导出 `AnimationTimingFunction`、`AnimationEasing`、`AnimationTiming` 和 `ResolvedAnimationTiming`（无运行时代码）。各组件自行设定默认值并扩展各自字段 |
| E30 | 紧随 `compositionend` 之后到达的按键（Safari 在确认回车 `keydown` 之前发送 `compositionend`） | `justEnded(event)` 在**当前任务**剩余时间内返回 `true`，并在下一任务自动清除。当 `composing` 或 `justEnded` 为真时，消费方忽略该按键（已定案） |
| E31 | 多处需要“正在 IME 组合输入”的定义 | 在 `isImeComposing(event)`（`isComposing \|\| keyCode === 229`）中保持单一定义，用于 Escape（E2）、typeahead 和 `createCompositionGuard`；任何地方不得自行重写该判断（已定案） |
| E29 | 索引模式下的 Typeahead | 从 `activeIndex + 1` 开始查找，恰好绕回一圈，每次按键扫描不超过 `count` 项；`onMatch` 收到 `item === null`，因为元素可能尚未渲染。当活跃项未渲染时，roving 在容器上保留 `tabindex="0"`，以便 Tab 可以返回（已定案） |
| E38 | 纯拖拽辅助函数（`clampPoint`、`snapToStep`、`snapToGrid`、`getDropZone`） | 在无 DOM 的 Node/SSR 环境中正常工作，并确定性地处理负坐标和 RTL |
| E39 | `getDropZone` 区域划分 | 划分为 `"before"` / `"after"`（`inside: false` 时 50/50）或 `"before"` / `"inside"` / `"after"`（`inside: true` 时中间占比 `insideRatio`，默认 `0.5`），在 RTL 下水平轴翻转 `"before"` / `"after"` |
| E40 | `createAutoScroll` 无状态帧行为 | 绝不自行启动 `requestAnimationFrame` 循环（`NP9`）；按边缘距离滚动最近的可滚动祖先或显式容器，并在 `stop()` 时停止 |
| E41 | 缩放校正的拖拽增量与点击抑制 | 将指针增量除以 `element` 上的 CSS transform 缩放比例，并在拖拽完成后抑制紧随其后的 `click` |
| E42 | 拖拽取消触发条件 | `pointercancel`、`lostpointercapture`、`window` `blur`、临时层上的 Escape、原生 `dragstart`（E26）或元素断开连接会取消会话，释放 claim/lock/layer，并调用一次 `onCancel(reason)` |
| E43 | `createActiveDescendant` 将 DOM 焦点保持在容器上 | 移动活跃索引会更新 `container.setAttribute("aria-activedescendant", id)`，清除时（`index === -1`）移除该属性，同时 `document.activeElement` 保持在 `container` 上 |
| E44 | `createActiveDescendant` 滚动到可见区域 | 使用 `block: "nearest"` / `inline: "nearest"` 将 `getItemAt(index)` 滚动到可见区域而不抢夺 DOM 焦点，并遵守 `scrollIntoView: false` |
| E45 | `createActiveDescendant` IME 组合输入守卫 | 在活跃 IME 组合输入期间（`isImeComposing(event)`）忽略按键，不更改 `aria-activedescendant` |
| E46 | 跨键盘布局 `matchShortcut` | 字母不区分大小写匹配，非拉丁布局下数字/标点回退到 `event.code`，macOS 上将 `Mod` 映射到 `metaKey`、其他平台映射到 `ctrlKey`，忽略 Windows/Linux 的 `AltGr`、死键和 `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | 处理 `ArrowUp`/`ArrowDown`（`horizontal`）或带 RTL 交换的 `ArrowLeft`/`ArrowRight`（`vertical`）、`Shift+Arrow`（`largeStep`）、`Home`/`End`、可选 `Enter` 切换，更新 `aria-valuenow`/`aria-valuemin`/`aria-valuemax`，忽略 IME，且仅在处理时阻止默认行为 |
| E48 | `createModalBackground` 引用计数 inert 管理器 | 将未豁免的 `document.body` 顶层同级元素标记为 `inert` 和 `aria-hidden="true"`，豁免 live region（`[data-zealakit-announcer]`、`[aria-live]`、`role="status"\|"alert"\|"log"`）、非视觉标签（`SCRIPT`、`STYLE`、`LINK`、`META`、`TEMPLATE`）及可选 `exempt` 元素；嵌套模态框堆叠边界并干净地恢复原有属性（幂等释放） |
| E49 | `readDataTransfer` 原始载荷提取 | 从 `DataTransfer` 返回 `{ files, text, html, uriList, custom, truncated }`（对 `files` 与 `items` `getAsFile()` 去重），将 text/html 限制在 `maxTextLength`（默认 10 MB），且绝不在 DOM 中解析 HTML（`NS8`） |
| E50 | `isSafeUrlScheme` URL 校验 | 去除 ASCII 空白/控制字符，对 HTML 实体与百分号编码进行单次解码，允许 `http`/`https`/`mailto`/`tel`/相对路径/`#hash`，仅当 `allowDataImage: true` 时允许 `data:image/(png\|jpeg\|gif\|webp)`，拒绝 `javascript:`/`vbscript:`/`data:text/html`（`NS9`） |

## 9. 强制测试

测试是本规范的活文档：第 4、5、6 节中的每条规则以及第 8 节中已定案的每一行都至少有一个带有相同编号的测试。

| 层级 | 工具 | 范围 |
| --- | --- | --- |
| 单元测试 | `node:test` + happy-dom（同 overlay-core） | Layer stack、focus scope、scroll lock、id、announcer、global-state；E1–E14 各行 |
| 真实浏览器 | Playwright：Chromium、Firefox、WebKit | Focus、Tab trap、IME（E2）、滚动条（E7）、iframe（E8）——happy-dom 无法准确模拟的部分 |
| 协议 | 单元测试 | 两个独立加载的引擎副本（两个模块实例）共享同一个栈；`v1` 与 `v2` 互不可见 |
| SSR | 无 DOM 的 Node | 导入所有入口不抛出错误，不向 `globalThis` 写入任何内容 |
| 包检查 | CI 脚本 | `dependencies` 为空；`exports` 不暴露 `src/internal/`（仅按 D36 暴露 `./internal` → `src/internal-api/`）；各入口体积预算；无未使用导出（knip） |
| Tree-shake | 使用 esbuild 打包测试 | 仅导入 `createId` 时产物不包含 layer 或 focus 代码 |

集成场景（在引擎仓库中使用模拟组件运行，不依赖真实包）：

1. 三层嵌套（编辑器 → 编辑单元格 → 下拉框）：3 次 Esc 按正确顺序关闭，每次之后焦点回到正确位置。
2. 点击中间层仅关闭最顶层；点击空白区域关闭全部三层。
3. 模态对话框嵌套模态对话框：scroll lock 保持到最外层对话框关闭；内层对话框打开时 Tab 不会逃逸到外层对话框。

## 10. 质量要求

每项要求都有具体的检查方式，由 CI 自动拦截。标明“建议”的数字将在首次干净构建度量后敲定。

### 10.1. 安全性

| 编号 | 要求 | 验证方式 |
| --- | --- | --- |
| S1 | 禁止使用 `innerHTML`、`outerHTML`、`insertAdjacentHTML`。Announcer 仅通过 `textContent` 写入（防止应用将用户输入传入播报时引发 XSS） | Lint 禁用这些 API |
| S2 | 禁止 `eval`、`new Function`，禁止插入 `<style>` 标签。样式仅通过 CSSOM（`el.style.overflow = ...`）设置，不得通过 `setAttribute('style')`。借此引擎可在严格 CSP（无需 `unsafe-inline`）和 Trusted Types 下运行 | 在严格 CSP 响应头下运行 e2e 测试 |
| S3 | `globalThis` 上的状态使用 `Map` 或 `Object.create(null)`。读取其他引擎副本写入的状态前必须校验其结构。不得在其中存放敏感数据，因为页面上任何脚本都可读取 `Symbol.for` | 针对结构错误状态的单元测试 |
| S4 | 供应链：零依赖、无 `postinstall` 脚本、通过 GitHub Actions 使用 `--provenance` 发布、为 npm org 开启 2FA | CI 检查 `package.json`；org 配置 |

### 10.2. 性能

| 编号 | 要求 | 验证方式 |
| --- | --- | --- |
| P1 | 无任何已注册层时引擎不运行任何内容：无监听器、无定时器 | 测试全部 `release` 后监听器数量归零 |
| P2 | 每种事件类型整页仅有一个监听器。不需要 `preventDefault` 的监听器设为 `passive` | 监听器中心单元测试 |
| P3 | 热路径（`keydown`、`pointerdown`）不在循环中读取布局。最多读取一次（滚动条检查，E7），且先读后写 | 代码评审；大型 datagrid 上的 Performance 面板 |
| P4 | 无内存泄漏：注册并释放 10,000 个层后栈为空，不保留对元素的引用 | 单元测试与 e2e 中的堆快照 |
| P5 | 导入无副作用；按子路径可 tree-shake | 使用 esbuild 打包测试（第 9 节） |
| P6 | 度量并跟踪各入口体积以发现异常增长。不因体积阻塞发布；优先保证低缺陷而非体积 | CI 中的 `size-limit` 或 `size-budgets.json` |
| P7 | 迁移到引擎后 datagrid 基准测试不回退 | datagrid 仓库中的现有基准测试 |

### 10.3. 质量

| 编号 | 要求 | 验证方式 |
| --- | --- | --- |
| Q1 | TypeScript `strict` 加 `exactOptionalPropertyTypes`。公共 API 中禁用 `any`。统一使用 `type`，不用 `interface` | `tsc`、lint |
| Q2 | 锁定公共 API：任何签名变更都会体现在 PR 中 | API Extractor 生成 API 报告文件；若文件变更而无 changeset 则 CI 失败 |
| Q3 | 面向 ESM、TypeScript 和打包器的正确 `exports` 与 `.d.ts` | CI 中的 `publint` 和 `@arethetypeswrong/cli` |
| Q4 | 规范中的每条规则都有同编号测试。内核行覆盖率 ≥ 90%（建议） | `node --test --experimental-test-coverage` |
| Q5 | 在 Chromium、Firefox、WebKit 上正常运行。明确记录浏览器支持范围（例如 Baseline "widely available"） | Playwright 矩阵 |
| Q6 | 生产构建中完全剔除开发警告 | 生产模式打包测试，检查无残留警告字符串 |
| Q7 | 无多余导出 | CI 中的 knip |
| Q8 | 所有导出都有 TSDoc；API 参考自动生成 | Lint TSDoc |
| Q9 | 每次发布都有 changeset，遵循 semver | changesets |

## 11. 发布标准

**1.0.0-beta.1：试用内核。** 仍允许更改 API。

- [ ] 内核代码符合第 3–6 节（从 `overlay-core` 复制的代码已按规范审阅并修复）。
- [ ] 干净构建、干净类型检查，无多余残留文件（positioning、animation 类型）。
- [ ] layer stack、focus scope、scroll lock、id、global-state 单元测试通过。
- [ ] `package.json` 移除 `private`，附带简短 README 和 LICENSE。
- [ ] 在 `next` 标签下发布到 npm。

**1.0.0：锁定协议。** 此里程碑之后任何内核 API 变更均为破坏性变更。

- [ ] 第 8 节中所有行均已定案并有测试。
- [ ] 具备 announcer、`/pointer`、`/keyboard`、`/position`；overlay 已移除 `@floating-ui/dom`。
- [ ] 真实浏览器测试在 Chromium、Firefox、WebKit 上通过。
- [ ] 第 9 节中的三个集成场景通过。
- [ ] 至少一个真实包（overlay）已迁移到 `next` 版引擎且无需修改内核 API。
- [ ] 各入口体积已度量并记录在 README 中。
- [ ] 由 TSDoc 生成 API 参考文档。

## 12. 设计决策

| 主题 | 决策 | 状态 |
| --- | --- | --- |
| `/position` 与零依赖 | 确保全生态零依赖。`/position` 属于 1.0；overlay 必须在引擎升至 1.0 前移除 `@floating-ui/dom` | 已定案 |
| id 前缀 | `zealakit-`（明确命名以减少与其他库冲突） | 已定案 |
| E1：最顶层禁用 Esc | 吞掉事件，不向下层传递。原因：子层禁用 Esc 通常是因为有未完成的操作（未保存的表单、拖拽操作）；若 Esc 向下穿透关闭父层，子层也会随之丢失，这正是它试图阻止的 | 已定案 |
| 体积 | 越小越好，但质量与低缺陷优先。度量并跟踪，不因体积阻塞发布 | 已定案 |
| 函数命名 | 创建需释放资源的函数统一使用 `create*` 前缀：`createLayer`、`createFocusScope`、`createScrollLock`、`createId`。动作或查询函数保留动词：`announce`、`getTopLayer`、`subscribeLayers` | 已定案 |
| 模态框背景 inert | 保留在 overlay 中，带内部引用计数，因为目前仅 overlay 创建模态框（2 个及以上包规则）。当第二个包需要模态框时再移入引擎；这属于 minor 增量变更，不破坏 API。Inert 仅应用于模态层 | 已定案 |

## 13. 内部协调器：gesture（D26，D36）

`@zealakit/ui-engine/internal` 维护 `gestures` 状态，使整页最多只有一个活跃手势（拖拽、列宽调整、块拖拽）。各包通过内部子路径使用它，不直接读取 `globalThis`。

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

规则：

1. **`§13.1` 每页一个持有者。** 状态位于 `globalThis` 上协议键 `v1` 下，因此页面上的所有引擎副本共享同一持有者。
2. **`§13.2` `claimGesture(options)` 在尚无持有者时返回 claim，否则返回 `null`。** 先声明者胜出；不支持抢占。
3. **`§13.3` 在跨越移动阈值的事件上从冒泡监听器进行声明。** 因此最内层的交互元素（编辑器块内的调整大小手柄）最先声明，外层手势收到 `null`。
4. **`§13.4` `claim.release()` 幂等。** 释放过期的 claim（持有者已变更）不做任何操作。
5. **`§13.5` `cancelActiveGesture(reason)` 调用一次持有者的 `cancel` 然后清除持有者。** 若 `cancel` 抛出异常，通过 `reportLayerError` 上报，且仍清除持有者。
6. **`§13.6` 其 `element` 曾连接后又断开连接的 claim 会在下一次 `claimGesture`、`getActiveGesture` 或 `cancelActiveGesture` 时被清理**（E10 风格，开发模式警告一次）。从未挂载过的 claim 仍是持有者：它只能通过 `release()` 或 `cancelActiveGesture` 结束，因为元素可能稍后才挂载（portal、延迟渲染）。

协调器**不添加监听器和定时器**（P1）。Pointer 事件、Escape（通过临时层）以及 `pointercancel` 归属包内的拖拽会话。

### `§13.7` 全页交互锁（interaction lock）

当手势运行时，光标与文本选择属于**全页**效果。如果每个包各自保存和恢复 `body.style`，两个嵌套手势（或两份引擎副本）会互相覆盖值并导致页面被锁死。因此它作为引擎内部状态，像 scroll lock 一样进行引用计数（D26，X24）。

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // 例如 "grabbing"、"col-resize"
  userSelect?: string | null;  // 默认 "none"
  gestureId?: string | null;   // 该锁所属的 claim
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // 幂等
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

规则：

1. 首次 `acquireInteractionLock` 保存 `document.documentElement`（cursor）和 `body`（`user-select`、`-webkit-user-select`）的现有值；后续调用仅递增计数。每个锁在 `owners` 中保存其请求；写入样式时后执行的 `update`/`acquire` 胜出。
2. 样式仅通过 CSSOM `style.setProperty(name, value, "important")` 写入。禁止 `setAttribute("style")`，禁止 `cssText`（S2）。
3. 最后一次 `release()` **精确**恢复所保存的值，包括空值与原有优先级。`release()` 幂等；多余调用不会使计数变为负数。
4. 锁可声明 `gestureId`。当 `cancelActiveGesture` 运行，或 §13.6 清理持有者时，属于该手势的锁随之释放。
5. 无监听器、无定时器（P1）。SSR：`document` 不可用时不触碰。
6. 从 `globalThis` 读取状态时使用校验器（S3）；结构错误的状态会被替换并伴随开发模式警告。

## 14. 内部协调器：F6 焦点区域（D26，D36）

`regions` 状态维护焦点区域树以及当前由哪个区域拥有键盘。各包通过 `@zealakit/ui-engine/internal` 使用它。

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

规则：

1. **`§14.1` `createRegion({ element, parent?, label? })` 注册一个区域并返回 `{ id, update(), release() }`。** `release()` 幂等，并将子区域的 `parent` 链接向上移交给被移除区域的父区域（与 D4 思路相同）。`update()` 重新解析 `element`（调用一次 getter）：若区域曾连接而元素现已消失，则移除该区域并给出一次开发模式警告（E21）；从未挂载过的区域保留；`release()` 之后及移除之后 `update()` 为空操作。
2. **`§14.2` `getOwningRegion(target)` 返回其元素包含 `target` 的最内层已注册区域。** 被 portal 的子区域仍可通过其自身元素找到，因此 `parent` 不参与归属判定。无匹配时返回 `null`。
3. **`§14.3` F6 将焦点移至下一区域，Shift+F6 移至上一区域，按区域元素的文档顺序**（空间顺序，不同于层顺序 E11），支持循环。嵌套区域处于同一个扁平循环中。例外：声明了 `parent` 的区域（当父区域已注册且在同一文档中时）紧随其父区域之后被访问，并在同一父区域的子区域之间按文档顺序排列，而非按其自身的文档位置；这样被 portal 到 `body` 的区域仍紧邻打开它的区域。当父区域调用 `release()` 时，子区域的 `parent` 链接向上移交（§14.1），若不再有父区域，则子区域回到文档顺序。
4. **`§14.4` 区域内的焦点目标是最近一次聚焦的元素（若仍可聚焦），否则为第一个可 Tab 聚焦的元素，否则为区域元素自身**（需要 `tabindex="-1"`）。
5. **`§14.5` 当存在打开的模态层时，F6 仅在最顶层模态元素内部的区域之间循环。**
6. **`§14.6` 在 `defaultPrevented`、IME 组合输入期间（`isImeComposing`）以及尚无任何区域时忽略 F6。** 处理时会调用 `preventDefault`（以防浏览器将焦点移至自身 UI）。这是引擎唯一阻止默认行为的地方，记录在 D2 旁。
7. **`§14.7` 协调器使用现有 hub：一个 `keydown` 订阅和一个 `focusin`（用于 `lastFocused`），在首个区域时挂载，在最后一个区域时卸载**（P1，P2）。不改变 `listeners` 协议。
8. **`§14.8` 不同文档（iframe）中的区域相互独立：每个 `Document` 拥有自己的循环。** Hub 仅在引擎副本运行的文档上监听，因此 iframe 通过其内部的引擎副本自行循环其区域，父页面永远看不到该按键（符合 E20）。元素属于其他文档的区域在循环时被跳过。

## 15. `/floating`：锚定到元素的面板（00-E3，FQ1–FQ7）

公开子路径 `@zealakit/ui-engine/floating`。`createFloating` 将面板放置在锚点旁，打开时将其移动至 portal 目标，通过一个非模态层处理关闭，并在退出动画完成后关闭它。其实现位于 `src/internal/` 和 `src/floating/`（该子路径仅导入自身文件、`types/` 和 `internal/`）。

| 编号 | 规则 |
| --- | --- |
| F1 | 关闭时不监听任何事件。`destroy()` 不残留监听器、层或观察器 |
| F2 | `open()` 将面板移至 portal 目标（`"auto"`：包含锚点的最内层已打开模态层，否则为 `document.body`；`null`：原地保留；元素：按给定元素），启动 `autoUpdate` 并创建一个非模态层。重复调用 `open()` 不做任何操作 |
| F3 | Escape 仅关闭此面板，报告 `escape-key`。`escapeKey: "ignore"` 允许 Escape 向下传递到下一层 |
| F4 | 外部点击以 `outside-press` 关闭此面板。锚点、面板或 `inside` 内部的点击不会触发关闭 |
| F5 | `close()` 等待退出动画完成，然后将面板移回原位。在恢复后 resolve。关闭过程中再次调用 `close()` 返回同一个待完成的退出 Promise，在 `onOpenChange(false)` 内部调用时亦然；动画等待在该回调返回后开始 |
| F6 | 退出期间调用 `open()` 会取消待执行的恢复；面板保留在 portal 中 |
| F7 | `parent` 将子浮动面板关联到父 `FloatingHandle` 或 `LayerHandle`。关闭或释放父级会以 `"parent-dismissed"` 关闭打开的子级，且子级内部的点击计为父级内部（E12） |
| F8 | `restoreFocus` 在通过 Escape 或外部点击关闭后，或当焦点曾位于面板内部时归还焦点 |
| F9 | 打开状态下调用 `destroy()` 会释放所有资源、恢复面板且不调用 `onOpenChange` |
| F10 | 每次打开状态变更调用一次 `onOpenChange`；已关闭的面板仅报告一次其关闭原因 |
| F11 | `resolvePortalTarget(anchor)` 返回 `"auto"` 使用的目标：包含锚点的最内层已打开模态层的内容，否则为 `document.body`；无文档时为 `null`。框架渲染进该目标并传入 `portal: null` |

**`/position`，`strategy: "absolute"`。** `offsetParent` 可能指向静态的 `body`、`td`、`th` 或 `table`，它们不包含绝对定位子元素。这些元素会被跳过；未定位的文档元素代表初始包含块（视口矩形加上页面滚动）。页面滚动绝不会叠加到已经包含它的 body 或 html 矩形之上。
