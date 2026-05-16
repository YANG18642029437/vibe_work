# Post-yepanywhere 工作台闭环设计

日期：2026-05-08  
承接文档：`docs/superpowers/specs/2026-05-08-yepanywhere-hard-cut-design.md`

## 1. 背景

当前项目已经完成 yepanywhere 语义硬切：`agent-dialog` 具备 server-owned process、单 session 串行入队、`connected -> replay -> live` SSE、浏览器接管、状态落盘和 Codex/Claude 最小真实 provider 链路。剩余缺口集中在“工作台能否像一个可用 runtime 一样闭环”：文件可见、预览可打开、服务重启可恢复、历史可合并、approval 可交互、浏览器访问具备最小凭证边界。

本次修订确认一个关键边界：workspace 文件读取属于运行期能力，由 sandbox 内的 `agent-dialog` 直接读取 `workspacePath`；`control-plane` 不再通过 OpenSandbox SDK 代理文件树和文件内容。这样 Web 对 runtime 的访问路径与消息、SSE、approval、transcript 保持一致。

## 2. 实现参照原则

代码实现阶段优先参照 yepanywhere 的同类 server/client 模块。凡是 yepanywhere 已经有成熟实现的能力，例如 session process、deferred queue、subscription/replay、provider adapter、approval、transcript merge、message input 与文件面板交互，应优先使用 yepanywhere 的实现方式、状态命名、事件语义和模块拆分，而不是重新发明一套相近但不兼容的设计。

允许在满足许可证和本项目目录边界的前提下复用 yepanywhere 的具体代码片段或实现结构；不能直接复用时，也要保持语义对齐，并只做为适配 `vibe_work` 的 Java control-plane、OpenSandbox sandbox 和容器内 `agent-dialog` 所必需的裁剪。裁剪时要写清差异，不把 yepanywhere 的 remote relay、移动端推送、多租户账号体系等非目标能力带进当前 MVP。

## 3. 目标

1. `agent-dialog` 提供 workspace 文件树与文件读取 API，fake runtime 读宿主机 workspace，OpenSandbox runtime 读容器内 workspace。
2. Web 中栏从占位升级为可刷新的文件树和文件预览，并直连 `agent-dialog` 文件 API。
3. `control-plane` 提供最小 preview descriptor，Web 右栏可以打开 sandbox 暴露的运行预览 URL。
4. `agent-dialog` 将 transcript 事件追加写入 `.agent-state`，重启后可恢复 session snapshot 与历史事件。
5. Web 在重连或刷新后通过 persisted transcript + live SSE 合并会话视图。
6. approval 从“只展示卡片”升级为最小 approve/deny API 与 Web 操作闭环。
7. runtime 浏览器 API 引入短期访问 token；消息、SSE、文件、approval、transcript 共用同一套浏览器 token。

## 4. 非目标

1. 不实现多项目同 sandbox；仍保持单项目单 sandbox、单项目单 session。
2. 不实现远程 relay、WebSocket secure tunnel、移动端推送、设备控制。
3. 不实现复杂账号、租户、RBAC、审计后台。
4. 不实现任意端口扫描。preview 第一版只使用配置端口或 agent-dialog 显式上报端口。
5. 不在 `control-plane` 为 OpenSandbox 手写 HTTP 文件、命令、端口调用。
6. 不把 provider key、OpenSandbox key 或内部 `AGENT_DIALOG_TOKEN` 下发到浏览器。
7. 不在第一版做文件写入、上传、删除、移动或 diff 视图；本轮只读。

## 5. 总体架构

```text
React Web 工作台
  -> control-plane 项目/session/preview API
      -> OpenSandbox JVM SDK
        -> Sandbox.getEndpoint() / getSignedEndpoint()
  -> agent-dialog runtime API（message/SSE/files/approval/transcript，带 runtime token）
      -> workspacePath: /workspace/projects/<projectId>
      -> RuntimeStateStore
        -> /workspace/.agent-state/session.json
        -> /workspace/.agent-state/transcript-events.jsonl
        -> /workspace/.agent-state/pending-approvals.json
      -> Codex app-server / Claude SDK
```

边界：

- `control-plane` 管项目、sandbox 生命周期、session 创建、preview descriptor、runtime token 下发。
- `agent-dialog` 管会话进程、消息队列、provider、SSE、workspace 文件读取、approval 和 transcript。
- Web 运行期能力直连 sandbox 暴露的 `agent-dialog` 浏览器 API。

## 6. Workspace 文件能力

### 6.1 Agent-dialog API

新增：

- `GET /v1/sessions/{sessionId}/workspace/files`
- `GET /v1/sessions/{sessionId}/workspace/files/read?path=<relativePath>`

`GET /workspace/files` 响应：

```json
{
  "sessionId": "adlg_x",
  "workspacePath": "/workspace/projects/project_x",
  "entries": [
    {
      "path": "src/App.tsx",
      "name": "App.tsx",
      "type": "file",
      "sizeBytes": 2048,
      "modifiedAt": "2026-05-08T09:30:00Z",
      "depth": 2
    }
  ],
  "refreshedAt": "2026-05-08T09:30:00Z"
}
```

`GET /workspace/files/read` 响应：

```json
{
  "path": "src/App.tsx",
  "content": "export function App() {}",
  "encoding": "utf-8",
  "truncated": false,
  "sizeBytes": 24
}
```

### 6.2 路径与大小规则

1. Web 只传相对 workspace 路径。
2. `agent-dialog` 使用 `path.resolve(workspacePath, relativePath)` 后确认结果仍在 `workspacePath` 内。
3. 拒绝 `..` 越界、绝对路径、Windows drive prefix、NUL 字符。
4. 默认读取文本文件，单文件最大返回 256 KiB；超出时 `truncated=true` 并返回前 256 KiB。
5. `node_modules`、`.git`、`.agent-state` 默认不展示和不读取；后续如需展示再加显式参数。
6. 文件枚举默认限制最大 1000 条、最大深度 8 层，避免大仓库拖垮 UI。

### 6.3 Agent-dialog 模块

新增 `apps/agent-dialog/src/workspace/`：

- `workspace-path.ts`：路径校验、隐藏目录过滤、相对路径转换。
- `workspace-files.ts`：`listWorkspaceFiles`、`readWorkspaceFile`。

route 层只解析参数和返回 JSON，不直接操作文件系统。

## 7. Web 文件面板

中栏从占位升级为三块：

1. 顶部：workspace path、刷新按钮、读取状态。
2. 文件树：按 `path` 构建树，目录可折叠，文件点击选中。
3. 文件预览：文本文件显示只读代码块；读取失败显示错误块；未选中时显示最近变更。

Web 从 `ProjectSessionView.sandbox.agentDialogPublicBaseUrl` 和 `session.agentDialogSessionId` 拼接 agent-dialog 文件 API。移动端继续使用现有 Tabs，把文件树和预览区分开显示。

## 8. Preview runtime

### 8.1 Control-plane API

新增：

- `GET /projects/{projectId}/preview`

响应：

```json
{
  "projectId": "project_x",
  "status": "ready",
  "port": 5173,
  "url": "http://127.0.0.1:49231",
  "source": "configured",
  "checkedAt": "2026-05-08T09:30:00Z",
  "message": null
}
```

`status` 取值：

- `not_configured`：没有 preview 端口来源。
- `starting`：sandbox ready，但 endpoint 暂不可用。
- `ready`：可打开。
- `failed`：获取 endpoint 失败。

端口来源优先级：

1. 项目 session 请求中的 `previewPort`（后续扩展）。
2. control-plane 配置 `VIBE_WORK_PREVIEW_PORT`。
3. agent-dialog 事件 `preview.available` 上报的端口（第二阶段）。

第一版不自动启动前端 dev server，只展示已暴露端口的 URL。OpenSandbox endpoint 获取继续通过官方 JVM SDK。

### 8.2 Web 预览面板

右栏从占位升级为：

- 顶部 URL bar、刷新、外部打开按钮。
- `ready` 时用 `iframe` 展示 URL。
- `not_configured/starting/failed` 显示明确状态。
- 用户点击刷新时调用 `GET /preview`，不刷新整页。

实现补充（2026-05-08）：

1. `GET /projects/{projectId}/preview` 已支持可选 `?port=` 参数。未传时使用 `VIBE_WORK_PREVIEW_PORT`。
2. 默认 `VIBE_WORK_PREVIEW_PORT=0`，因此会返回 `not_configured`，避免误把非运行端口当预览端口。
3. fake sandbox 下可通过 `?port=5173` 这类显式端口快速联调 Web 预览面板；OpenSandbox 下仍通过官方 JVM SDK `Sandbox.resumer().resume().getEndpoint(port)` 获取 endpoint。

## 9. Session 恢复与 transcript 合并

### 9.1 状态文件

`/workspace/.agent-state/` 新增：

```text
transcript-events.jsonl
pending-approvals.json
runtime-access.json
```

`transcript-events.jsonl` 每行一个完整 event envelope，不写入 `heartbeat`。写入顺序与 `seq` 一致。

### 9.2 Agent-dialog 恢复

`RuntimeStateStore` 增加读取能力：

- `loadSession()`
- `loadTranscript({ afterSeq, limit })`
- `loadPendingApprovals()`

`SessionSupervisor` 增加：

- `createSession(input)` 支持 `requestedSessionId`，用于 control-plane 要求恢复原 `agentDialogSessionId`。
- `restoreSession(input)` 从 `session.json` 重建 `DialogProcess`，保留 `externalSessionId` 和 defaults。
- `ensureSession(input)`：已有进程直接返回；没有进程但状态文件存在则恢复；都不存在则新建。

内部 `POST /v1/sessions` 请求体向后兼容新增：

```json
{
  "requestedSessionId": "adlg_existing",
  "restorePolicy": "restore_or_create"
}
```

### 9.3 Transcript API

新增：

- `GET /v1/sessions/{sessionId}/transcript?afterSeq=0&limit=500`

响应：

```json
{
  "sessionId": "adlg_x",
  "events": [],
  "latestSeq": 123,
  "hasMore": false
}
```

SSE 仍保持 `subscribe -> connected -> replay -> live`。当 replay buffer 没有覆盖 `Last-Event-ID` 之后的事件时，发送 `replay_gap`，Web 再拉 transcript 补齐。

## 10. Approval 最小闭环

### 10.1 API

新增：

- `POST /v1/sessions/{sessionId}/approvals/{approvalId}`

请求：

```json
{
  "decision": "approved",
  "comment": "允许修改 package.json",
  "client": {
    "browserClientId": "browser_x"
  }
}
```

响应：

```json
{
  "accepted": true,
  "approvalId": "appr_x",
  "decision": "approved"
}
```

`decision` 取值：`approved`、`denied`。

### 10.2 Process 行为

1. Provider 需要用户确认时产出 `approval.requested`。
2. `DialogProcess` 持久化 pending approval，并进入 `waiting_approval`。
3. Web 调 approval API 后，`DialogProcess` 产出 `approval.resolved`。
4. Provider 继续运行或按 denied 失败/跳过。
5. 服务重启后 pending approval 可从 `pending-approvals.json` 恢复并继续展示；第一版不承诺恢复正在等待的 provider syscall，只保证用户能看到并重新发起下一步。

Codex app-server 与 Claude SDK 的真实工具审批适配可以分 provider 逐步增强；第一阶段先在 fake provider 与标准事件模型上打通 API/UI/持久化。

## 11. Runtime access token

当前 `runtimeAccess.authMode=none` 改为可配置：

- 开发默认：`none`
- 启用安全：`bearer`

启用 `bearer` 时，`control-plane` 在 `ProjectSessionView.runtimeAccess` 返回：

```json
{
  "authMode": "bearer",
  "accessToken": "runtime_xxx",
  "expiresAt": "2026-05-08T09:45:00Z"
}
```

Token 设计：

1. 使用环境变量 `VIBE_WORK_RUNTIME_TOKEN_SECRET` 做 HMAC 签名。
2. payload 包含 `agentDialogSessionId`、`browserClientId`、`projectId`、`exp`。
3. 默认 TTL 15 分钟。
4. `fetch` 请求使用 `Authorization: Bearer <token>`。
5. `EventSource` 不能设置 header，SSE 使用 `?accessToken=<token>`；agent-dialog 不把 token 写入事件。
6. 内部 control-plane 到 agent-dialog 的 `AGENT_DIALOG_TOKEN` 仍保留，和浏览器 runtime token 分开。

## 12. 错误处理

1. 文件路径非法：`400 INVALID_FILE_PATH`。
2. 文件不存在：`404 FILE_NOT_FOUND`。
3. 文件过大：返回截断内容，不报错。
4. preview 未配置：`200 status=not_configured`。
5. agent-dialog session 丢失：control-plane 调用 `POST /v1/sessions` restore；restore 失败再返回 `409 SESSION_RESTORE_FAILED`。
6. approval 不存在：`404 APPROVAL_NOT_FOUND`。
7. runtime token 过期：`401 RUNTIME_TOKEN_EXPIRED`，Web 重新调用 `GET /projects/{projectId}/session` 获取新 token。

## 13. 测试与验收嵌入原则

不新增独立验收清单文档。每个实施关卡必须在执行计划内包含：

- 单元测试命令。
- typecheck/lint/build 命令。
- fake runtime smoke。
- 需要 OpenSandbox 或真实 provider 凭证的命令要标明环境变量和无法执行时的记录方式。

## 14. 分阶段顺序

1. 运行稳定性清零（先修复 SSE 反复重连、消息失败、会话中断，再进入功能扩展）。
2. Agent-dialog workspace 文件 API 与 Web 文件树。
3. Transcript 持久化、读取与 Web 合并。
4. Session restore。
5. Approval API 与 Web 操作。
6. Preview descriptor 与 Web iframe（后移，不阻塞对话闭环）。
7. Runtime access token（后置增强，开发阶段不阻塞功能验收）。
8. 汇总 smoke 脚本与 README 收口。

这个顺序优先保证“可连续对话 + 可恢复 + 可操作”的核心体验，再补预览与安全增强能力。
