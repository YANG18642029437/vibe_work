# yepanywhere 权限模式对齐实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `vibe_work` 中补齐 yepanywhere 风格的权限模式闭环，让 `default / acceptEdits / plan / bypassPermissions` 成为 `agent-dialog` 的 process 级运行时状态，并由 `web` + SSE 直接驱动运行时切换。

**Architecture:** 以 `agent-dialog` 为权限模式真值来源：`DialogProcess` 持有 `permissionMode + modeVersion`，`control-plane` 只负责创建/恢复 session 与返回连接信息，`web` 通过独立 ModeSelector、runtime API 与 SSE 的 `connected / status / mode-change` 同步状态。工具审批统一由 `agent-dialog` 裁决，而不是让 Claude/Codex 各自实现一套权限逻辑。

**Tech Stack:** `apps/agent-dialog`（Fastify + TypeScript）、`apps/control-plane`（Spring Boot + Java 21）、`apps/web`（React + Vite + shadcn/ui）、SSE transcript/replay、项目级 runtime state。

---

日期：2026-05-10  
状态：执行中  
关联设计：
- `docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`

## 1. 当前代码事实

开始前先明确当前仓库已经具备的骨架，避免重复设计：

1. `apps/agent-dialog/src/routes/session-routes.ts`
   - 已有 `POST /v1/sessions`
   - 已有 `PUT /v1/sessions/:sessionId/mode`
   - 已支持四种 mode 枚举
2. `apps/agent-dialog/src/sessions/dialog-process.ts`
   - 已持有 `defaults.permissionMode`
   - 已持有 `modeVersion`
   - `setPermissionMode()` 已能返回 `{ permissionMode, modeVersion }`
3. `apps/web/src/components/chat/agent-dialog-panel.tsx`
   - 已有权限模式 `Select`
   - 当前逻辑仍集中在单文件里，尚未拆出 yepanywhere 风格的模式组件与工具栏
4. `apps/web/src/lib/api/agent-dialog-client.ts`
   - 已有 `setAgentPermissionMode()`
   - 已直接调用 `PUT /v1/sessions/:sessionId/mode`
5. `apps/agent-dialog` / `apps/web`（2026-05-10 新增）
   - 已补 `PUT /v1/sessions/:sessionId/model`
   - Web 模型切换已改为直连 `agent-dialog` runtime API，不经 `control-plane`

因此，本计划是“补齐闭环”，不是从零实现。

## 2. 实施总顺序

1. 先把 `agent-dialog` 的 process mode 状态与事件补齐。
2. 再拆 `web` 的 ModeSelector 与工具栏，接好 runtime API 与 SSE 同步。
3. 最后补 `approve_accept_edits` 联动与回归测试。

---

### Task 1：补齐 `agent-dialog` 的 process mode 事件闭环

**Files:**
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/sessions/session-subscription.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`
- Test: `apps/agent-dialog/tests/session-subscription.test.ts`

- [x] **Step 1: 让 `connected` 事件补齐 mode 快照**

在 `session-subscription` 初次推送或重连回放时，确保 `connected` 事件至少包含：

```json
{
  "eventType": "connected",
  "snapshot": {
    "processState": "idle",
    "defaults": {
      "model": "gpt-5.5",
      "permissionMode": "acceptEdits",
      "thinkingEnabled": true
    },
    "modeVersion": 1
  }
}
```

预期结果：

1. 页面刷新后前端能恢复当前 mode；
2. 不需要等下一条 `status` 才知道当前权限模式。

- [x] **Step 2: 新增显式 `mode-change` 事件**

当前 `setPermissionMode()` 只写入 `status`。按 yepanywhere 设计，补一个显式事件：

```ts
createEvent({
  sessionId: this.view.agentDialogSessionId,
  type: "mode-change",
  payload: {
    permissionMode: this.defaults.permissionMode,
    modeVersion: this.modeVersion,
    processState: this.processState,
  },
})
```

预期结果：

1. 多浏览器标签页可只监听 `mode-change` 做精确同步；
2. 模式切换有独立事件语义，不依赖通用 `status`。

- [x] **Step 3: 保持 `status` 事件仍携带 mode**

不要删掉现有 `status.permissionMode`，而是保持两个层次：

1. `connected / mode-change` 负责“模式状态同步”
2. `status` 负责“运行时快照”

预期结果：

1. 老前端消费者不立刻坏掉；
2. 新前端能逐步切到 `mode-change`。

- [x] **Step 4: 为 `PUT /mode` 和初始 session 建立测试**

至少覆盖：

1. 创建 session 后返回 `permissionMode + modeVersion`
2. `PUT /mode` 后 modeVersion 自增
3. 切 mode 会写 transcript / replay / event stream

Run:

```bash
pnpm --dir apps/agent-dialog test -- dialog-process
pnpm --dir apps/agent-dialog test -- session-routes
pnpm --dir apps/agent-dialog test -- session-subscription
```

Expected：

1. 新增测试通过；
2. mode 切换在 replay 和实时订阅里都能看见。

- [ ] **Step 5: 提交这一小步**

```bash
git add apps/agent-dialog
git commit -m "feat(agent-dialog): add explicit permission mode stream events"
```

---

### Task 2：确认 Web 直连 `agent-dialog` runtime API

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: 固化运行时直连口径**

明确并保持以下调用边界：

```http
PUT /v1/sessions/{sessionId}/mode
Content-Type: application/json

{
  "permissionMode": "plan"
}
```

预期结果：

1. mode 切换不经过 `control-plane`
2. Web 直接命中 sandbox 内 `agent-dialog`
3. `control-plane` 不新增 `/session/mode` 中转接口

- [x] **Step 2: 补直连调用测试**

至少覆盖：

1. `setAgentPermissionMode()` 请求路径正确
2. 成功返回 `permissionMode + modeVersion`
3. 失败时错误可见，乐观更新不会把 UI 留在脏状态

Run:

```bash
pnpm --dir apps/web test -- agent-dialog-panel
pnpm --dir apps/web typecheck
```

Expected：

1. 前端运行时切换契约稳定；
2. 没有额外 Java 中转层。

- [ ] **Step 3: 提交这一小步**

```bash
git add apps/web
git commit -m "test(web): lock direct agent-dialog permission mode runtime API"
```

---

### Task 3：把 Web 单文件模式选择拆成 yepanywhere 风格结构

**Files:**
- Create: `apps/web/src/components/chat/mode-selector.tsx`
- Create: `apps/web/src/components/chat/message-input-toolbar.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.test.ts`

- [x] **Step 1: 抽出独立 `ModeSelector` 组件**

将当前 `agent-dialog-panel.tsx` 里这段内联 `Select` 抽成独立组件，保留四种模式：

```ts
type PermissionMode =
  | "default"
  | "acceptEdits"
  | "plan"
  | "bypassPermissions"
```

组件职责：

1. 只负责展示和选择
2. 接收 `mode`
3. 接收 `onModeChange`
4. 预留 `supportsPermissionMode`

第一版可以先保留桌面 dropdown，不必一次补 bottom sheet。

- [x] **Step 2: 抽出工具栏组件**

参照 yepanywhere 的 `MessageInputToolbar`，把底部按钮区从 `agent-dialog-panel.tsx` 中拆出：

1. ModeSelector
2. 附件按钮
3. thinking 按钮
4. 语音按钮
5. slash 命令按钮
6. 上下文百分比
7. send / stop 按钮

预期结果：

1. `agent-dialog-panel.tsx` 只保留状态编排；
2. 工具栏结构更接近 yepanywhere。

- [x] **Step 3: 让 reducer 支持 `mode-change`**

在 `event-types.ts` 增加：

```ts
"mode-change"
```

并在 reducer 中处理：

1. 比较 `modeVersion`
2. 只接受更新版本
3. 同步当前 `permissionMode`

同时保留对 `connected` / `status` 里 `permissionMode` 的兼容。

- [x] **Step 4: 让前端切 mode 走 `agent-dialog` runtime API**

将 `onPermissionModeChange` 改成：

1. 乐观更新本地 UI
2. 调 `PUT /v1/sessions/{sessionId}/mode`
3. 收到返回后以 `modeVersion` 确认
4. 若失败回退或 toast 报错

- [x] **Step 5: 补前端测试**

至少覆盖：

1. `connected` 恢复 mode
2. `mode-change` 覆盖旧值
3. 更小的 `modeVersion` 不应覆盖当前值
4. ModeSelector 点击后会触发切换回调

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
```

Expected：

1. 新增组件测试通过；
2. reducer 回归通过；
3. 页面仍能正常渲染。

- [ ] **Step 6: 提交这一小步**

```bash
git add apps/web
git commit -m "refactor(web): split permission mode selector and toolbar"
```

---

### Task 4：补齐 `approve_accept_edits` 审批联动

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`
- Modify: `apps/control-plane/control-plane-agent-dialog/src/main/java/com/vibework/controlplane/agentdialog/impl/HttpAgentDialogClient.java`（如审批也走 Java 转发）

- [x] **Step 1: 扩展审批接口枚举**

将当前审批决策从：

```ts
"approved" | "denied"
```

扩展为支持：

```ts
"approved" | "denied" | "approve_accept_edits"
```

服务端处理规则：

1. 当前审批视作 `approved`
2. 若为 `approve_accept_edits`，再调用 `setPermissionMode("acceptEdits")`

- [x] **Step 2: 在 transcript / SSE 中体现切换结果**

审批后如果 mode 改变，需要继续发：

1. `approval.resolved`
2. `mode-change`

这样别的浏览器标签页也能立即同步。

- [x] **Step 3: 在前端审批 UI 增加“批准并改为自动编辑”**

如果当前 mode 为 `default` 或 `plan`，审批面板里新增一个显式按钮：

1. 文案：`批准并改为自动编辑`
2. 点击后发 `approve_accept_edits`

预期结果：

1. 当前审批通过
2. 底部模式按钮同步切到 `acceptEdits`

- [x] **Step 4: 补测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- session-routes
pnpm --dir apps/web test -- agent-dialog-panel
```

Expected：

1. 审批接口测试通过；
2. 前端审批联动测试通过。

- [ ] **Step 5: 提交这一小步**

```bash
git add apps/agent-dialog apps/web
git commit -m "feat(runtime): support approve-and-switch-to-accept-edits"
```

---

### Task 5：按 yupanywhere 语义把 `agent-dialog` 后端审批逻辑补齐

**Files:**
- Modify: `apps/agent-dialog/src/providers/provider-adapter.ts`
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Test: `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`
- Test: `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`

- [x] **Step 1: 定义统一的 mode -> tool approval 入口**

在 `DialogProcess` 或统一审批函数中显式分支：

1. `default`: 只读默认放行，写入/执行走审批
2. `acceptEdits`: 读 + 编辑类放行，其它审批
3. `plan`: 读放行，计划相关写入可放行，其它审批
4. `bypassPermissions`: 绝大多数直接放行，保留必要交互例外

这里不要把策略散在 Claude/Codex 各自 provider 里。

- [x] **Step 2: 统一只读工具和编辑工具分类**

至少把下面这类工具分类收敛成共享集合：

```ts
const READ_ONLY_TOOLS = [...]
const EDIT_TOOLS = [...]
const ALWAYS_INTERACTIVE_TOOLS = [...]
```

预期结果：

1. Claude 与 Codex 对同一 mode 行为一致；
2. 后续调规则只改一处。

- [x] **Step 3: 补齐 plan mode 的最小特殊规则**

第一阶段可以不用完全复制 yepanywhere 的 `.claude/plans/` 路径规则，但要保留两条最重要的语义：

1. 读默认放行
2. 写业务文件默认不自动通过

如果现有 `vibe_work` 已有计划目录约定，可在这里加路径白名单。

- [x] **Step 4: Provider contract 回归**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

Expected：

1. Claude / Codex provider contract 不退化；
2. mode 切换后工具审批行为变化可验证。

- [ ] **Step 5: 提交这一小步**

```bash
git add apps/agent-dialog
git commit -m "feat(agent-dialog): align permission mode approval semantics"
```

---

### Task 6：文档、索引和运行验收同步

**Files:**
- Modify: `README.md`
- Modify: `docs/INDEX.md`
- Modify: `docs/modules/agent-dialog/README.md`
- Modify: `docs/modules/web/README.md`
- Modify: `docs/protocols/README.md`
- Create: `docs/runbooks/permission-mode-smoke.md`

- [x] **Step 1: 补文档事实**

至少记录：

1. 四种 mode 语义
2. `PUT /session/mode`
3. `mode-change` SSE
4. `approve_accept_edits`

- [x] **Step 2: 增加 smoke runbook**

写一个手工验收清单，至少包含：

1. 创建 session 默认 mode 生效
2. 运行中切换 mode 生效
3. 刷新页面 mode 恢复
4. 审批后切到 `acceptEdits`
5. Claude / Codex 两种 provider 都能跑通

- [x] **Step 3: 最终回归**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am test
```

Expected：

1. 三端测试全部通过；
2. 文档入口可访问；
3. smoke 路径可执行。

- [x] **Step 4: 提交文档与收口**

```bash
git add README.md docs
git commit -m "docs(permission-mode): add implementation and smoke guide"
```

已完成：文档收口已包含在提交 `14c1f38`（`feat: align agent runtime UX and approval flow with yepanywhere`）中。

## 3. 用户可核验结果

本计划执行完成后，用户应能直接验证：

1. 工作台底部模式按钮与 yepanywhere 一致，包含四种 mode；
2. 切 mode 不需要发消息，立即生效；
3. 页面刷新或 agent-dialog 重启后，mode 能恢复；
4. 审批面板里可以“批准并改为自动编辑”；
5. Claude 和 Codex 共用同一套权限模式语义；
6. `plan` 模式下 agent 能调研，但不会默认直接改业务文件。

## 4. 完成标准

满足以下条件视为本计划完成：

1. `agent-dialog` 成为 permission mode 的唯一真值来源；
2. `web` 拆出独立 ModeSelector / Toolbar，并接好 runtime API 与 SSE 同步；
3. `approve_accept_edits` 可用；
4. Claude / Codex 工具审批逻辑对齐；
5. 文档和 smoke runbook 已同步。
