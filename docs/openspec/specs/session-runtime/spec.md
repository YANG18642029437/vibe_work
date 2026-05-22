# Session Runtime Spec

## 作用

Session Runtime 规格描述 Web 打开项目工作台时，`control-plane`、sandbox 内 `agent-dialog` 和 Web 如何协作创建或恢复 sandbox runtime 与 agent-dialog session。

该能力的目标是让 `control-plane` 只负责项目、sandbox lifecycle、runtime endpoint 和受限浏览器访问凭证；Web 运行期消息、SSE、文件、transcript、approval、权限模式、模型切换和 runtime config 直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API。

## 当前事实来源

- Control-plane Web DTO：`apps/web/src/lib/api/control-plane-client.ts`
- Agent-dialog client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Agent-dialog session routes：`apps/agent-dialog/src/routes/session-routes.ts`
- Control-plane runtime controller：`apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`

## 需求

### 需求：Runtime 引导由 control-plane 负责

系统必须让 Web 先通过 `control-plane` 创建或恢复项目 runtime，再创建或恢复 `agent-dialog` session。

#### 场景：Web 进入项目工作台

- 当 Web 打开 `ProjectWorkspacePage`
- 则 Web 必须调用 `POST /projects/{projectId}/runtime`
- 并且 `control-plane` 必须确保 sandbox runtime 存在
- 并且 `control-plane` 必须返回 `ProjectRuntimeView`
- 并且 Web 必须基于返回的 runtime endpoint 创建或恢复 `agent-dialog` session。

### 需求：Web 运行期流量绕过 control-plane

系统必须让 Web 与 sandbox `agent-dialog` 直接传输 agent 运行期消息和流式事件。

#### 场景：Web 发送用户消息

- 当 Web 已有 active `agent-dialog` session id
- 则 Web 必须调用 `agent-dialog` 的 `POST /v1/sessions/:sessionId/messages`
- 并且 Web 必须订阅 `GET /v1/sessions/:sessionId/events/stream`
- 并且 `control-plane` 不得代理 message 或 SSE stream。

### 需求：兼容 session view 短期保留

系统必须短期保留 `POST /projects/{projectId}/session` 兼容接口，但工作台主链路必须使用 runtime bootstrap。

#### 场景：旧调用方请求 project session

- 当旧调用方使用 `POST /projects/{projectId}/session`
- 则 `control-plane` 可以返回 `ProjectSessionView`
- 但新的 Web 工作台流程应该使用 `POST /projects/{projectId}/runtime` 返回的 `ProjectRuntimeView`。

### 需求：Permission mode 是 runtime session 事实

系统必须把 permission mode 视为 `agent-dialog` session 设置。

#### 场景：Web 切换 permission mode

- 当 Web 调用 `PUT /v1/sessions/:sessionId/mode`
- 则 `agent-dialog` 必须更新 session permission mode
- 并且向 Web 广播更新后的 mode 状态。

### 需求：模型选择只影响后续 turn

系统必须把模型选择视为后续 provider turn 的默认值，而不是修改已经排队或正在运行的 turn。

#### 场景：Web 切换模型

- 当 Web 调用 `PUT /v1/sessions/:sessionId/model`
- 则 `agent-dialog` 只能接受当前 session 模型目录内的 model id
- 并且必须持久化更新后的默认模型
- 并且从下一条用户消息开始生效。

### 需求：Transcript 历史分页加载

系统必须以 chunk 方式持久化 transcript event，并允许 Web 按页加载 transcript 历史。

#### 场景：Web 进入工作台

- 当 Web 进入工作台
- 则 Web 必须使用 `direction=backward&limit=80` 请求最新页
- 并且 Web 首次加载时不得循环拉取完整历史 transcript。

#### 场景：SSE 重连需要补洞

- 当 Web 在 SSE 断线后重连
- 则 Web 必须使用 `direction=forward&afterSeq=<latestSeq>` 请求更新的 transcript events。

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

## Control-Plane API

### `POST /projects/{projectId}/runtime`

工作台主引导接口。该接口确保 sandbox runtime 存在，并返回 `ProjectRuntimeView`。

`ProjectRuntimeView` 关键字段：

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `restoreConfigSync` | runtime config 恢复/同步状态 |

### `POST /projects/{projectId}/session`

兼容接口。该接口仍可返回 `ProjectSessionView`，但不再是工作台主链路。

`ProjectSessionView` 关键字段：

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `session` | control-plane agent session 与 agent-dialog session 信息 |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeDefaults` | 默认 model、permissionMode、thinkingEnabled |
| `availableModels` | 从结构化模型选项投影出的字符串列表，用于兼容旧消费者 |
| `availableModelOptions` | 结构化模型选项，包含 id、label、provider、runnerMode |
| `capabilities` | interrupt、approval、reasoning、attachments、slash tools 能力标记 |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `browserLease` | 当前 browser client id 以及是否接管旧连接 |

## Agent-Dialog Browser API

工作台引导完成后，Web 直接调用 sandbox `agent-dialog`：

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST` | `/v1/sessions/:sessionId/messages` | 排队或启动 provider turn |
| `GET` | `/v1/sessions/:sessionId/events/stream` | 订阅 SSE events |
| `POST` | `/v1/sessions/:sessionId/interrupt` | 中断 active run |
| `POST` | `/v1/sessions/:sessionId/approvals/:approvalId` | 处理 approval |
| `PUT` | `/v1/sessions/:sessionId/mode` | 切换 permission mode |
| `PUT` | `/v1/sessions/:sessionId/model` | 切换默认模型 |
| `GET` | `/v1/sessions/:sessionId/queue` | 读取 session queue |
| `DELETE` | `/v1/sessions/:sessionId/queue/:runId` | 取消 queued run |
| `GET` | `/v1/sessions/:sessionId/transcript` | 读取 transcript page |
| `GET` | `/v1/sessions/:sessionId/workspace/files` | 列出 workspace files |
| `GET` | `/v1/sessions/:sessionId/workspace/files/read` | 读取 workspace file |
| `GET` | `/v1/sessions/:sessionId/workspace/git/status` | 读取 workspace git status |
| `GET` | `/v1/sessions/:sessionId/workspace/changes` | 读取 workspace changed files |
| `GET` | `/v1/sessions/:sessionId/runtime-configs` | 读取 runtime configs |
| `PUT` | `/v1/sessions/:sessionId/runtime-configs` | 更新 runtime configs |
| `POST` | `/v1/sessions/:sessionId/runtime-configs/sync` | 同步 runtime configs |

## 访问边界

- 项目列表、项目创建、sandbox runtime 创建/恢复和 preview descriptor 走 `control-plane`。
- Agent session 创建/恢复、消息、SSE、workspace files、transcript、approval、interrupt、permission mode、model switching 和 runtime config 走 `agent-dialog`。
- `control-plane` 不得代理 Web 运行期消息或 SSE。
- OpenSandbox 生命周期必须通过官方 JVM SDK 管理。

## Permission Modes

| permissionMode | 语义 |
|---|---|
| `default` | 默认谨慎模式，写入/执行类操作通常需要 approval |
| `acceptEdits` | 常见文件编辑可以自动通过 |
| `plan` | 计划优先模式，优先调研和设计，业务写入通常仍需 approval |
| `bypassPermissions` | 跳过大部分权限检查，但保留必要交互边界 |

## 模型目录与切换

`agent-dialog` 是 session 默认模型和模型目录的运行时事实来源。

创建或恢复 session 时，`SessionSupervisor` 从 gateway/provider registry 解析 `availableModelOptions`。如果没有配置匹配 provider 和 runner mode 的模型，则回退到 provider 默认模型。

`availableModels` 是 `availableModelOptions` 的字符串投影，用于兼容旧消费者。

`PUT /v1/sessions/:sessionId/model` 只接受当前 session 模型目录里的 id。切换成功后，`DialogProcess` 更新 runtime defaults，持久化 session record，并广播包含 `model`、`availableModels` 和 `availableModelOptions` 的 `status`。

## Chunked Transcript

`agent-dialog` 将非 heartbeat transcript events 写入 workspace state root：

```text
.agent-state/
  history/
    index.json
    chunks/
      000001.jsonl
      000002.jsonl
```

`history/index.json` 记录当前 chunk、latest seq，以及每个 chunk 的 `fromSeq`、`toSeq`、`eventCount`、`byteSize`、`createdAt` 和 `updatedAt`。新 workspace 不再创建 `.agent-state/transcript-events.jsonl`。

### `GET /v1/sessions/:sessionId/transcript`

Query：

| 参数 | 默认 | 语义 |
|---|---:|---|
| `direction` | `backward` | `backward` 读取更早历史；`forward` 读取更新 events |
| `beforeSeq` | 无 | backward 模式下读取 seq 小于该值的 events |
| `afterSeq` | 无 | forward 模式下读取 seq 大于该值的 events；如果省略 `direction` 但传入 `afterSeq`，按 `forward` 处理 |
| `limit` | `80` | 最大 `200` |

Response：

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

## 修改规则

1. 修改 `ProjectRuntimeView` 或兼容 `ProjectSessionView` 字段时，必须同步 Java DTO、Web `control-plane-client.ts`、页面/hook 消费方和测试。
2. 修改 `agent-dialog` browser API 路径时，必须同步 `agent-dialog-client.ts`、route tests 和本 spec。
3. 修改 auth mode 时，必须同步 `runtimeAccess`、fetch headers、SSE query parameters 和安全文档。
4. 修改 permission mode 语义时，必须同步 `agent-dialog`、Web reducer/rendering、event payloads 和测试。
5. 修改模型目录或切换语义时，必须同步 `SessionSupervisor`、`DialogProcess`、Web model selector 和测试。
6. 修改 transcript pagination 时，必须同步 transcript store、session routes、Web transcript loading 和 SSE gap-fill 逻辑。
7. OpenSandbox lifecycle 管理必须保持在官方 JVM SDK 边界内。
