# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

与框架无关的内核，由 Zealakit UI 包共享：一个页面级 runtime，为页面上每个 engine 副本协调 layer dismissal、focus scope、scroll lock 和 id。零 runtime 依赖，无 framework runtime，无 styling。

状态：**`1.0.0-beta.3` — beta 预发布版本；在 `1.0.0` 之前 API 可能变化。** 技术规范和实现过程中的决策位于 [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/)。

> **Note**
> `@zealakit/ui-engine` 是一个与框架无关的内核和实用工具集，用于构建 overlay、菜单和其他分层 UI。它不是组件库：不提供组件、CSS 或框架适配器。每个页面只需安装一次；Zealakit 包将其作为 peer dependency 使用。

## API reference

先阅读 [集成指南](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) 与 [Agent Skill (EN)](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md)。每个公开 export 都带有 TSDoc，并在 [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md)（按子路径分文件）中维护 API report。engine 副本之间的页面级契约写在 [`docs/specs/protocol-v1/protocol-v1.zh-CN.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.zh-CN.md) 中。

公开 entry 为 `@zealakit/ui-engine`、`/pointer`、`/keyboard`、`/position`、`/floating`、`/presence`、`/drag` 和 `/clipboard`。`@zealakit/ui-engine/internal` entry 仅供 Zealakit 包使用：没有 SemVer 承诺，也不在此处文档化。它只在引擎的 **minor** 版本中变化，绝不会在 patch 中变化；引入它的包声明 peer 为 `~<minor>`（beta 期间为精确的 `1.0.0-beta.3`）。

## Install

在应用中，将 engine 安装一次，放在它支持的 Zealakit 包旁边：

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

在消费 engine 的包中，将其声明为 peer **和** dev dependency，绝不要声明为普通 dependency：

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

应用拥有唯一安装副本。任何包都不得将 engine 放入 `dependencies`，也不得将其打包进自己的 `dist`。最多只安装一个副本；参见下一节。

## One engine per page

页面级状态存放在 `globalThis` 上带版本的 `Symbol.for` key 下，而不是模块变量中。因此两个 engine 副本（重复安装、两个 micro-frontend）共享一个 layer 栈、一个 focus 栈、一个 scroll-lock 计数和一个 id 计数器。

每个 key 中的 `v1` 是 **protocol** 版本。共享同一 protocol 的副本也共享状态；状态 shape 只会增加可选字段。只有 engine major 发布时 protocol 才会升版，届时旧版本和新版本互不可见。如果两个 engine 版本共享 `v1`，engine 会在 development 中警告一次，便于发现混合安装。

## Trust model

`Symbol.for("@zealakit/ui-engine/v1/...")` 下的页面级状态可被任何同源脚本写入。validator 保护 engine 免受缺失或错误 shape 的影响——包括其他副本或旧版本写入的状态——但不防御恶意代码。因此 protocol 假设同源代码可信；不要在同一 origin 运行不受信任的脚本。

## API overview

以下所有内容都从 package root 导出，TSDoc 和示例位于 type 声明中。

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

每个浮层——popover、menu、dialog、正在编辑的 grid 单元格——都在单一的页面级栈上注册一个 layer。只有栈决定 Escape 和 outside press 关闭什么，因此组件从不自行绑定 document listener。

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

`onDismiss` 是唯一信号：engine 从不替你关闭 layer（§4 rule 5）。Escape 每次按键最多关闭一个 layer；一次 outside press 可以关闭多个 layer，在指针下的 layer 或 modal layer 处停止。

Dismissal 选项和并行（非 modal）overlay 的配方：

| 选项 | 默认值 | 并行 overlay |
| --- | --- | --- |
| `modal` | `false`（dialog 传 `true`） | `false` |
| Background inert | overlay 的职责，跟随 `modal` | 不适用 |
| 关联 focus scope 上的 `trap` | `false`；dialog 会开启 | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"`（或 `true` 以便按 Escape 关闭） |
| `dismiss.focusOutside` | `false` | `false` |

三条规则防止并行 overlay 破坏其他 layer：`escapeKey: false` 吞掉 Escape（E1），而 `"ignore"` 将其向下传递（E15）；`outsidePress: false` 被跳过，不是停止点（E16）；在并行 overlay 之上打开的 modal 会锁定该 overlay（E17）。

### Layer stack recipes

三种模式覆盖大多数 consumer：锚定到 editor 的 toolbar、作为临时 layer 的拖拽，以及位于浏览器 native top layer 的 panel。Zealakit 包使用 internal gesture claim，保证每页只有一个拖拽。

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

focus scope 在 activate 时将 focus 移入，可选 trap Tab，并在 deactivate 时归还 focus。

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

当用户已经移到 scope 外时，跳过 focus 归还（§5 rule 3）。`getModality()` 报告最近一次输入类型（`"keyboard"`、`"pointer"`、`"virtual"`）用于 focus-ring 样式；`subscribeModality` 观察变化。

`createRegion({ element, parent, label })` 与 `getOwningRegion(target)` 从根入口导出 F6 区域注册（`D30`）。

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

跨页面和跨 engine 副本引用计数：第一个 lock 隐藏 `documentElement` 上的 overflow 并补偿 scrollbar，最后一个 unlock 恢复之前精确的内联 `overflow` 和 `padding-right`（包括 `!important`）。

`createModalBackground(roots, { exempt })` 同样按文档引用计数（E48），将非豁免的 `body` 兄弟节点设为 `inert` 与 `aria-hidden="true"`，同时保留 live region 并在清理时恢复原属性。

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

为整个页面惰性创建一对视觉隐藏的 live region，并由每个 engine 副本共享。消息只通过 `textContent` 写入（markup 永不被解析），相同消息会在下一帧先清除再写入以便重新播报，region 默认在 7 秒后自动清除（D10）。`announce` 从不移动 focus；交互内容请使用真实组件。已知限制：某些 screen reader 会忽略渲染在 `aria-modal` dialog 之外的 live region（在浏览器测试计划中人工检查）。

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

`/pointer` 是无状态的：它为每个 element 添加 listener 并返回 cleanup。Long press 默认 500 ms 和 10 px 位移，仅适用于 touch 和 pen。`onContextMenu` 统一处理鼠标右键、键盘 ContextMenu 键 / Shift+F10（element 中心）以及 touch 长按（iOS Safari），并阻止浏览器菜单。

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

`createRovingFocus` 只保留一个可 tab 的 item，用方向键移动 focus（感知 orientation 和 RTL），支持 wrap、Home/End，并跳过 disabled item。`createTypeahead` 是 500 ms 的 type-to-find 缓冲区，不绑定任何 listener（每次 `keydown` 传给它），从当前 active item 之后开始并 wrap，循环重复字符，匹配不区分大小写和重音，包括越南语 `đ`（`"dau"` 可找到 `"Đậu"`）。Space 会延续查询，但从不启动查询。

两个 helper 还提供面向虚拟化集合的 **index mode**：只有一部分 item 被渲染时，给 `createRovingFocus` 传 `count` + `getItemAt`（可选 `ensureRendered`），或给 `createTypeahead` 传 `count` + `getTextAt`。此时移动与 typeahead 基于逻辑 index 工作，先渲染再 focus，且每次按键最多扫描 `count` 个 item。两种 mode 是可区分联合，把 `items` 和 `count` 混用将无法编译。

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` 跟踪单个 input 的 IME composition：`composing`、正在输入的 `data`，以及 `justEnded(event)`——在 `compositionend` 之后的本轮 task 内为 true，因此 Safari 用于确认的 Enter 不会被当成命令。`isImeComposing` 一并导出，让所有 handler 共用一个定义（`isComposing || keyCode === 229`）。

`createActiveDescendant(options)` 在保持 DOM focus 留在 `container` 的同时更新 `aria-activedescendant`（E43），支持带过期取消的异步 `ensureRendered`（E27）与最近滚动（E44），并忽略 IME 组合键（E45）。

`parseShortcut` / `matchShortcut`（E46）提供跨平台（`Mod`）与非拉丁键盘布局（`event.code`）快捷键匹配，并过滤 AltGr、死键与 IME。`createSeparatorKeys` / `handleSeparatorKey`（E47）实现支持 RTL 与 `aria-value*` 同步的 WAI-ARIA 窗口分隔器键盘操作。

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

`computePosition` 是同步的（D19），返回 `x`、`y`、最终 `placement`、`strategy`、测量后的 `rects` 以及应用的 `shift`。Placement 是 floating-ui 的 12 个值，支持 RTL-aware alignment；选项包括 `offset`（`number | { mainAxis, crossAxis, alignmentAxis }`）、`flip`、`shift`、`padding`、`boundary` 和 `strategy`。它没有 middleware 数组：

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | 从 `result.rects` 和 `result.shift` 计算（D11） |

`autoUpdate` 持有每个实例的 listener 和 observer（D20），将更新合并为每帧一次，并在 cleanup 中移除所有内容。engine 自带的 parity harness 在 Chromium、Firefox 和 WebKit 上与 `@floating-ui/dom` 对比。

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

`createFloating` 将定位、`autoUpdate`、portal 目标解析（`resolvePortalTarget`）、layer dismissal 与可选焦点捕获整合到单一 handle（`open()`、`close()`、`setOptions()`、`destroy()`）中。使用 `portal: "auto"` 可避免模态框内的浮层被 `inert` 祖先节点阻塞。

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` 在元素的有限 CSS/WAAPI animation 结束时 resolve：没有动画时立即 resolve（E32）；动画永不结束时只在安全 `timeout` 后 resolve（E33）。`createPresence` 包装了 `exit()`、`cancel()`（取消后不会触发完成回调，E34）与 `destroy()`。默认 timeout 为 1000 ms；notice 为其较长的 toast 传入 10000 ms。`prefers-reduced-motion` 由 package 决定：presence 只等待实际在运行的动画，package 去掉动画时立即 resolve（E36）。`/presence` 还导出各 component 共用的 timing 类型（`AnimationTimingFunction`、`AnimationEasing`、`AnimationTiming`、`ResolvedAnimationTiming`）：仅类型，且每个 component 保留自己的默认值（E37）。

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` 在越过阈值时先抢占页面级 gesture 再获取 pointer capture（E23），尊重其他组件的 `data-zealakit-gesture-handle`（E25），在原生 `dragstart`（E26）或临时层收到 Escape 时取消，获取 interaction lock，将移动与可选 `createAutoScroll` 合并进同一个 `requestAnimationFrame` 循环（NP9），并抑制拖拽结束后的 `click`。同时导出 `clampPoint`、`snapToStep`、`snapToGrid` 和 `getDropZone`。

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` 仅提取原始 `files`、`text`、`html`、`uriList`（`parseUriList`）与自定义 MIME 值，绝不在 DOM 中解析 HTML（E49、NS8）；`isSafeUrlScheme` 拦截混淆的 `javascript:`、`vbscript:` 与非图片 `data:` URL（E50、NS9）。

## Server rendering

导入 package 没有副作用：在调用 API 之前，不会触碰 `window`、`document`、listener 或 timer。页面状态惰性创建，空闲时不持有 DOM 引用。

`createId` 使用一个页面级计数器，**不**保证 server 和 client 上的值相同。SSR 时，使用框架机制（例如 React 的 `useId`）生成 markup，并仅将 `createId` 用于 client-only 或 vanilla 代码。

## Browser support

Baseline "widely available"。发布矩阵在 Chromium、Firefox 和 WebKit 上运行真实浏览器测试，并在 Node 上用 `happy-dom` 运行 unit test；参见 `docs/specs/` 和 CI workflow。

## Security

- 不使用 `innerHTML`、`outerHTML` 或 `insertAdjacentHTML`；内容通过 node 和 `textContent` 写入。
- 不使用 `eval`、`new Function` 或注入的 `<style>` element，也不使用 `setAttribute("style")`。
  样式通过 CSSOM（`element.style.setProperty`）写入，因此严格 CSP 无需 `unsafe-inline`，
  Trusted Types 不受影响。
- `globalThis` 上不存储敏感信息：页面上的每个脚本都能读取 `Symbol.for` key。

## Size

每个 entry 的 minified 字节数，由 `pnpm size` 测量（包含 gzip/brotli）。Size 只报告，不强制执行；release 从不因 size 被阻塞。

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
