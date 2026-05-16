# Agent Runtime 轻量能力对齐实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按 yepanywhere 的轻量方式补齐 `provider` / `session` / `process` 三层运行时事实，避免 Claude/Codex 在当前环境中凭空推断“被禁止使用某能力”。

**Architecture:** 不新增统一 `Runtime Capability Model`，也不实现细粒度 capability detector。`agent-dialog` 继续作为运行时事实的汇聚点，只下发 provider 静态信息、session 运行时状态和 process 运行时状态；`web` 只展示这些真实事实，不构建额外的能力矩阵。

**Tech Stack:** `agent-dialog`（TypeScript / Node.js）、`web`（React / Vite）、项目级 transcript / session state、现有 SSE 协议。

---

日期：2026-05-10  
状态：执行中（session 运行时事实已落地，待补 provider 静态事实与提交收口）  
关联设计：
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`

## 1. 范围与原则

本计划只做下面三件事：

1. 对齐 yepanywhere 风格的 provider 静态能力；
2. 对齐 session 级运行时事实；
3. 对齐 process / workspace 级运行时事实。

本计划明确不做：

1. 不做 `gh` / `curl` / `WebSearch` 的统一探测器；
2. 不做 `RuntimeCapabilities` 大对象；
3. 不做“工具逐项可用性矩阵”；
4. 不把 provider 的保守判断改成复杂的策略系统。

## 2. yepanywhere 对位表

在实施前先固定对位关系，后续代码和 UI 都按这张表落地：

| yepanywhere 现状 | 作用 | 本项目对应落点 |
|---|---|---|
| `/api/providers` + `ProviderInfo` | provider 静态能力、认证状态、模型列表 | `agent-dialog` provider 列表 / 项目创建页 provider 信息 |
| session metadata / `slashCommands` / `pendingInputRequest` / `contextUsage` | session 运行时事实 | `connected` / `session.state` / `status` |
| `/api/processes` + process details | process 运行时事实、sandbox policy、approval policy、model | 工作台顶部状态、运行信息、详情面板 |
| `supportedCommands()` | 动态 slash commands | provider -> session snapshot -> Web |
| provider usage reader | provider 真值上下文占用 | 左下角上下文百分比 |

## 3. 实施顺序

### Task 1：统一 provider 静态事实口径

**Files:**
- Modify: `apps/agent-dialog/src/providers/*`
- Modify: `apps/control-plane/*`（如果项目创建页依赖 provider 元数据）
- Modify: `apps/web/src/*provider*`
- Test: `apps/agent-dialog/tests/providers/*`

- [ ] **Step 1: 梳理当前 provider 输出字段**

检查 `codex` 与 `claude` provider 当前已经输出哪些字段，列出差异：

1. `installed`
2. `authenticated`
3. `enabled`
4. `models`
5. `supportsPermissionMode`
6. `supportsThinkingToggle`
7. `supportsSlashCommands`

预期结果：形成一份当前代码事实对照表，明确哪些字段已经有，哪些缺失或命名不一致。

- [ ] **Step 2: 对齐 `authenticated` 的定义**

把 `authenticated` 固定为粗粒度 provider 级状态：

1. `Claude`：CLI / SDK 环境可用即可视为 `authenticated=true`
2. `Codex`：app-server / SDK 环境可用即可视为 `authenticated=true`

预期结果：不再尝试把 `gh`、网络、WebSearch 状态混进 `authenticated`。

- [ ] **Step 3: 写测试覆盖 provider 静态事实**

Run:

```bash
pnpm --dir apps/agent-dialog test
```

Expected：

1. provider contract 测试通过；
2. `Claude` / `Codex` 输出字段集合一致；
3. `authenticated` 的断言与轻量方案一致。

- [ ] **Step 4: 提交这一小步**

```bash
git add apps/agent-dialog
git commit -m "refactor(agent-dialog): align provider static capability facts"
```

### Task 2：统一 session 运行时事实

**Files:**
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/sessions/replay-buffer.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`

- [x] **Step 1: 固定 session 首屏快照字段**

让 `connected` / `session.state` 至少稳定携带：

1. `processState`
2. `defaults.model`
3. `defaults.permissionMode`
4. `slashCommands`（如果 provider 支持）

预期结果：页面刷新或 agent-dialog 重启恢复后，Web 能重新拿到当前 session 的关键状态。

- [x] **Step 2: 固定 `status` 事件的运行时事实**

`status` 事件只承载轻量事实：

1. `model`
2. `permissionMode`
3. `slashCommands`
4. `processState`
5. `context`

不新增 `capabilities`、`gh`、`network.reachable` 这类字段。

- [x] **Step 3: 保证 provider 真值优先覆盖 UI fallback**

上下文百分比逻辑保持：

1. provider 有 usage 真值 -> 用真值；
2. provider 没有 usage -> Web 再走估算。

预期结果：Claude/Codex 在可提供 usage 时都优先展示真实上下文占用。

- [x] **Step 4: 运行测试**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
```

Expected：

1. session / reducer 测试全部通过；
2. 页面刷新后 session 状态可恢复；
3. 没有新的事件结构回归。

- [ ] **Step 5: 提交这一小步**

```bash
git add apps/agent-dialog apps/web
git commit -m "feat(runtime): align session fact streaming with yepanywhere style"
```

### Task 3：统一 process / workspace 运行时事实

**Files:**
- Modify: `apps/control-plane/*session*`
- Modify: `apps/web/src/components/*workspace*`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/web` 相关测试

- [ ] **Step 1: 梳理当前 process 层已有事实**

确认当前链路已有哪些字段：

1. `provider`
2. `runnerMode`
3. `sandboxPolicy`
4. `approvalPolicy`
5. `preview`
6. workspace 路径 / ready 状态

预期结果：只保留对用户有用的 process 事实，不在这一层补工具能力探测。

- [ ] **Step 2: 工作台展示收敛**

工作台只展示下面几类运行时信息：

1. 当前 provider / runner mode
2. 当前 session state
3. workspace 是否 ready
4. preview 是否可用
5. approval / permission 模式

不增加 “GitHub CLI: ready / network: partial” 这类矩阵展示。

- [ ] **Step 3: 验证 fakeSandbox / OpenSandbox 两种视角**

手工验证：

1. `fakeSandbox` 模式下能看到 workspace ready / 路径 / session state；
2. OpenSandbox 模式下仍按原来的 sandbox 生命周期工作；
3. Claude / Codex 共用同一套工作台状态展示逻辑。

- [ ] **Step 4: 提交这一小步**

```bash
git add apps/control-plane apps/web
git commit -m "refactor(workbench): align process facts with yepanywhere style"
```

### Task 4：provider 文案与行为收敛

**Files:**
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Test: `apps/agent-dialog/tests/providers/*`

- [ ] **Step 1: 清理“环境禁止使用”这类凭空推断**

provider 在没有真实错误依据时，不要生成：

1. “当前环境禁止联网”
2. “当前环境禁止 gh 命令”
3. “无法使用 WebSearch”

替代策略：

1. 只根据当前 session 已知事实回答；
2. 若需要执行命令，就实际执行；
3. 若执行失败，直接透出真实失败原因。

- [ ] **Step 2: 对齐 Claude / Codex 的表述口径**

当用户要求执行 `gh`、`curl`、搜索命令时：

1. 不先宣称“被禁止”；
2. 优先尝试命令或工具；
3. 失败时返回实际 stderr / provider error。

- [ ] **Step 3: 运行测试与手工验证**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

手工验证场景：

1. Claude 项目发送：

```text
gh search repos rust --language rust --sort stars --limit 5
```

2. Codex 项目发送同一条。

Expected：

1. 不再先出现“环境禁止”类误判；
2. 若命令失败，展示真实原因，如未安装、未认证、请求失败等。

- [ ] **Step 4: 提交这一小步**

```bash
git add apps/agent-dialog
git commit -m "fix(agent-dialog): avoid speculative capability denial"
```

### Task 5：文档与索引同步

**Files:**
- Modify: `README.md`
- Modify: `docs/INDEX.md`
- Modify: `docs/modules/agent-dialog/*`（如已有对应模块文档）
- Modify: `docs/modules/web/*`（如已有对应模块文档）

- [ ] **Step 1: 更新文档口径**

把所有仍然提到以下概念的文档改掉：

1. `Runtime Capability Model`
2. `capability detector`
3. `gh/network/WebSearch` 统一探测矩阵

统一替换成：

1. provider 静态能力
2. session 运行时事实
3. process 运行时事实

- [ ] **Step 2: 检查入口索引**

确认：

1. `README.md` 的文档入口仍有效；
2. `docs/INDEX.md` 的链接仍有效；
3. 文档标题与当前轻量方案一致。

- [ ] **Step 3: 提交文档**

```bash
git add README.md docs
git commit -m "docs(runtime): switch to lightweight capability alignment plan"
```

## 4. 用户可核验结果

完成本计划后，用户应能直接验证：

1. 项目创建或工作台中，provider 元数据口径一致；
2. Claude / Codex 都能稳定显示：
   - model
   - permission mode
   - slash commands
   - context usage
   - process state
3. 当用户让 agent 执行 `gh` 或联网命令时，不再先被“环境禁止”这种推断拦住；
4. 工作台看到的是轻量真实运行时事实，而不是复杂能力矩阵。

## 5. 完成标准

满足以下条件视为本计划完成：

1. 代码中不再存在新的统一 `Runtime Capability Model` 设计；
2. provider / session / process 三层事实已稳定下发并展示；
3. Claude / Codex 在同一环境下的行为和文案更一致；
4. 上下文百分比继续优先使用 provider 真值；
5. 文档、计划、README、索引口径全部切到轻量方案。
