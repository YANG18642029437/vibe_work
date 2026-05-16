# Core Flows

## 查询 Provider Catalog

### Goal

让 Web 获取 `codex`、`claude`、`fake` 的可用状态、模型目录和运行期能力，用于控件显隐、模型选择和 provider 创建选项。

### Trigger

`GET /v1/providers`

### Steps

1. `provider-routes.ts` 接收浏览器请求。
2. route 调用 `buildProviderCatalog`，并传入当前 gateway config。
3. `provider-catalog.ts` 枚举 provider metadata 和 capability。
4. 如果启用 LLM gateway，catalog 按 provider 与 runner mode 过滤 `VIBE_WORK_LLM_GATEWAY_MODELS_JSON`。
5. 如果未配置 gateway 模型，catalog 回退到 `resolveAvailableModelOptions` 的默认模型。
6. catalog 只返回布尔鉴权状态和 `statusMessage`，不返回 API key、token 或 gateway base URL。
7. Web 读取 catalog 后，在工作台中控制 thinking、interrupt、approval、attachments 等入口。

### Key Files

- `apps/agent-dialog/src/routes/provider-routes.ts`
- `apps/agent-dialog/src/providers/provider-catalog.ts`
- `apps/agent-dialog/src/providers/provider-registry.ts`
- `apps/web/src/hooks/use-agent-provider-catalog.ts`
- `apps/web/src/components/chat/agent-dialog-panel.tsx`

## 创建或恢复 session

### Goal

让 control-plane 在进入工作台时创建或恢复容器内 runtime session。

### Trigger

`POST /v1/sessions`

### Steps

1. `session-routes.ts` 使用 `createSessionSchema` 校验 `projectId`、`agentSessionId`、`provider`、`runnerMode`、`workspacePath`、`stateRoot` 和默认 runtime 配置。
2. 如果配置了内部 token，`assertInternalToken` 校验 control-plane 请求。
3. `SessionSupervisor.ensureSession` 优先复用进程内已有 `requestedSessionId`。
4. 当 `restorePolicy=restore_or_create` 时，supervisor 读取 `RuntimeStateStore.loadSession()`。
5. restore 成功则按持久化的 session record 创建 `DialogProcess`。
6. 创建或恢复时解析 `availableModelOptions`，并同步兼容字段 `availableModels`。
7. restore 失败则生成或使用 requested id 创建新的 `DialogProcess`。
8. `DialogProcess` 初始化 `.agent-state` 文件，并加载 pending approvals。
9. 返回 session snapshot。

### Key Files

- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/session-supervisor.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/sessions/runtime-state-store.ts`

## 发送消息到 provider

### Goal

Web 发送用户输入，agent-dialog 按当前 defaults 和单条 overrides 驱动 provider，并输出统一事件。

### Trigger

`POST /v1/sessions/:sessionId/messages`

### Steps

1. route 校验 `input.text`、可选 `attachments`、可选 overrides 和 client 信息。
2. `SessionSupervisor.requireProcess` 找到目标 `DialogProcess`。
3. `DialogProcess.queueMessage` 合并 defaults 与 overrides，生成 `messageId` 和 `runId`。
4. 写入 `history-inputs.json`。
5. 消息进入 `MessageQueue`，provider promise chain 串行执行。
6. `runProvider` 设置 `processState=running`，并把 workspace、state root、model、permission mode、thinking 等参数传给 provider。
7. provider 逐个 yield `AgentEvent`，`DialogProcess.appendEvent` 分配 seq、同步 approval、写 transcript、广播给 SSE subscriber。
8. provider 完成后根据 pending approval 状态切到 `waiting_approval` 或 `idle`。
9. 中断时返回 `turn.completed`，payload status 为 `interrupted`。

### Key Files

- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/providers/provider-adapter.ts`
- `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- `apps/agent-dialog/src/providers/claude-provider.ts`
- `apps/agent-dialog/src/providers/fake-provider.ts`

## 切换 permission mode

### Goal

让 Web 在 session 运行期间切换当前 permission mode，并通过后续 status/session state 反映到 UI。

### Trigger

`PUT /v1/sessions/:sessionId/mode`

### Steps

1. route 校验 `permissionMode` 只能是 `default`、`acceptEdits`、`plan`、`bypassPermissions`。
2. `SessionSupervisor.requireProcess` 找到目标 `DialogProcess`。
3. `DialogProcess.setPermissionMode` 更新 runtime defaults。
4. 返回当前 permission mode 和 mode version。
5. process 发出 `mode-change` 事件，并同步一条 `status`（兼容旧消费者）。

### Key Files

- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/components/chat/agent-dialog-panel.tsx`

## 切换默认模型

### Goal

让 Web 在 session 运行期间切换默认模型，并用于后续 provider turn。

### Trigger

`PUT /v1/sessions/:sessionId/model`

### Steps

1. route 校验 `model` 为非空字符串。
2. `SessionSupervisor.requireProcess` 找到目标 `DialogProcess`。
3. `DialogProcess.setModel` 校验目标模型必须存在于当前 session 的 `availableModels`。
4. 校验失败时返回 `MODEL_NOT_AVAILABLE`，runtime defaults 不变。
5. 校验成功后更新 runtime defaults，并写回 session record。
6. 返回当前 `model`。
7. process 发出 `status` 事件，payload 包含 `model`、`availableModels` 和 `availableModelOptions`，便于 Web 立即同步 UI。
8. 已运行或已排队的 turn 不被改写，新默认模型从下一条消息开始生效。

### Key Files

- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/components/chat/agent-dialog-panel.tsx`

## SSE subscribe、replay 和 takeover

### Goal

让 Web 可靠接收 connected、历史 replay 和后续 live event，并支持单项目浏览器接管。

### Trigger

`GET /v1/sessions/:sessionId/events/stream?browserClientId=<id>`

### Steps

1. route 读取 `Last-Event-ID` header 和 `browserClientId` query。
2. route hijack Fastify reply 并写 SSE headers。
3. `subscribeToProcess` 用新 subscriber 替换旧 subscriber。
4. 如果旧 subscriber 属于不同 browser client，旧连接收到 transient `browser.takeover` 后关闭。
5. 新 subscriber 先收到 transient `connected`，payload 包含 session snapshot 和 `latestSeq`。
6. `ReplayBuffer.replayAfter(lastEventId)` 发送历史事件。
7. 后续 `EventBus.broadcast` 发送 live event。
8. route 每 10 秒发送 transient `heartbeat`，heartbeat 不写入 transcript。

### Key Files

- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/session-subscription.ts`
- `apps/agent-dialog/src/sessions/replay-buffer.ts`
- `apps/agent-dialog/src/sessions/event-bus.ts`
- `apps/agent-dialog/src/events/sse-writer.ts`

## Workspace 文件列表和读取

### Goal

让 Web 文件面板直接从 sandbox 内 agent-dialog 读取 workspace 文件。

### Triggers

- `GET /v1/sessions/:sessionId/workspace/files`
- `GET /v1/sessions/:sessionId/workspace/files/read?path=<relativePath>`

### Steps

1. route 通过 session id 找到 `DialogProcess`。
2. 使用 `process.view.workspacePath` 作为 workspace root。
3. `listWorkspaceFiles` 从 root 遍历文件，默认最大深度 8、最大条目 1000。
4. hidden workspace path 被过滤。
5. `readWorkspaceFile` 解析相对路径，禁止路径逃逸和隐藏状态路径。
6. 默认最大读取 256 KiB，超出时返回 `truncated=true`。

### Key Files

- `apps/agent-dialog/src/workspace/workspace-files.ts`
- `apps/agent-dialog/src/workspace/workspace-path.ts`
- `apps/agent-dialog/tests/workspace-files.test.ts`

## Transcript 持久化与加载

### Goal

让 Web reload/reconnect 后可以先加载已持久化 transcript，再接 live SSE。

### Trigger

`GET /v1/sessions/:sessionId/transcript?afterSeq=<seq>&limit=<n>`

### Steps

1. `DialogProcess.appendEvent` 对非 heartbeat 事件调用 `RuntimeStateStore.appendTranscriptEvent`。
2. transcript 以 JSONL 写入 `transcript-events.jsonl`。
3. transcript route 调用 `DialogProcess.loadTranscript`。
4. `RuntimeStateStore.loadTranscript` 按 `afterSeq`、`sessionId` 和 `limit` 过滤，并返回 `events`、`latestSeq`、`hasMore`。

### Key Files

- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`

## Approval 最小闭环

### Goal

让 provider 可以发出 approval request，Web 可以 approve 或 deny，并让 process 状态恢复。

### Trigger

`POST /v1/sessions/:sessionId/approvals/:approvalId`

### Steps

1. provider 发出 `approval.requested`。
2. `DialogProcess.syncPendingApprovals` 将 approval 写入 pending map 和 `pending-approvals.json`。
3. process 状态切到 `waiting_approval`。
4. Web 调用 approval resolve route，body 包含 `decision`、可选 `comment` 和 client 信息。
5. `DialogProcess.resolveApproval` 删除 pending approval，发出 `approval.resolved`。
6. 若决策为 `approve_accept_edits`，process 会先切 mode 为 `acceptEdits` 并发出 `mode-change`。
7. 如果没有剩余 pending approval 且当前状态是 `waiting_approval`，状态切回 `idle`。

### Key Files

- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- `apps/agent-dialog/src/providers/fake-provider.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`

## Upload / Attachments

### Goal

让 Web 可以上传 session 级附件，并让 provider 通过安全路径读取附件。

### Trigger

- `POST /v1/sessions/:sessionId/uploads`
- `POST /v1/sessions/:sessionId/messages` with `input.attachments`

### Steps

1. Web 对当前 `agentDialogSessionId` 调用 `POST /v1/sessions/:sessionId/uploads`。
2. `agent-dialog` 使用 session 的 `stateRoot` 写入 `.agent-state/uploads/<uploadId>/<safeFileName>`。
3. upload API 返回 `UploadedFile[]`，不暴露宿主机路径。
4. Web 发送消息时把 `UploadedFile[]` 放入 `input.attachments`。
5. `DialogProcess` 入队前校验路径、大小和 sha256。
6. provider 收到已解析附件路径，并在 prompt 中看到附件摘要。

### Key Files

- `apps/agent-dialog/src/routes/upload-routes.ts`
- `apps/agent-dialog/src/uploads/upload-service.ts`
- `apps/agent-dialog/src/uploads/uploaded-file.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- `apps/agent-dialog/src/providers/claude-provider.ts`

## Workspace 观测

### Goal

让 Web 可以查看 AI 对 workspace 的最近文件变更和 git 状态。

### Trigger

- `GET /v1/sessions/:sessionId/workspace/git/status`
- `GET /v1/sessions/:sessionId/workspace/changes`
- provider 或 observer 发出 `file_changed`

### Steps

1. Web 调用 `/workspace/git/status` 读取 git repo 状态。
2. `agent-dialog` 使用受限 git 命令解析 porcelain 输出，并过滤隐藏路径。
3. provider 或 observer 发现文件变化时，`DialogProcess` 记录到 `WorkspaceObservationStore`。
4. `WorkspaceObservationStore` 写入 `<stateRoot>/workspace-observation.json`。
5. Web 可通过 `/workspace/changes` 恢复最近变更。

### Key Files

- `apps/agent-dialog/src/workspace/workspace-git-status.ts`
- `apps/agent-dialog/src/workspace/workspace-observation.ts`
- `apps/agent-dialog/src/workspace/workspace-ignore.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/routes/session-routes.ts`
