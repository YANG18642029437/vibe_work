# Session 运行期规格

## Purpose

描述 Web、control-plane 和 sandbox `agent-dialog` 的运行期引导、直连接口、权限模式、模型切换和 transcript 分页契约。

## 当前事实来源

- Control-plane Web DTO：`apps/web/src/lib/api/control-plane-client.ts`
- Agent-dialog client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Agent-dialog session routes：`apps/agent-dialog/src/routes/session-routes.ts`
- Control-plane runtime controller：`apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`

## Requirements

### Requirement: 运行期引导由 control-plane 负责
系统 MUST 让 Web 先通过 `control-plane` 创建或恢复项目运行期，再创建或恢复 `agent-dialog` session。

#### Scenario: Web 进入项目工作台
- **WHEN** Web 打开 `ProjectWorkspacePage`
- **THEN** Web MUST 调用 `POST /projects/{projectId}/runtime`
- **AND** `control-plane` MUST 确保 sandbox 运行期存在
- **AND** Web MUST 使用返回的运行期 endpoint 创建或恢复 `agent-dialog` session

### Requirement: Web 运行期流量绕过 control-plane
系统 MUST 让 Web 与 sandbox `agent-dialog` 直接传输 agent 运行期消息和流式事件。

#### Scenario: Web 发送用户消息
- **WHEN** Web 已有 active `agent-dialog` session id
- **THEN** Web MUST 调用 `POST /v1/sessions/:sessionId/messages`
- **AND** Web MUST 订阅 `GET /v1/sessions/:sessionId/events/stream`
- **AND** `control-plane` MUST NOT 代理 messages 或 SSE streams

### Requirement: 权限模式是 session 运行期状态
系统 MUST 将 permission mode 视为 `agent-dialog` session 设置。

#### Scenario: Web 切换 permission mode
- **WHEN** Web 调用 `PUT /v1/sessions/:sessionId/mode`
- **THEN** `agent-dialog` MUST 更新 session permission mode
- **AND** `agent-dialog` MUST 向 Web 广播更新后的 mode 状态

### Requirement: 模型选择只影响后续 turn
系统 MUST 将模型选择作为后续 provider turn 的默认值，不得修改已经排队或正在运行的 turn。

#### Scenario: Web 切换模型
- **WHEN** Web 调用 `PUT /v1/sessions/:sessionId/model`
- **THEN** `agent-dialog` MUST 只接受当前 session model catalog 中的 model id
- **AND** 选中的 model MUST 从下一条用户消息开始生效

### Requirement: transcript 分页加载
系统 MUST 以 chunk/page 方式持久化和读取 transcript event，Web 首次加载不得拉取完整历史。

#### Scenario: Web 打开工作台
- **WHEN** Web 进入工作台
- **THEN** Web MUST 使用有界 `limit` 请求最新 transcript page
- **AND** Web MUST NOT 在首次渲染时循环加载完整 transcript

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

## control-plane 接口

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST` | `/projects/{projectId}/runtime` | 工作台主引导接口，确保 sandbox runtime 存在并返回 `ProjectRuntimeView` |
| `POST` | `/projects/{projectId}/session` | 兼容接口，仍可返回 `ProjectSessionView` |

`ProjectRuntimeView` 关键字段：

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `restoreConfigSync` | runtime config 恢复/同步状态 |

## `agent-dialog` 浏览器接口

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST` | `/v1/sessions/:sessionId/messages` | 排队或启动 provider turn |
| `GET` | `/v1/sessions/:sessionId/events/stream` | 订阅 SSE 事件 |
| `POST` | `/v1/sessions/:sessionId/interrupt` | 中断 active run |
| `POST` | `/v1/sessions/:sessionId/approvals/:approvalId` | 处理 approval |
| `PUT` | `/v1/sessions/:sessionId/mode` | 切换 permission mode |
| `PUT` | `/v1/sessions/:sessionId/model` | 切换默认模型 |
| `GET` | `/v1/sessions/:sessionId/queue` | 读取 session queue |
| `DELETE` | `/v1/sessions/:sessionId/queue/:runId` | 取消 queued run |
| `GET` | `/v1/sessions/:sessionId/transcript` | 读取 transcript 分页 |
| `GET` | `/v1/sessions/:sessionId/runtime-configs` | 读取 runtime configs |
| `PUT` | `/v1/sessions/:sessionId/runtime-configs` | 更新 runtime configs |
| `POST` | `/v1/sessions/:sessionId/runtime-configs/sync` | 同步 runtime configs |

## Transcript 分页

`GET /v1/sessions/:sessionId/transcript` query：

| 参数 | 默认 | 语义 |
|---|---:|---|
| `direction` | `backward` | `backward` 读取更早历史；`forward` 读取更新事件 |
| `beforeSeq` | 无 | backward 模式下读取 seq 小于该值的 events |
| `afterSeq` | 无 | forward 模式下读取 seq 大于该值的 events |
| `limit` | `80` | 最大 `200` |

## 修改规则

1. 修改 `ProjectRuntimeView` 或兼容 `ProjectSessionView` 字段时，必须同步 Java DTO、Web `control-plane-client.ts`、页面/hook 消费方和测试。
2. 修改 `agent-dialog` browser API 路径时，必须同步 `agent-dialog-client.ts`、route tests 和本 spec。
3. 修改认证模式时，必须同步 `runtimeAccess`、fetch headers、SSE query parameters 和安全文档。
4. 修改 permission mode 或模型切换语义时，必须同步 agent-dialog、Web reducer/rendering、event payloads 和测试。
5. 修改 transcript 分页时，必须同步 transcript store、session routes、Web transcript loading 和 SSE gap-fill 逻辑。

## 相关测试

- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/agent-dialog/tests/session-subscription.test.ts`
- `apps/web/src/hooks/use-project-workspace-session.test.tsx`
- `apps/web/src/lib/agent-events/event-reducer.test.ts`
