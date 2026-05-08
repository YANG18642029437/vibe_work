# yepanywhere 语义硬切设计（agent-dialog + web + control-plane）

日期：2026-05-08  
分支：`codex/yepanywhere-core-mapping-20260508`

## 1. 目标与范围

本次改造采用“一次性硬切”策略，目标是将 `agent-dialog`、`web`、`control-plane` 的运行时语义对齐到 yepanywhere 的核心实现方式，同时保留本项目既定产品约束。

### 1.1 硬切目标

1. 对外 API 路径保持不变（`/projects/{projectId}/session` 等不改）。
2. 运行时链路一次性切到 yepanywhere 语义：
   - server-owned process
   - 单 session 持续入队
   - `subscribe -> connected -> replay -> live`
   - 会话默认配置 + 单条消息覆盖配置
3. Codex 仅保留 `codex_app_server`，不再支持 `codex_exec`。
4. 历史与运行态统一落盘到 `/workspace/.agent-state/`，为后续 workspace 持久化恢复做准备。

### 1.2 必须保留的现有约束

1. 单项目单 session（一个项目只有一个 session）。
2. 不做“全部会话页”（因为单项目单 session）。
3. 同一项目只允许一个浏览器工作台占用，新浏览器接管旧浏览器。
4. 当前阶段不做复杂鉴权，不设计 runtime token。

### 1.3 明确非目标

1. 不引入多项目同 sandbox。
2. 不引入多租户账号体系、远程 relay、移动端推送。
3. 不实现资源库/集成管理等非项目管理主线页面。
4. 不更改 control-plane 对外 URL 结构。

## 2. 统一运行时状态目录

状态根目录固定为：

```text
/workspace/.agent-state/
```

不再使用 `project_<id>` 子目录（每个 sandbox 仅承载一个项目）。

目录结构：

```text
/workspace/.agent-state/
  session.json
  runtime-defaults.json
  browser-lease.json
  process-state.json
  history-inputs.json
  transcript-index.json
  codex/
  claude/
  yep/
```

Provider/系统环境变量固定为：

- `CODEX_HOME=/workspace/.agent-state/codex`
- `CLAUDE_CONFIG_DIR=/workspace/.agent-state/claude`
- `YEP_ANYWHERE_DATA_DIR=/workspace/.agent-state/yep`

## 3. 协议硬切设计

## 3.1 control-plane 对外 session 响应（路径不变）

`POST /projects/{projectId}/session` 和 `GET /projects/{projectId}/session` 返回新增运行时结构：

```json
{
  "project": {
    "projectId": "project_x",
    "provider": "codex",
    "runnerMode": "codex_app_server"
  },
  "session": {
    "agentSessionId": "as_x",
    "agentDialogSessionId": "adlg_x",
    "externalSessionId": "thread_x",
    "sessionStatus": "ready"
  },
  "sandbox": {
    "workspacePath": "/workspace/projects/project_x",
    "agentDialogPublicBaseUrl": "http://127.0.0.1:8787"
  },
  "runtimeDefaults": {
    "model": "default",
    "permissionMode": "acceptEdits",
    "thinkingEnabled": true
  },
  "capabilities": {
    "supportsInterrupt": true,
    "supportsApproval": true,
    "supportsReasoning": true,
    "supportsAttachments": true,
    "supportsSlashTools": true
  }
}
```

## 3.2 control-plane -> agent-dialog 创建会话请求

内部 `POST /v1/sessions` 请求携带状态根目录与默认配置：

```json
{
  "projectId": "project_x",
  "agentSessionId": "as_x",
  "provider": "codex",
  "runnerMode": "codex_app_server",
  "workspacePath": "/workspace/projects/project_x",
  "stateRoot": "/workspace/.agent-state",
  "defaults": {
    "model": "default",
    "permissionMode": "acceptEdits",
    "thinkingEnabled": true
  },
  "externalSessionId": null
}
```

## 3.3 web -> agent-dialog 消息请求

`POST /v1/sessions/{sessionId}/messages`：

```json
{
  "messageId": "msg_x",
  "input": {
    "text": "请继续",
    "attachments": []
  },
  "overrides": {
    "model": "gpt-5.5",
    "permissionMode": "plan",
    "thinkingEnabled": true
  },
  "client": {
    "browserClientId": "browser_x"
  }
}
```

响应：

```json
{
  "accepted": true,
  "runId": "run_x",
  "queuedPosition": 0,
  "effective": {
    "model": "gpt-5.5",
    "permissionMode": "plan",
    "thinkingEnabled": true
  }
}
```

## 3.4 SSE 事件模型

统一事件 envelope：

```json
{
  "seq": 123,
  "timestamp": "2026-05-08T09:30:00Z",
  "sessionId": "adlg_x",
  "runId": "run_x",
  "type": "assistant.delta",
  "payload": {},
  "source": "live"
}
```

事件类型集合：

- `connected`
- `session.state`
- `turn.started`
- `message.user`
- `assistant.delta`
- `assistant.message`
- `reasoning.delta`
- `tool.started`
- `tool.output`
- `tool.completed`
- `approval.requested`
- `approval.resolved`
- `context.usage`
- `turn.completed`
- `error`
- `browser.takeover`

重连顺序强约束：

```text
subscribe -> connected(snapshot) -> replay(seq) -> live
```

## 4. Web 交互硬切设计

本次仅重构左侧 `Agent Dialog` 交互内核，中/右栏保持当前范围（文件树占位 + 预览占位）。

### 4.1 输入区布局

输入框下方工具条固定顺序：

1. 权限模式按钮（`default/acceptEdits/plan/bypassPermissions`）
2. 附件按钮
3. 历史输入按钮
4. 语音按钮（占位）
5. `/` 工具入口按钮
6. 右侧发送/中断按钮（运行中切换中断）

模型选择放在 `/` 工具面板内，不放顶栏。

### 4.2 输入行为

1. `Enter` 发送消息。
2. `Shift+Enter` 换行。
3. 会话默认值作为初始值。
4. 单条消息可覆盖 `model/permissionMode/thinkingEnabled`。
5. 发送后保留当前选择，不强制回默认。

### 4.3 消息可视块

1. 用户消息块（`message.user`）。
2. 助手流式块（`assistant.delta` 聚合）。
3. 思考块（`reasoning.delta`，可折叠）。
4. 工具块（按 `toolCallId` 聚合 `tool.started/output/completed`）。

### 4.4 运行态可视反馈

1. `turn.started` 到 `assistant.message/turn.completed` 期间显示“正在思考”。
2. `context.usage` 到达时显示剩余上下文；未到达显示 `unknown`。
3. 运行中主按钮切换成中断按钮并调用 `/interrupt`。
4. `approval.requested` 展示确认卡片并调用 approval API。
5. `browser.takeover` 到达后提示并禁用当前输入。

## 5. agent-dialog 内核硬切设计

### 5.1 Supervisor 边界

`SessionSupervisor` 只负责：

1. `sessionId -> DialogProcess` 映射。
2. process 创建/恢复/回收。
3. browser lease 接管。

不在 route 层处理 provider 协议细节。

### 5.2 Process 状态机

```text
idle -> running -> waiting_approval -> running -> idle
                             \-> failed
```

同一 session 严格串行 turn，后续消息进入 deferred queue。

### 5.3 恢复策略

1. 存在 `externalSessionId`：`thread/resume`。
2. 不存在：`thread/start`。
3. resume 失败：记录错误并回退新 thread，不新建 session id。

### 5.4 SSE 与接管

1. 连接先注册 live subscriber，再推 `connected + replay`。
2. 新浏览器连接同 session 时，旧连接收到 `browser.takeover` 并断开。
3. 浏览器断开不自动中断 provider turn（只影响观察者）。
4. Fastify SSE 路由必须 `reply.hijack()`，避免框架自动结束长连接。
5. 每 10 秒发送 `heartbeat` 事件，降低浏览器和代理层空闲断流导致的“重连中”。

## 6. 设计决策清单（已确认）

1. 采用“一次性硬切到 yepanywhere 语义”。
2. 对外 API 路径保持不变。
3. 单项目单 session，不做全部会话页。
4. 历史主存储走 sandbox 内 transcript/状态文件。
5. 状态目录固定 `/workspace/.agent-state/`，不加 `project_<id>` 子目录。
6. 配置生效策略：会话默认值 + 单条覆盖值。
7. provider 仅保留 `codex_app_server`（Codex）与 `claude_sdk`（Claude）。

## 7. F 关卡收口产物

### 7.1 端到端 smoke

新增脚本：

```text
examples/smoke-session-runtime.sh
```

覆盖链路：

1. `POST /projects` 创建项目
2. `POST /projects/{projectId}/session` 创建/恢复唯一 session
3. browser A 连接 `events/stream`
4. `POST /messages` 发消息
5. 使用 `Last-Event-ID` 重连并校验 replay
6. browser B 连接触发 `browser.takeover`
7. browser B 接管后继续发消息

### 7.2 最终验收和排查

最终验收与排查清单统一维护在：

```text
docs/handover/2026-05-08-yepanywhere-hard-cut-phase-f-handover.md
```

排查重点包含：

1. SSE“重连中”定位顺序（CORS -> SSE 响应头 -> provider 运行失败）。
2. 消息发送后立刻失败（provider 执行与 workspace 路径错配）。
3. replay 不生效（`Last-Event-ID`、buffer 容量、latest seq）。
