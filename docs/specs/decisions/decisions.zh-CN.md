# 决策登记表

对 `plans/README.md` 中决策关口的答复。此处记录的决策对实现及其测试具有约束力：先在此处修改，再修改代码。若某项决策与 `specs/ui-engine-spec.md` 中的技术规范相冲突，仍以技术规范为准。

| 编号 | 决策 | 日期 | 备注 |
| --- | --- | --- | --- |
| D1 | 按原文接受规范 §8 中的 E2–E14 行 | 2026-11-23 | 标记为“建议”的每一行均视为已定案，因此 plan 01 实现并测试 E10–E13，plan 02 测试 E8–E9。 |
| D2 | 引擎从不对 Esc 或外部点击调用 `preventDefault` 或 `stopPropagation` | 2026-11-23 | 仅调用 `onDismiss`。两个关闭监听器均保持 `passive: true`；被关闭的事件保持 `defaultPrevented === false`。**一个刻意例外（D36，plan 15）：** 内部 F6 区域协调器仅在真正移动焦点时对 F6/Shift+F6 调用 `preventDefault`（§14.6）。 |
| D3 | 带有 `outsidePress: false` 的 `modal` 层：停止遍历，不要跳过 | 2026-11-23 | modal 总是终止外部点击遍历，因此下层永远不会收到该点击。 |
| D4 | 父层已释放但子层忽略了 `parent-dismissed` | 2026-11-23 | 子层保持注册状态，其父层被重新指定为已释放层的父层（当父层为根层时为 `null`），且 `devWarn` 对每个子层报告一次。 |
| D5 | E10 清理 `element` 已断开连接的层 | 2026-11-23 | 处理方式与 `release()` 完全一致：子层按从最深层到浅层的顺序收到 `parent-dismissed`。被清理的层自身不会收到 `onDismiss`；`devWarn` 报告一次。解析为 `null` 的元素源视为“尚未挂载”，不会被清理。 |
| D6 | 如何检测“内部” | 2026-11-23 | `event.composedPath()` 包含区域元素（`element` 加上 `inside` 加上后代区域）。这可处理 shadow DOM 和通过 portal 挂载的子元素。 |
| D7 | 任何输入之前的 `getModality()` | 2026-11-24 | `"keyboard"`：在用户使用指针设备前始终显示焦点环。 |
| D8 | 将 `focusin` / `focusout` 添加到页面监听器中心 | 2026-11-24 | 是。各使用一个捕获阶段监听器，均为 passive，作为可选字段添加到共享 `listeners` 条目中，以确保旧副本的 document 记录继续工作（§3 规则 2）。 |
| D9 | Tab-trap 可见性检查（P3：keydown 时无布局循环） | 2026-11-24 | 仅使用 DOM/属性检查查询可 Tab 聚焦的候选项；然后从两端向内检查实际可见性，并在第一个可见元素处停止。 |
| D16 | `outsidePress` 谓词返回 `false` | 2026-11-23 | 表示“此次点击不在我外部”：遍历在该层停止，下层保持打开。返回 `true` 则按默认行为关闭。 |
| D17 | `"virtual"` 模态规则 | 2026-11-24 | 同一任务中没有 `keydown`/`pointerdown` 的焦点移动视为 virtual。在输入处理器内部通过代码移动的焦点保留该输入的模态。已知限制：在 `await` 之后移动的焦点会被判定为 virtual。 |
| D18 | overlay 将引擎作为 peer 时的版本号 | 2026-11-24 | 用户发布引擎后，试点版以 overlay 预发布版的形式发布在 `next` 标签上；最终 semver 在发布该 overlay 版本时确定。试点分支本身永不发布（D23）。 |
| D22 | 调用 `activate()` 时焦点已在容器内 | 2026-11-24 | 保持焦点不变并跳过 `initialFocus`。 |
| D10 | Announcer 默认值（`clearAfterMs`、ARIA 属性） | 2026-11-24 | `aria-live` + `aria-atomic="true"`，不使用 `role`（`role="status"`/`"alert"` 在某些屏幕阅读器中会重复播报）。`clearAfterMs` 默认为**写入消息后 7000 ms**，与 Notice 的 `CLEAR_DELAY` 一致；Chrono 没有自动清除，延迟清除无害，因此单一默认值可同时满足两者。重复消息会清空区域并在下一帧重新写入（规范 §6），而不是采用 Notice 的 100 ms 批处理。 |
| D12 | 哪些包作为 1.0 清单的关口？ | 2026-11-24 | **仅 Overlay**（规范 §11 优先于 BRD §10.5）。迁移 omniselect 和 datagrid 保留在各自仓库的计划中；引擎已通过 peer dependencies 为它们做好准备。 |
| D13 | README 语言 | 2026-11-24 | **已解决（2026-11-24 变更）：** README 提供英文、越南语（`README_VI.md`）和简体中文（`README_CN.md`），由 `pnpm readme:check` 强制校验。英文文件为源文本；在两个译本同步更新前，对其的修改不算完成。`docs/api/` 和 `specs/` 下的文档保持英文。 |
| D14 | 浏览器支持声明（Q5） | 2026-11-24 | Baseline "widely available"；记录在 README 中，并由 plan 10 的 Playwright 矩阵验证。 |
| D15 | 由谁执行发布 | 2026-11-24 | 由用户触发发布工作流；Agent 永不运行 `npm publish` 或 `pnpm publish`，且永不存储令牌。 |
| D11 | `/position` 是否提供 `arrow`（以及 `size`/`hide`/`inline`/`autoPlacement`）？ | 2026-11-24 | 否。仅 overlay 使用 arrow 中间件；引擎返回 `rects` 和 `shift`，因此 overlay 据此自行计算箭头偏移。`size`、`hide`、`inline` 和 `autoPlacement` 未被消费方使用，因此不予纳入。范围：placement、offset、flip、shift 以及测量。 |
| D19 | `computePosition` 是否同步？ | 2026-11-24 | 是：测量 → 计算 → 返回，类似 `@floating-ui/dom` 的同步核心。`autoUpdate`（第 3 部分）是唯一长期存活的部分，保持按实例维护（D20）。 |
| D20 | `autoUpdate` 监听器是按实例还是页面全局？ | 2026-11-24 | **按实例**，类似 floating-ui：`/position` 是无页面全局状态的无状态工具（规范 §7），因此每个 `autoUpdate` 拥有自己的监听器和观察器，并在返回的清理函数中移除它们（P1/P4）。P2 的单监听器规则仅适用于内核监听器中心。 |
| D21 | 生成的 API 参考文档放在哪里？ | 2026-11-24 | `docs/api/` 由 `@microsoft/api-documenter` 从 API Extractor 模型生成并提交；它是 `docs/` 中唯一的内容，永不手工编辑。API 报告存放在 `etc/` 并提交以供评审。 |
| D24 | 内核行覆盖率阈值 | 2026-11-24 | beta.1 内核实测行覆盖率为 **89.88%**（不含子路径）。关口设为 **89%**，为常规重构留出少量空间；随测试补充逐步提高。分支覆盖率仅报告，不作为关口。 |
| D23 | 计划期间的版本号与发布 | 2026-11-24 | 版本号固定为 `1.0.0-beta.1`（plan 04-2），并在后续所有计划中保持不变。任何计划均不得升级版本、发布、打标签或推送。 |
| D25 | 既然内核已存在，“先构建原语，后抽离”如何适用 | 2026-11-24 | **混合模式（由用户决定）。** 现有内核与工具（layers、focus scopes、scroll lock、ids、announcer、`/pointer`、`/keyboard`、`/position`）从第一天起即为唯一真实来源；任何包都不得自行构建副本。仅全新的无状态 DOM 能力（drag session、caret rect、`DataTransfer` 读取、IME 组合输入守卫、activedescendant 导航等）先在包的 `src/dom/` 中构建，当第二个包需要相同语义时再移入引擎（规范原则 2）。 |
| D26 | 新的页面级协调状态存放在哪里（每页一个活跃拖拽、F6 焦点区域） | 2026-11-24 | **从一开始就作为内部状态放在引擎中（由用户决定）：** 在 `specs/protocol-v1.md` 中记录的增量 `StateName`，使 quill 和 datagrid 共享同一个协调器。在抽离前不冻结其公开 API；各包访问它的方式见 D36。 |
| D27 | 包中 `src/dom/` 的可见性 | 2026-11-24 | **严格私有（由用户决定）：** 永不出现在任何包的 `exports` 中，因此将其移入引擎属于内部重构，不会对包用户造成破坏性变更。 |
| D36 | 各包如何访问引擎内部协调器（D26） | 2026-11-24 | **专用子路径 `@zealakit/ui-engine/internal`（由用户决定）。** `./internal` 映射到精简目录 `src/internal-api/`，仅按白名单导出页面级协调器（gesture/drag 会话声明、F6 焦点区域）；私有目录 `src/internal/`（全局状态、监听器中心、校验器）保持不导出。所有导出均标记为 `@internal`，排除在根桶文件、README API 概览和 `docs/api` 之外，且不受 SemVer 约束：可在任何版本中变更。各包带完整类型导入，而非直接读取 `globalThis`。当某协调器在 2 个以上消费方中稳定后，移至公开子路径（例如 `/drag`、`/focus`）并从 `/internal` 移除。修订规范 §2.3 与 §9（Package 行）；由 `check-package` 强制检查（plan 15）。**修订（X23，2026-11-24）：** `/internal` 仅在引擎的 **minor** 版本中变更，绝不在 patch 版本中变更。导入 `/internal` 的包将 peer 声明为 `~<minor>`（beta 阶段为精确的 `1.0.0-beta.1`）；仅导入公开入口的包保持 `^1.0.0-beta.1`。消费方仓库通过 peer-range 检查强制执行（`_plans/00-foundation-3.md` 中的 G7）。 |
| D35 | 包中 `src/dom/` 代码的规则 | 2026-11-24 | **与引擎相同规则（已由用户确认）：** 零依赖、导入时不访问 `window`/`document`、符合 CSP 安全的 DOM（引擎 `check-source` 的禁用规则）、使用 `type` 别名、`create*` 返回幂等的 `Cleanup`、无页面全局状态（页面级需求通过引擎处理，D26/D36）、不导入框架、永不出现在 `exports` 中（D27）、TSDoc 加带编号标题的测试（已有对应引擎规则时用引擎编号，否则用包编号并在抽离时重命名），且 TSDoc 头部注明其 plan-14 候选 ID。 |
| D28 | quill 何时启动 | 2026-11-24 | **顺序启动，在 datagrid 之后（由用户决定）。** datagrid 为 keyboard、pointer/drag 和 clipboard 建立 `src/dom/` 模式；quill 复用这些模式，并作为第 2 个消费方触发它们向引擎的抽离。 |
| D32 | 抽离通用 `/drag` 子路径 | 2026-11-27 | **是。** `createDragSession`、`createAutoScroll`、`clampPoint`、`snapToStep`、`snapToGrid`、`getDropZone` 在 `@zealakit/ui-engine/drag` 下发布，同时公开重新导出 `claimGesture` / `acquireInteractionLock`（在 `1.0.0-beta.1` 期间保留在 `/internal` 中以维持 R1 向后兼容性）。 |
| D31 | 抽离引用计数的模态背景 inert 管理器（`createModalBackground`） | 2026-11-27 | **是。** `createModalBackground` 与增量 `v1` `"modal-background"` 状态（`WeakMap<Document, ModalBackgroundState>`）一起从根入口发布，在嵌套模态框之间将未豁免的 `body` 同级元素标记为 `inert` + `aria-hidden="true"`，同时保留 live region 和原有属性。 |
| D30 | 将 `createRegion` 和 `getOwningRegion` 提升至公开根入口（`EQ-32`） | 2026-11-27 | **是。** `createRegion`、`getOwningRegion`、`RegionHandle` 和 `RegionOptions` 直接从 `@zealakit/ui-engine` 根入口导出，并从 `@zealakit/ui-engine/internal` 移除（发布前不保留已弃用的别名）。 |
