# BRD — 重构 Zealakit Headless 生态与 @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. 文档信息与摘要

| 项目 | 内容 |
| --- | --- |
| 项目 | 围绕 `@zealakit/ui-engine` 重构 Zealakit Headless 生态 |
| 版本 | 2.0（取代 2026-11-23 的 BRD 1.1） |
| 范围 | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill（尚未初始化） |
| 依据 | 2026-11-23 对 `starup-projects` 中各仓库的直接调研 |

核心决策：将 `@zealakit/ui-engine` 构建为第 0 层，从 `overlay-core` 的代码中抽离而非从零编写。已复制的代码尚未经过验证，因此在实现时必须修改代码以符合技术规范（另行成文），而非相反。所有 `*-core` 都导入引擎；任何 core 都不得导入另一个 core。引擎先发布，各仓库随后按受控版本分批升级。

与 BRD 1.1 的主要区别：

- 拆分两个问题：横向依赖（可立即解决，无需引擎）与全页状态协调（必须依赖引擎）。
- 引擎分为两层：极小且稳定的有状态内核；通过子路径提供的无状态工具。
- 单例由 peerDependencies 加带版本的 `globalThis` 注册表共同保证，而不只依赖 peerDependencies。
- 内核必须在编写 quill 与 datagrid ↔ quill 桥接层之前就绪，而不是等所有包都完成后再抽离。

## 2. 背景与现状

每个 headless 包都是一个独立的 pnpm workspace 仓库，包含 `core` 以及 `react`、`vue`、`svelte`、`vanilla` 适配器。2026-11-23 的调研结果如下。

| 包 | 版本 | Core（TS 行数） | 横向依赖 | 备注 |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4,900 | 无 | 已包含 positioning、layer stack、dismissal、focus、scroll-lock、portal、events、animation。`overlay-core` 的 dependencies 中含有 `@floating-ui/dom`。 |
| omniselect | 1.0.0-beta.1 | \~2,500 | **有**：所有适配器都在 `dependencies` 中声明了 `overlay-*` | `omniselect-react` 将 overlay 的 `Placement` 类型重新导出到了公共 API。 |
| chrono | 1.0.0-beta.1 | \~21,000 | 有，但方式正确 | Popover 拆分为 `chrono-picker-*`，在 `peerDependencies` 中声明 overlay。这是可复制的标准模式。 |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16,000 | 无 | `datagrid-react` 自行实现了右键菜单，未注册到公共 layer stack。使用 rslib 构建，与其他仓库不同。 |
| notice | 1.0.0-beta.1 | \~3,600 | 无 | 拥有独立的 announcer、presence、animation、global-state。 |
| disclosure | 1.1.0 | \~1,000 (vanilla) | 无 | 没有 core 包；逻辑位于 vanilla 适配器中。 |
| pattern-input | 1.0.0-beta.1 | \~5,600 | 无 | 专用输入逻辑，与其他包重复较少。 |
| quill | — | — | — | `starup-projects` 中尚无仓库。 |

已确认的重复代码：

- `global-state.ts` 在 overlay、omniselect、notice 和 chrono 中完全一致，仅键的命名空间 `Symbol.for("@zealakit/<pkg>-core/v1/...")` 不同。
- Announcer：2 份（notice、chrono）。
- Animation / presence：4 份（overlay、notice、disclosure、omniselect）。
- Id 计数器：每个包各有一份。

`ui-engine` 进展：`starup-projects/ui-engine` 仓库已创建，包含从 `overlay-core` 复制的内核（layer、focus、events、lifecycle、scroll-lock、utils、types）。仍残留 3 个多余类型文件（`animation`、`positioner`、`positioning`），尚无测试，尚未验证干净构建，`package.json` 仍带有 `private: true`。

## 3. 需要解决的问题

存在四个不同的问题。只有 P2 真正必须依赖引擎。

| 编号 | 问题 | 后果 | 需要引擎？ |
| --- | --- | --- | --- |
| P1 | 横向依赖：omniselect 通过 `dependencies` 拉入 overlay，并将 overlay 的类型暴露到 API | 安装 omniselect 的用户会被拉入 overlay；改动 overlay 可能破坏 omniselect | 否。使用 `chrono-picker` 模式 |
| P2 | 全页状态分裂：由于命名空间不同，每个包各有自己的 layer stack、id、announcer | 嵌套 quill → datagrid → omniselect 时，Esc 和外部点击会关闭错误层级，焦点发生泄漏 | **是** |
| P3 | 重复代码（global-state、announcer、animation、id） | 修了一处 bug，忘了另外三处；各包行为出现偏差 | 建议 |
| P4 | 违背零依赖承诺：`overlay-core` 使用了 `@floating-ui/dom` | 与产品宣传相矛盾 | 是，如果引擎自行提供 positioning |

此外，每个包都是独立仓库，因此引擎变更后需要发布并在 6–7 个仓库中升级版本。这是运维障碍，而非技术缺陷（见第 10 节）。

## 4. 目标

业务目标：

1. **按需安装：** 用户只安装 `ui-engine` 和他们真正需要的包。没有任何包会拉入其他组件包。
2. **可组合：** 嵌套多个组件（datagrid 单元格中的 omniselect、quill 文档中的 datagrid）而不会发生快捷键、右键菜单或焦点冲突。这是 Zealakit 的竞争差异点。
3. **一致体验：** 所有包对键盘、鼠标、触摸和屏幕阅读器的响应一致。
4. **信守零依赖承诺**，确保用户运行时零额外依赖。

技术目标：

1. 每页唯一的协调运行时，即使同一页面安装了重复版本的引擎或混用多种框架。
2. 内核 API 小巧且极少变动；任何内核破坏性变更都应是罕见事件。
3. 每种共享行为仅保留一份实现。
4. 逐个迁移仓库，在没有主版本和迁移指南的情况下不破坏现有用户。

## 5. 目标架构与依赖规则

依赖只能从上层流向下层。各 core 导入引擎；引擎不包含也不感知任何 core。

&#91;embedded content: 目标架构 · 4 层，依赖仅向下流动\]

强制规则，由 lint 或 CI 检查：

1. `ui-engine` 不导入任何 `@zealakit/*` 包。
2. 一个 `*-core` 只能导入 `ui-engine`，不能导入其他 `*-core`。
3. 一个适配器只能依赖其自身的 core，加上作为 peer 的引擎。
4. 两个组件之间的交叉依赖只能存在于组合包中，且只能以 `peerDependencies` 形式声明。
5. 不得将其他包的类型重新导出到公共 API。共享类型（例如 `Placement`）放在引擎中。

## 6. ui-engine 范围

引擎分为两个稳定性承诺不同的层级。内核是包间协议，因此几乎不可变更。工具层允许更快演进。

| 模块 | 层级 | 入口 | 抽离来源 | 主要使用方 |
| --- | --- | --- | --- | --- |
| global-state（带版本注册表） | 内核 | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | 全部 |
| Layer stack & dismissal（Esc、外部点击、层级顺序） | 内核 | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope（限制、恢复、键盘/鼠标区分） | 内核 | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | 内核 | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, 对话框 |
| Id | 内核 | `@zealakit/ui-engine` | 所有包 | 全部 |
| Announcer (live region) | 内核 | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning（自研，替代 `@floating-ui/dom`） | 工具 | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, quill 工具栏 |
| Presence & animation | 工具 | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | 工具 | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | 工具 | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| 轻量 Store（subscribe/notify） | 工具 | `/store` | omniselect, chrono | 各 `*-core` |

1.0 范围：内核（global-state、layer stack、focus scope、scroll lock、id、announcer）加上 /pointer、/keyboard、/position。/presence 和 /store 属于 1.0 之后按需推进；因此 notice、disclosure 和 omniselect 将动画迁移到 /presence 仅在 /presence 发布后进行。

范围之外：

- CSS、颜色、排版：属于未来的样式层，尚未构建且尚无正式名称。
- 各包特有业务逻辑：datagrid 的网格导航、chrono 的拖拽引擎、pattern-input 的词法分析器。仅当有 2 个及以上包共享相同语义时才抽离。
- 与框架绑定的代码（hook、composable、rune）：属于适配器。
- overlay 的控制器（tooltip、context menu、popover）：仍保留在 `overlay-core` 中。

单例协议：所有全页状态均保存在 `Symbol.for("@zealakit/ui-engine/v<N>/<name>")` 键下。同属 `v<N>` 的两份引擎共享状态。当状态结构变更时递增 `N`；且只能随引擎主版本一同递增。

## 7. 各包变更

| 包 | 变更 | 版本级别 | 对用户是否破坏性？ |
| --- | --- | --- | --- |
| ui-engine（新） | 完善内核、编写测试、移除 `private`、先发布 `1.0.0-beta.1` 再发布 `1.0.0` | 1.0.0-beta.1 → 1.0.0 | 否（新包） |
| overlay | `overlay-core` 从引擎导入内核，通过 re-export 保留所有旧导出；将引擎声明为 peer；随后用 `/position` 替换 `@floating-ui/dom` | 1.x minor，移除旧导出时升 2.0 | 仅在升至 2.0 时 |
| omniselect | 将 popover 拆分为 `omniselect-popover-*`（`chrono-picker` 模式），overlay 移至 peer；移除 `Placement` re-export；core 使用引擎提供 id、announcer、presence、typeahead | 1.0.0（当前 beta）或 2.0 | **是**，需要迁移指南 |
| chrono | `chrono-core` 使用引擎提供 id、announcer、global-state；picker 保持现有模式 | minor | 否 |
| datagrid | 右键菜单与单元格编辑器注册到引擎的 layer stack 和 focus scope；将构建工具链统一为与其他仓库一致的方式（当前使用 rslib） | 1.0 之前 | 否（尚未稳定） |
| notice | 使用引擎的 announcer、presence、id、global-state；区域焦点和快捷键使用 focus scope | minor | 否 |
| disclosure | 动画使用 `/presence`；考虑拆分 `disclosure-core` 以保持结构一致 | minor | 否 |
| pattern-input | 仅使用引擎的 id 和 announcer | minor | 否 |
| quill（新） | 基于引擎从头构建；浮动工具栏使用 `/position`，菜单使用 layer stack | — | — |
| datagrid ↔ quill 编辑器桥接 | 组合包，peer：`datagrid-*` + `quill-*` + engine；隔离事件并同步 undo/redo | — | — |

## 8. 核心使用场景

**场景 1：按需安装。** 用户安装 `@zealakit/ui-engine`、`@zealakit/datagrid-react` 和 `@zealakit/omniselect-react`。`node_modules` 中不会出现任何 overlay 包。若需要 omniselect 的浮动下拉框，再额外安装 `omniselect-popover-react` 和 `overlay-react`。

**场景 2：三层嵌套 quill → datagrid → omniselect。** 用户通过桥接包在文档中插入表格，右键打开列菜单，再在单元格内打开 omniselect。三者均注册到同一个 layer stack 和 focus scope。

1. 第 1 次 Esc：关闭 omniselect 列表，焦点回到正在编辑的单元格。
2. 第 2 次 Esc：退出单元格编辑模式，焦点回到网格单元格。
3. 第 3 次 Esc：将光标返回表格紧随其后的 quill 文本中。
4. 点击 omniselect 外部但仍在表格内：仅关闭最顶层，不退出单元格编辑模式。
5. 在表格内右键打开 datagrid 的菜单，而非 quill 的菜单。

**场景 3：系统通知。** 新 toast 出现时，`/presence` 协调进入/退出动效，announcer 通过共享 live region 播报内容。用户当前的输入位置不会丢失。

**场景 4：混用框架或重复安装。** 页面同时存在 overlay-react 和 omniselect-vue（例如在微前端中），或 npm 因版本范围不一致安装了两个引擎版本。只要共享同一 `v<N>` 协议，两者仍通过 `globalThis` 注册表共享同一个 layer stack。

## 9. 非功能性需求

| 编号 | 需求 | 验证方式 |
| --- | --- | --- |
| NFR-1 | 零依赖：`ui-engine` 无 `dependencies` | CI 检查引擎和所有 `*-core` 的 `package.json` |
| NFR-2 | Tree-shake：`sideEffects: false`，每组工具为一个 subpath export | 仅导入 `/position` 进行打包测试，确认不拉入 focus 或 announcer |
| NFR-3 | 度量并跟踪内核及各 subpath 体积以发现异常增长；不因体积阻塞发布，优先保证低缺陷 | 参照 chrono 仓库模式的 `size-budgets.json`，在 CI 中运行 |
| NFR-4 | 框架无关：不导入 React、Vue、Svelte；可在 Tauri/Electron webview 中运行 | Lint 禁止导入；vanilla 示例在 webview 中运行 |
| NFR-5 | SSR 安全：导入时不触碰 `window`/`document` | 在无 DOM 的 Node 环境中测试导入 |
| NFR-6 | 性能：全局监听器（`keydown`、`pointerdown`）整页仅挂载一次，不按层挂载 | 迁移到引擎后现有 datagrid 基准测试不回退 |
| NFR-7 | 独立测试：内核每条规则均有基于 happy-dom 的单元测试；嵌套场景有真实浏览器 e2e | 从 `overlay-core/tests` 迁移测试；使用 Playwright 做 e2e（datagrid 已配置） |
| NFR-8 | 无障碍：遵循 WAI-ARIA APG 对 dialog、menu、listbox、grid 的模式 | 对场景 2 和 3 使用 VoiceOver 和 NVDA 进行人工验证 |

## 10. 版本控制、兼容性与迁移

原则：先发布引擎，后修改各仓库。尚未升级的仓库继续运行其已发布版本，因此现有用户在主动升级前不会受到影响。

1. **声明引擎：** 每个适配器和组合包都在 `peerDependencies`（范围 `^1`）和 `devDependencies` 中声明 `@zealakit/ui-engine`。不得将引擎打包进适配器。
2. **非破坏性迁移（minor）：** 包切换至使用引擎，同时通过 re-export 保留所有旧公共导出。旧导出标记 `@deprecated`，仅在下一个主版本移除。
3. **破坏性迁移（major）：** 移除横向依赖（omniselect → overlay）、移除暴露的类型或移除旧导出。每个主版本在 README 和 CHANGELOG 中提供迁移指南。
4. **新增 peer 也属于破坏性变更：** 用户必须自行安装引擎。若在 minor 中引入 peer，必须在运行时缺少引擎时给出清晰警告及安装说明。
5. **引擎 1.0.0-beta：** API 尚未锁定的阶段。先仅由 overlay 试用。当内核经受住 overlay、omniselect 和 datagrid 的验证后锁定 `1.0.0`。
6. **协议 `v<N>`：** 与包的 semver 分离。仅当共享状态结构变更时递增，且始终伴随引擎主版本。
7. **发布：** 使用 changesets 记录变更并同步版本，因为每个包都是独立仓库。

开发期间，消费方仓库可通过 `link:` 或 `pnpm link` 指向本地引擎。发布前必须恢复为已发布版本。

## 11. 实施路线图

与 BRD 1.1 的变化：内核最先完成，quill 与桥接层最后。路线图不设固定日期；每阶段仅在通过前一关口后启动。

&#91;embedded content: 路线图 · 5 个阶段，3 个控制关口\]

在 ui-engine 发布前暂停其他库的开发以避免上下文切换。发布后，恢复全部 headless UI 开发。移除横向依赖（omniselect → overlay）安排在阶段 2，因为提前执行会导致应用报错。

## 12. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 引擎膨胀成“上帝包” | 每次破坏性变更都迫使全生态升级主版本 | 拆分内核与工具；仅当 2 个以上包共享语义时才抽入引擎；1.0 前评审内核 API |
| `node_modules` 中出现重复引擎版本 | 两个 layer stack，Esc 关闭错误层级 | Peer `^1` 加上带版本的 `globalThis` 注册表（场景 4） |
| 拆分 omniselect 时破坏现有用户 | 缺少模块报错，丢失 `Placement` 类型 | 发布主版本或趁仍处于 beta 时完成；提供迁移指南；保留 deprecated re-export 一个版本 |
| 重写 positioning 替代 `@floating-ui/dom` 引发定位缺陷 | Popover 偏移、贴边翻转错误 | 放在内核之后；替换前在同一测试集上与 floating-ui 进行结果对比测试 |
| 分离仓库拖慢引擎与消费方的并行开发 | 需频繁发布和升级版本，容易出现版本偏差 | 保持 org 内独立仓库（已定案，不用 monorepo）；并行开发时使用 `pnpm link` |
| 重复实现间语义不一致（例如 4 份动画实现） | 合并后某个包的行为暗中改变 | 合并前为每份实现编写行为测试；逐包合并，不一次性合并 |
| 在内核稳定前编写 quill 和桥接层 | 多出一份后续需要合并的自定义 layer/focus | 关口限制：quill 仅在里程碑 G1（第 11 节）之后启动 |
| 单人人力面对多个仓库 | 周期拉长，中途易搁置 | 每个阶段停止时都具备独立价值；优先 overlay、omniselect、datagrid |

## 13. 验收标准

- [ ] 没有任何 `*-core` 或适配器在 `dependencies` 中包含其他组件包。交叉依赖仅存在于组合包中，且为 peer 形式。
- [ ] 在空白项目中安装 datagrid-react + omniselect-react：`node_modules` 中有且仅有一个 `@zealakit/ui-engine`，且没有任何 overlay 包。
- [ ] `ui-engine` 和所有 `*-core` 的 `dependencies` 为空（包括移除 `@floating-ui/dom`）。
- [ ] 各包中不再有 `global-state.ts` 或独立的 announcer 文件；所有全页状态键均位于 `@zealakit/ui-engine/v<N>` 命名空间下。
- [ ] 场景 2 的 E2e 在 Chromium、Firefox、WebKit 上通过：3 次 Esc 按正确顺序关闭，外部点击仅关闭最顶层，右键打开正确菜单。
- [ ] 场景 4 的 E2e 通过：同页上的 overlay-react 与 omniselect-vue 共享 layer stack。
- [ ] 每个入口的体积已度量并记录（不阻塞发布）；datagrid 基准测试无回退。
- [ ] 每个主版本都有迁移指南；minor 用户无需修改代码。

## 14. 设计决策

| 问题 | 备选方案 | 建议 |
| --- | --- | --- |
| 仓库组织方式 | zealakit org 下每个包独立仓库（已定案）。已否决 Monorepo | 保持独立仓库；引擎极简，通过 npm 共享。已定案 |
| Positioning | 保留 `@floating-ui/dom` / 在 `/position` 中自研 | 在 `/position` 中自研以保持零依赖；属于 1.0 范围，overlay 必须在引擎升至 1.0 前移除 `@floating-ui/dom`。已定案 |
| 拆分 omniselect | 新主版本 / 利用仍处于 `1.0.0-beta` | 在阶段 2、引擎发布后进行；若 omniselect 仍为 beta 则并入 1.0.0 |
| 内核与 subpath 体积预算 | 度量并跟踪；不因体积阻塞发布 | 干净构建后度量并记录到 README；质量与低缺陷优先于体积。已定案 |
| disclosure 是否有独立 core 包 | 将逻辑留在 vanilla / 拆分 `disclosure-core` | 拆分，使所有包保持相同结构 |
| 命名 | `ui-engine`（BRD）/ `client engine`（旧图） | 统一为 `@zealakit/ui-engine` |
| 构建工具链 | tsc（多数仓库）/ rslib（datagrid） | 统一一种方式，在升级各仓库时确定 |
| 模态框背景 inert | 放在 overlay / 放在引擎 | 保留在 overlay（内部引用计数），仅应用于 modal 层；当第二个包需要 modal 时再移入引擎。已定案 |
| 并行浮层（非模态） | 默认类似 modal / 允许逐项关闭行为 | 默认采用安全行为；开发者按需关闭层上的单个选项（modal、outsidePress、escapeKey）。详见技术规范第 4 节。已定案 |
| API 规范 | `type` 还是 `interface`；函数命名；id 前缀 | 使用 `type`，不用 `interface`；创建需释放资源的函数命名为 `create*`；id 带 `zealakit-` 前缀。详见技术规范。已定案 |
