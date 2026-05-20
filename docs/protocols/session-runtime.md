# Session Runtime 协议

## 作用

Session runtime 协议描述 Web 打开项目工作台时，`control-plane`、sandbox 内 `agent-dialog` 和 Web 如何协作创建或恢复 sandbox runtime 与 agent-dialog session。

## 当前事实来源

- Control-plane Web DTO：`apps/web/src/lib/api/control-plane-client.ts`
- Agent-dialog client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Agent-dialog session routes：`apps/agent-dialog/src/routes/session-routes.ts`
- Control-plane runtime controller：`apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`

## 主链路

```text
Web ProjectWorkspacePage
  -> control-plane POST /projects/{projectId}/runtime
    -> ensure sandbox
  -> Web receives ProjectRuntimeView
  -> agent-dialog POST /v1/sessions
  -> Web composes workspace session view
  -> Web directly calls agent-dialog browser API
```

`POST /projects/{projectId}/session` 短期作为兼容接口保留，但不再是工作台主链路。

## `ProjectRuntimeView` 关键字段

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `restoreConfigSync` | runtime config 恢复同步状态 |

## `ProjectSessionView` 关键字段

兼容接口仍返回 `ProjectSessionView`：

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `session` | control-plane agent session 与 agent-dialog session 信息 |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeDefaults` | 默认 model、permissionMode、thinkingEnabled |
| `availableModels` | 当前 agent-dialog session 可用模型 id 列表，兼容旧 Web 与旧 transcript |
| `availableModelOptions` | 当前 agent-dialog session 可用结构化模型选项，包含 id、label、provider、runnerMode |
| `capabilities` | interrupt、approval、reasoning、attachments、slash tools 能力 |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `browserLease` | 当前浏览器 client id 和是否接管旧连接 |

## Web 访问边界

- 项目列表、项目创建、sandbox runtime 创建/恢复、preview descriptor 走 `control-plane`。
- agent session 创建/恢复、消息、SSE、workspace 文件、transcript、approval、中断、权限模式切换、模型切换、runtime config 走 `agent-dialog`。
- `control-plane` 不代理 Web 运行期消息和 SSE。

## agent-dialog 运行期直连接口

工作台进入后，Web 直接访问 sandbox 内 `agent-dialog`：

- `POST /v1/sessions/:sessionId/messages`
- `GET /v1/sessions/:sessionId/events/stream`
- `POST /v1/sessions/:sessionId/interrupt`
- `POST /v1/sessions/:sessionId/approvals/:approvalId`
- `PUT /v1/sessions/:sessionId/mode`
- `PUT /v1/sessions/:sessionId/model`
- `GET /v1/sessions/:sessionId/queue`
- `DELETE /v1/sessions/:sessionId/queue/:runId`
- `GET /v1/sessions/:sessionId/transcript`
- `GET /v1/sessions/:sessionId/workspace/files`
- `GET /v1/sessions/:sessionId/workspace/files/read`
- `GET /v1/sessions/:sessionId/workspace/git/status`
- `GET /v1/sessions/:sessionId/workspace/changes`
- `GET /v1/sessions/:sessionId/runtime-configs`
- `PUT /v1/sessions/:sessionId/runtime-configs`
- `POST /v1/sessions/:sessionId/runtime-configs/sync`

## 权限模式语义（当前实现）

| permissionMode | 语义 |
|---|---|
| `default` | 默认谨慎模式，写入/执行类操作通常需要审批 |
| `acceptEdits` | 自动编辑模式，常见文件修改可直接通过 |
| `plan` | 计划优先模式，优先调研与方案生成，业务写入默认仍需审批 |
| `bypassPermissions` | 跳过大部分权限检查（仅保留必要交互） |

## 模型目录与切换语义（当前实现）

`agent-dialog` 是 session 默认模型和模型目录的运行时事实来源。创建或恢复 session 时，`SessionSupervisor` 从 gateway/provider registry 解析 `availableModelOptions`；如果 gateway 没有配置匹配 provider 与 runner mode 的模型，则回退到 provider 默认模型。`availableModels` 由结构化选项投影为字符串数组，仅用于兼容旧消费者。

`PUT /v1/sessions/:sessionId/model` 只接受当前 session 模型目录内的 id。切换成功后，`DialogProcess` 更新 runtime defaults、持久化 session record，并广播 `status`，payload 包含 `model`、`availableModels` 和 `availableModelOptions`。模型切换不影响已经排队或运行中的 provider turn；新默认模型从下一条消息开始生效。Web 底部模型按钮展示 `label`，当 `label` 与 `id` 不同时在弹出项中把 `id` 作为辅助信息展示。

## Chunked Transcript（当前实现）

`agent-dialog` 将非 heartbeat transcript 事件写入 workspace stateRoot 下的 chunk 化历史目录：

```text
.agent-state/
  history/
    index.json
    chunks/
      000001.jsonl
      000002.jsonl
```

`history/index.json` 记录当前 chunk、最新 seq 和每个 chunk 的 `fromSeq`、`toSeq`、`eventCount`、`byteSize`、`createdAt`、`updatedAt`。新 workspace 不再创建 `.agent-state/transcript-events.jsonl`。

`GET /v1/sessions/:sessionId/transcript` 支持分页参数：

| 参数 | 默认 | 说明 |
|---|---:|---|
| `direction` | `backward` | `backward` 读取更早历史，`forward` 读取更新事件 |
| `beforeSeq` | 无 | backward 模式下读取小于该 seq 的事件 |
| `afterSeq` | 无 | forward 模式下读取大于该 seq 的事件；未传 `direction` 但传了 `afterSeq` 时按 `forward` 处理 |
| `limit` | `80` | 最大 `200` |

响应包含：

```json
{
  "sessionId": "adlg_xxx",
  "events": [],
  "latestSeq": 2840,
  "hasMore": true,
  "page": {
    "fromSeq": 2761,
    "toSeq": 2840,
    "prevCursor": "beforeSeq=2761",
    "nextCursor": "afterSeq=2840",
    "hasMoreBefore": true,
    "hasMoreAfter": false
  }
}
```

Web 进入工作台时只请求最新一页 `direction=backward&limit=80`。消息列表向上滚动到顶部时使用 `beforeSeq` 加载更早历史；SSE 断线补洞只使用 `direction=forward&afterSeq=<latestSeq>` 读取新事件，不再循环加载完整历史。

## 修改规则

1. 改 `ProjectRuntimeView` 或兼容 `ProjectSessionView` 字段时，同步 Java DTO、Web `control-plane-client.ts`、页面/hook 和测试。
2. 改 `agent-dialog` browser API 路径时，同步 `agent-dialog-client.ts`、route 测试和本文档。
3. 改认证模式时，同步 `runtimeAccess`、fetch header、SSE query 参数和安全文档。
4. OpenSandbox 生命周期仍只能通过官方 JVM SDK 管理。
