# Protocol v1（已发布契约）

`@zealakit/ui-engine` 将所有页面级对象保存在 `globalThis` 上的 `Symbol.for("@zealakit/ui-engine/v1/<name>")` 键下。因此，两个引擎副本（重复安装、微前端）能够共享同一个 layer stack、同一个 focus-scope stack、同一个 scroll lock、同一个 id 序列、同一个 announcer，以及每个文档一个监听器中心。

`PROTOCOL = 1` 是键的一部分。`v2` 引擎可以与 `v1` 共存而互不可见。本文件即为精确的 `v1` 契约；`tests/protocol.test.ts`（`[§3.2]`）会对照它检查每一个状态结构。

## 规则

1. **仅限增量添加。** 在 `1.0.0` 之后，字段只能以*可选*形式添加。修改类型、
   更改语义或移除字段都需要 `PROTOCOL = 2` 并发布引擎主版本。
2. **读取时校验。** 缺失/错误的元数据或被拒绝的结构会被替换，绝不信任。
   元数据是一个不可枚举属性 `Symbol.for("@zealakit/ui-engine/state-meta")`，保存
   `{ protocol, version }`。
3. **未发布期间（D23）** 结构仍可变更，但每次变更必须在同一提交中更新本文件和
   结构测试。
4. **在 `document` 存在前不创建 DOM 节点。** `layers` 和 `focus-scopes` 状态在服务端即存在；区域元素仅在 `document` 可用时出现（`announcer`）。当 `document` 为 `undefined` 时，`createId` 使用局部计数器以确保 SSR 请求绝不修改 `globalThis`；若同一运行时随后出现 `document`，则以该计数器初始化 `ids` 状态，并校验 `next` 为 `< Number.MAX_SAFE_INTEGER` 的安全整数。
5. 以页面对象为键的集合使用 `Set`、`Map` 或 `WeakMap`；document 使用 `WeakMap` 作为键，以便
   已分离的 document 不会被滞留（`listeners`、`modal-background`）。
6. **不可扩展对象安全性。** 若状态工厂返回不可扩展对象，`writeMeta` 直接抛出 `TypeError`，避免单例被静默重置。版本不匹配警告跟踪同时防范不可扩展的外部对象以及 `configurable: false` 的 `state-warned` 属性描述符，并回退到挂载于 `globalThis` 的共享 `WeakMap`（`Symbol.for("@zealakit/ui-engine/state-warned-fallback")`；若 `globalThis` 不可扩展则使用模块局部 `WeakMap`）。

## 信任模型

`Symbol.for("@zealakit/ui-engine/v1/...")` 下的页面全局状态可被任何同源脚本写入。校验器保护引擎免受缺失或格式错误的结构影响——包括由另一副本或旧版本写入的状态——但无法防御恶意代码。因此，协议假设同源代码是可信的；不要在同源下运行不可信脚本。

## `layers`

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | 是 | 注册顺序；最后一个位于最顶层。 |
| `subscribers` | `Set<(layers) => void>` | 是 | `subscribeLayers` 监听器。 |
| `listeners` | `{ keydown, pointerdown }` | 是 | 共享关闭监听器的清理函数（两者均可为 `null`）。 |

`LayerRecord` 字段：`id: string`、`handle: LayerHandle`、`options: NormalizedLayerOptions`、`released: boolean`。

## `focus-scopes`

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | 是 | 活跃的作用域，最后一个位于最顶层。 |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | 是 | 当前输入模态（D7/D17）。 |
| `modalitySubscribers` | `Set<(modality) => void>` | 是 | `subscribeModality` 监听器。 |
| `trackingRetainers` | `number` | 是 | 保持模态监听器存活的引用计数。 |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | 是 | 跟踪监听器的清理函数/定时器（每项均可为 `null`）。 |
| `hadInputInTask` | `boolean` | 是 | D17：当前任务中是否发生过输入。 |
| `listeners` | `{ keydown, focusin, focusout }` | 是 | 共享的焦点/关闭监听器（每项均可为 `null`）。 |

## `scroll-lock`

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `count` | `number` | 是 | 引用计数；`0` 表示未锁定。 |
| `saved` | `SavedScrollLockStyles \| null` | 是 | 首次锁定时捕获的内联样式；未锁定时为 `null`。 |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }`，其中 `SavedProperty` = `{ value: string; priority: string }`。

## `ids`

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `next` | `number` | 是 | 下一个整数 ≥ 1；id 格式为 `zealakit-<prefix>-<n>`。 |

## `announcer`

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | 是 | 延迟创建的 live region。 |
| `pending` | `{ polite: slot; assertive: slot }` | 是 | 按礼貌级别区分的待处理帧/清除 id。 |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`。

## `gestures`

全页唯一的活跃手势（拖拽、调整大小、块移动），由最内层跨越其移动阈值的监听器声明获取（§13）。

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | 是 | 当前持有者，页面空闲时为 `null`。 |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`。`mounted` 为增量可选字段：当元素解析到已连接节点后设置，以便 E19 清理永远不会将尚未挂载的元素误判为已移除元素。

信任说明：与所有 v1 状态一样，任何同源脚本均可写入此状态。校验器会拒绝错误结构（非记录类型的 owner、缺失 `cancel`）并重建状态，但无法阻止恶意代码抢占声明。

## `regions`

焦点区域与 F6 循环（§14）。

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | 是 | 按 id 存储的已注册区域。 |
| `lastFocused` | `WeakMap<Element, Element>` | 是 | 区域元素 → 其内部最后获得焦点的元素。 |
| `detach` | `(() => void) \| null` | 是 | 释放共享的 `keydown`/`focusin` 订阅；未使用时为 `null`。 |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`。`mounted` 为增量可选字段：当元素解析到已连接节点后设置，以便 E21 清理永远不会丢弃尚未挂载的区域。

`parent` 永不决定归属权（归属权由 `getOwningRegion` 中的包含关系决定）；它仅用于排列 F6 循环顺序，使已注册的子区域紧随其父区域之后被访问，而不是按其自身的文档位置访问。循环仅包含元素属于当前被循环文档的区域；共享监听器位于引擎副本运行的文档上，因此 iframe 会循环其自身的区域。

信任说明：与 `gestures` 相同。任何同源脚本都可以添加、移除或重命名区域；校验器仅拒绝错误结构（非 `Map` 的 `records`、格式错误的记录）并重建状态。

## `interaction-lock`

手势运行期间持有的页面级光标与文本选择锁（§13.7，X24）。在页面上的所有引擎副本之间进行引用计数，因此嵌套拖拽只会准确恢复页面一次。

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `count` | `number` | 是 | 引用计数；`0` 表示页面未锁定。 |
| `cursor` | `string \| null` | 是 | 当前应用的光标值，或 `null`。 |
| `saved` | `SavedInteractionStyles \| null` | 是 | 首次获取锁时捕获的页面值；未锁定时为 `null`。 |
| `owners` | `Map<string, InteractionLockRequest>` | 是 | 锁 id → 该锁当前请求的样式。 |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }`，使用与 `scroll-lock` 相同的 `SavedProperty` 类型。`InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`。

信任说明：与 `gestures` 相同。校验器会拒绝非 `Map` 的 `owners`、负数或非有限的 `count`，以及格式错误的 `saved`/请求记录，然后重建状态。

## `listeners`
顶层是一个 `WeakMap<Document, DocumentListeners>`（每个文档一个中心）。每个条目：

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | 是 | 用于 Escape 的冒泡阶段监听器。 |
| `pointerdown` | `ListenerHub` | 是 | 用于外部点击的捕获阶段监听器。 |
| `focusin` | `ListenerHub` | 可选（D8） | 捕获阶段监听器；为兼容旧副本而就地添加。 |
| `focusout` | `ListenerHub` | 可选（D8） | 捕获阶段监听器；为兼容旧副本而就地添加。 |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`。监听器在第一个订阅者到达时附加，并在最后一个订阅者移除时卸载。

## `modal-background`
顶层是一个 `WeakMap<Document, ModalBackgroundState>`，仅在 `document` 存在时延迟创建：

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | 是 | 活跃模态根集合的栈；栈顶条目定义当前活跃的非 inert 边界。 |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | 是 | 当前被标记为 `inert` + `aria-hidden="true"` 的 `document.body` 顶层同级元素及其原始 `{ inert: string \| null; ariaHidden: string \| null }` 值。 |

释放条目时将其从 `entries` 弹出并重新应用前一个栈顶条目，或者当 `entries` 变为空时恢复所有已保存的属性并删除该文档条目。
