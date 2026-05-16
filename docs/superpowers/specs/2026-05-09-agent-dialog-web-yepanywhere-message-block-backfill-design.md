# agent-dialog / web 按 yepanywhere 补齐消息块数据链路改造设计

日期：2026-05-09
状态：进行中（Phase A-B 已落地）
关联文档：
- `docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`
- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`
- `docs/research/2026-05-08-yepanywhere-server-client-mapping.md`

---

## 1. 背景与目标

当前 `apps/web` 已具备 yepanywhere 风格的多消息块渲染骨架（`user_prompt / assistant_text / thinking / tool_call / session_setup / system / unknown`），但 `apps/agent-dialog` 实际事件流仍以 `assistant.delta / assistant.message` 为主，导致：

1. `thinking` 常驻缺失；
2. `tool_call/tool_result` 无稳定数据；
3. `status` 里的模型/上下文/命令集信息不完整；
4. UI 看起来像“只显示最终回答”，而非 yepanywhere 的过程可视化工作台。

本设计目标是：**严格按 yepanywhere 的“事件驱动渲染”方式补齐数据链路**，不再单点 patch 某个展示效果。

---

## 2. yepanywhere 对齐原则

### 2.1 渲染层对齐原则

1. Web 不直接推断“过程”，只消费结构化事件。
2. 过程块（thinking/tool）优先按事件归并，不靠正则解析最终文本。
3. Assistant 连续事件按 turn 分组，形成时间线。
4. `unknown` 保留为兜底，便于联调新事件。

### 2.2 运行时对齐原则

1. Provider 层负责把上游 SDK/CLI 原始事件映射成统一事件（而不是把原始协议直接泄露给 web）。
2. Session/process 层负责状态汇总、重放、接管、队列和审批一致性。
3. 请求/响应格式优先延续 yepanywhere 的语义命名（session、turn、approval、queue、status）。

---

## 3. 当前现状与缺口（按消息块）

## 3.1 已补齐

1. `user_prompt`
   - 事件：`message.user`
   - 状态：已稳定
2. `assistant_text`
   - 事件：`assistant.delta` + `assistant.message`
   - 状态：已稳定
3. `session_setup`
   - 事件：`connected`（含 snapshot）
   - 状态：已稳定
4. `system`
   - 事件：`error`、`browser.takeover`
   - 状态：部分稳定（仅错误/接管场景）

## 3.2 未补齐/部分缺失

1. `thinking`
   - Web 依赖事件：`reasoning.delta`
   - 现状：agent-dialog 事件类型未声明该事件，provider 未发
2. `tool_call / tool_result`
   - Web 依赖事件：`tool.started`、`tool.output`
   - 现状：类型有定义，但 codex/claude/fake 主流程基本不发
3. 队列/上下文/命令信息
   - 事件：`deferred_queue_changed`、`status.context`、`status.availableModels`、`status.slashCommands`
   - 现状：仅部分 `status` 有值（如 interrupting/permissionMode）
4. 文件变化
   - 事件：`file_changed`
   - 现状：定义存在，实际未打通

---

## 4. 目标事件矩阵（实现后）

| Web 渲染块 | 必需事件 | 可选事件 | 说明 |
|---|---|---|---|
| user_prompt | `message.user` | - | 用户输入 |
| assistant_text | `assistant.delta` / `assistant.message` | - | 流式正文 |
| thinking | `reasoning.delta` | `reasoning.completed`（可选扩展） | 思考过程 |
| tool_call | `tool.started` | `tool.updated`（可选扩展） | 工具开始 |
| tool_result | `tool.output` | `tool.failed`（可选扩展） | 工具结果 |
| session_setup | `connected`/`session.state` | - | 会话快照 |
| system | `error`/`browser.takeover`/`replay_gap` | `status` 子类型 | 运行系统提示 |
| queue 提示 | `deferred_queue_changed` | - | 排队数量与内容 |

---

## 5. 请求响应与事件结构（按 yepanywhere 语义）

## 5.1 发送消息（已有，保持）

`POST /v1/sessions/{sessionId}/messages`

请求体（核心字段）：

```json
{
  "messageId": "optional",
  "deferred": false,
  "input": {
    "text": "你好",
    "attachments": []
  },
  "overrides": {
    "model": "gpt-5.5",
    "permissionMode": "acceptEdits",
    "thinkingEnabled": true
  },
  "client": {
    "browserClientId": "browser_xxx"
  }
}
```

响应体（核心字段）：

```json
{
  "accepted": true,
  "runId": "run_xxx",
  "queuedPosition": 0,
  "effective": {
    "model": "gpt-5.5",
    "permissionMode": "acceptEdits",
    "thinkingEnabled": true
  }
}
```

## 5.2 SSE 事件（新增补齐重点）

1. `reasoning.delta`

```json
{
  "seq": 101,
  "sessionId": "adlg_xxx",
  "runId": "run_xxx",
  "type": "reasoning.delta",
  "timestamp": "2026-05-09T10:00:00.000Z",
  "payload": {
    "blockId": "reasoning_run_xxx",
    "text": "正在分析项目结构..."
  }
}
```

2. `tool.started`

```json
{
  "type": "tool.started",
  "payload": {
    "toolCallId": "tool_1",
    "name": "exec_command",
    "input": { "cmd": "ls -la" }
  }
}
```

3. `tool.output`

```json
{
  "type": "tool.output",
  "payload": {
    "toolCallId": "tool_1",
    "name": "exec_command",
    "output": "README.md\napps\n..."
  }
}
```

4. `status`（统一快照）

```json
{
  "type": "status",
  "payload": {
    "processState": "running",
    "model": "gpt-5.5",
    "availableModels": ["gpt-5.5", "gpt-5.4", "gpt-5.4-mini"],
    "permissionMode": "acceptEdits",
    "slashCommands": ["/model", "/permission", "/help"],
    "context": {
      "usedTokens": 1200,
      "totalTokens": 8000,
      "remainingTokens": 6800,
      "remainingPercent": 85,
      "source": "provider"
    }
  }
}
```

---

## 6. 模块改造方案

## 6.1 `apps/agent-dialog` 改造点

### 6.1.1 事件类型补全

文件：`apps/agent-dialog/src/events/agent-event.ts`

1. 增加 `reasoning.delta` 事件类型；
2. 保持 `tool.started/tool.output/deferred_queue_changed/file_changed` 为第一类事件；
3. 不引入 provider 私有事件名到 web 层。

### 6.1.2 codex provider 事件映射补齐

文件：`apps/agent-dialog/src/providers/codex-app-server-provider.ts`

1. 从 app-server notification 中抽取 reasoning 类事件 -> `reasoning.delta`；
2. 抽取工具调用开始/完成 -> `tool.started` / `tool.output`；
3. 保留 `assistant.delta/message` 作为正文通道；
4. 出错时继续通过 `error` 通道统一抛出。

### 6.1.3 claude provider 事件映射补齐

文件：`apps/agent-dialog/src/providers/claude-provider.ts`

1. 抽取 `thinking` 相关流 -> `reasoning.delta`；
2. 抽取 tool use/result -> `tool.started/tool.output`；
3. 保持 `assistant.delta/message` 正文兼容。

### 6.1.4 process 层状态补齐

文件：`apps/agent-dialog/src/sessions/dialog-process.ts`

1. 入队/出队时发送 `deferred_queue_changed`；
2. 在 turn 生命周期关键点发送 `status` 快照（含 model/permission/context/slashCommands）；
3. 保持 `approval.requested/resolved` 与 `processState` 一致更新。

---

## 6.2 `apps/web` 改造点

### 6.2.1 reducer 侧

文件：`apps/web/src/lib/agent-events/event-reducer.ts`

1. 保持现有分支，重点校验新增事件 payload 的健壮性；
2. `reasoning.delta` 聚合逻辑保持 run 级 block；
3. `tool.started/tool.output` 与 `renderItems` 合并策略与 yepanywhere 一致（同 `toolCallId` 归并）。

### 6.2.2 渲染侧

文件：`apps/web/src/components/chat/message-list.tsx`

1. 继续以 `DisplayItem` 对齐 yep 风格；
2. `thinking/tool` 仅依赖结构化事件，不解析正文猜测；
3. `unknown` 保留，并支持折叠查看原始 payload（用于联调）。

---

## 7. 分阶段实施步骤

1. **Phase A（协议补齐）**
   - `agent-event.ts` 增加 `reasoning.delta`；
   - 补齐 provider -> 统一事件映射函数。
2. **Phase B（codex 链路）**
   - codex app-server 原始通知到 `reasoning/tool` 事件的完整映射；
   - 本地 fake sandbox 验证 thinking/tool 可见。
3. **Phase C（claude 链路）**
   - claude SDK 同步补齐；
   - 两 provider 输出事件语义一致。
4. **Phase D（状态与队列）**
   - `deferred_queue_changed`、`status.context` 等补齐；
   - UI 工具栏与上下文剩余量联动稳定。
5. **Phase E（回归）**
   - `apps/web` test/lint/build；
   - `apps/agent-dialog` test；
   - 端到端 smoke（创建项目 -> 发送消息 -> thinking/tool/system/status 展示完整）。

---

## 8. 验收标准

1. 发送普通问题时可看到：`user_prompt -> thinking -> assistant_text`。
2. 触发工具执行时可看到：`tool_call` 行及可展开 output。
3. 中断/接管/错误时有 system 提示，并与 processState 一致。
4. 不同 provider（codex/claude）在同一问题上渲染块类型一致（内容可不同）。
5. `unknown` 事件显著下降到仅用于新协议联调。

---

## 9. 非目标（本轮不做）

1. 不引入新的认证模型（沿用当前内部项目简化策略）。
2. 不在本轮引入多会话页（当前单项目唯一 session 约束保持）。
3. 不在本轮引入 preview 完整能力（继续按待办推进）。

---

## 10. 本次已落地（2026-05-09）

已完成：

1. `apps/agent-dialog/src/events/agent-event.ts`
   - 补齐 `reasoning.delta` 事件类型定义。
2. `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
   - 新增 codex app-server item 事件归一化：
     - `reasoning` -> `reasoning.delta`
     - `commandExecution/fileChange/mcpToolCall/webSearch/...` -> `tool.started` / `tool.output`
     - `fileChange` -> `file_changed`
   - 保留并兼容既有 `assistant.delta` / `assistant.message` 链路。
3. `apps/agent-dialog/src/providers/claude-provider.ts`
   - 新增 Claude stream 的 `thinking/tool` 提取并映射为：
     - `reasoning.delta`
     - `tool.started`
     - `tool.output`
4. `apps/agent-dialog/src/providers/fake-provider.ts`
   - 增加 thinking/tool 示例事件，便于本地无真实 provider 时联调 UI。
5. 测试补齐
   - `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
   - `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`
   - 新增 reasoning/tool 事件断言，确保归一化输出可回归验证。
