# Agent Dialog Session Index / Metadata 设计

日期：2026-05-11  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-10-opensandbox-workspace-persistence-design.md`
- `docs/protocols/session-runtime.md`
- `docs/protocols/session-metadata.md`
- `docs/modules/agent-dialog/FLOWS.md`
- `docs/modules/control-plane/FLOWS.md`
- `docs/modules/web/FLOWS.md`

---

## 1. 背景

当前 `agent-dialog` 已经支持 session create / restore、transcript 持久化和 SSE replay。`RuntimeStateStore` 会把运行期状态写入 `<stateRoot>`，其中 `transcript-events.jsonl` 保存非 heartbeat 事件，`session.json` 保存当前 `agentDialogSessionId`、provider、workspacePath、stateRoot 和 defaults。

但当前恢复链路仍把“运行时 session id”和“项目历史会话”绑得太紧：

1. control-plane 在 sandbox 被重新创建时会把 `requestedSessionId` 置空，导致 `agent-dialog` 生成新的 `agentDialogSessionId`。
2. Web 预加载 transcript 时按当前 `agentDialogSessionId` 过滤事件，旧事件即使还在 `transcript-events.jsonl` 里也不会展示。
3. `.agent-state` 里没有轻量 session index，无法回答“这个项目最近有哪些会话”“默认恢复哪个会话”“哪个会话被归档或收藏”。
4. session title、lastSeenAt、summary 只能从聊天内容临时推断，刷新后缺少稳定状态。

Phase 4 需要把“项目级会话索引”和“当前运行时进程”解耦：运行时可以重启，sandbox 可以重建，但只要 `<workspacePath>/.agent-state` 仍然持久化，项目历史会话就应该能被稳定找回。

## 2. 目标

1. sandbox 重建或 `agent-dialog` 进程重启时，优先恢复 control-plane 已保存的旧 `agentDialogSessionId`。
2. `agent-dialog` 在 `<stateRoot>/session-metadata.json` 维护轻量 session index。
3. Web 可以查询最近会话，并在项目重新打开后默认恢复最近未归档会话。
4. metadata 记录 title、starred、archived、createdAt、updatedAt、lastSeenAt 和 transcript summary 最小字段。
5. transcript 预加载从 metadata index 找到目标 session，避免只依赖新建 session id。
6. 保持 OpenSandbox 边界：control-plane 仍只管理项目、sandbox 生命周期和 session 请求，不代理 transcript 或 metadata 内容。
7. 兼容现有单 session 行为；没有 metadata 文件时自动创建，不破坏已有 workspace。

## 3. 非目标

1. 第一版不扫描宿主机上的 Codex / Claude 原生历史。
2. 第一版不做跨项目全局搜索。
3. 第一版不做账号级、多租户级历史库。
4. 第一版不合并多个项目的 transcript。
5. 第一版不恢复已经丢失的 `<stateRoot>`；OpenSandbox 模式仍依赖 workspace volume 持久化。
6. 第一版不做复杂 title LLM 总结；优先使用首条用户消息或手动标题。
7. 第一版不把 control-plane 变成聊天历史数据库。

## 4. 推荐方案

第一版采用“两段式”推进：

```text
control-plane createOrGetSession
  -> 总是携带旧 agentDialogSessionId + restore_or_create
  -> agent-dialog SessionSupervisor.ensureSession
    -> 尝试从 <stateRoot>/session.json restore 当前运行时
    -> 写入 / 更新 <stateRoot>/session-metadata.json
      -> GET /v1/sessions
      -> GET /v1/sessions/:sessionId/metadata
      -> PATCH /v1/sessions/:sessionId/metadata
      -> transcript preload by selected session
        -> Web 最近会话入口 + 默认恢复最近未归档会话
```

选择这个方案的原因：

1. **先修恢复闭环**：sandbox 重建时继续传旧 `agentDialogSessionId`，能立刻解决“刷新后当前聊天看不到”的主要问题。
2. **metadata 留在 sandbox workspace**：聊天历史、附件和 workspace 事实放在同一个持久化边界内，符合 OpenSandbox MVP。
3. **control-plane 只保存指针**：Java 侧继续保存 `agentSessionId`、`agentDialogSessionId` 和 sandbox binding，不读取或解析 transcript。
4. **Web 不绕过 agent-dialog**：浏览器 API 仍直连 sandbox 内 `agent-dialog`，权限和 runtime token 边界保持一致。

不采用的第一版方案：

1. **把聊天记录搬到 control-plane 数据库**：会扩大 Java 控制面职责，和 sandbox 内 Agent Dialog 边界冲突。
2. **只修 control-plane 旧 id 恢复**：能修当前问题，但无法支持最近会话、归档、标题和多 session 管理。
3. **完整全文索引**：超出当前 MVP，需要后续独立设计搜索、压缩和隐私边界。

## 5. 数据模型

`<stateRoot>/session-metadata.json`

```json
{
  "schemaVersion": 1,
  "projectId": "project_123",
  "workspacePath": "/workspace/projects/project_123",
  "sessions": [
    {
      "agentSessionId": "ags_123",
      "agentDialogSessionId": "adlg_123",
      "externalSessionId": "codex_session_123",
      "provider": "codex",
      "runnerMode": "codex_app_server",
      "title": "修改 README",
      "titleSource": "first_user_message",
      "starred": false,
      "archived": false,
      "createdAt": "2026-05-11T12:00:00.000Z",
      "updatedAt": "2026-05-11T12:02:00.000Z",
      "lastSeenAt": "2026-05-11T12:02:00.000Z",
      "summary": {
        "messageCount": 6,
        "lastMessageAt": "2026-05-11T12:01:50.000Z",
        "lastUserMessage": "把 README 末尾加一句话",
        "lastAssistantMessage": "已修改 README.md"
      }
    }
  ]
}
```

字段说明：

| 字段 | 说明 |
|---|---|
| `schemaVersion` | metadata 文件版本，第一版固定为 `1` |
| `projectId` | 所属项目 id，用于防止 stateRoot 被错误复用 |
| `workspacePath` | 当前 workspace 路径，仅作为展示和校验辅助 |
| `agentSessionId` | control-plane 视角的项目 agent session |
| `agentDialogSessionId` | agent-dialog 运行时和 transcript 过滤主键 |
| `externalSessionId` | Codex / Claude 原生 session id，可为空 |
| `title` | Web 展示标题 |
| `titleSource` | `first_user_message`、`manual`、`fallback` |
| `starred` | 用户收藏 |
| `archived` | 默认最近会话列表隐藏 |
| `summary` | transcript 摘要，不保存完整消息正文 |

## 6. API 设计

### 6.1 Session index

`GET /v1/sessions`

查询参数：

| 参数 | 默认 | 说明 |
|---|---:|---|
| `projectId` | 无 | 可选；传入时只返回该项目 session |
| `includeArchived` | `false` | 是否包含归档会话 |
| `limit` | `20` | 返回条数，最大 `100` |

响应：

```json
{
  "sessions": [
    {
      "agentSessionId": "ags_123",
      "agentDialogSessionId": "adlg_123",
      "provider": "codex",
      "runnerMode": "codex_app_server",
      "title": "修改 README",
      "starred": false,
      "archived": false,
      "createdAt": "2026-05-11T12:00:00.000Z",
      "updatedAt": "2026-05-11T12:02:00.000Z",
      "lastSeenAt": "2026-05-11T12:02:00.000Z",
      "summary": {
        "messageCount": 6,
        "lastMessageAt": "2026-05-11T12:01:50.000Z"
      }
    }
  ]
}
```

### 6.2 Read metadata

`GET /v1/sessions/:sessionId/metadata`

返回单个 session metadata。不存在时返回 `404 SESSION_NOT_FOUND`。

### 6.3 Update metadata

`PATCH /v1/sessions/:sessionId/metadata`

请求：

```json
{
  "title": "README 初始化",
  "starred": true,
  "archived": false
}
```

更新规则：

1. `title` 为空字符串时拒绝，避免 UI 出现不可点击空标题。
2. 手动更新 title 后 `titleSource=manual`。
3. `starred` 和 `archived` 只影响 metadata，不影响 transcript 文件。
4. `updatedAt` 和 `lastSeenAt` 由服务端写入。

## 7. 恢复策略

### 7.1 control-plane

`ProjectServiceImpl.createOrGetSession` 不再因为 `sandboxRecreated=true` 丢弃旧 `agentDialogSessionId`。只要 Java 数据库里已有 session id，就传给 `agent-dialog`：

```text
requestedSessionId = session.getAgentDialogSessionId()
restorePolicy = requestedSessionId == null ? "create" : "restore_or_create"
```

如果 `<stateRoot>/session.json` 不存在或不匹配，`agent-dialog` 可以创建新 session，但必须把新 session 写入 metadata index。

### 7.2 agent-dialog

`SessionSupervisor.ensureSession` 的优先级：

1. 内存中已有 requested session：直接返回。
2. `restore_or_create` 且 `session.json` 匹配：恢复 `DialogProcess`。
3. metadata index 有同 project 的最近未归档 session：返回候选信息供 Web 展示，不自动偷换 requested id。
4. 创建新 session，并写入 metadata index。

### 7.3 Web

Web 默认行为：

1. 进入项目时仍调用 control-plane 创建 / 恢复 runtime session。
2. session ready 后调用 `GET /v1/sessions?projectId=...&limit=20`。
3. 默认展示当前 session；如果有历史 session，提供最近会话入口。
4. 用户切换历史 session 时，Web 使用目标 `agentDialogSessionId` 读取 metadata 和 transcript。

## 8. Title 和 Summary 策略

第一版不调用 LLM 生成标题，避免额外成本和网关依赖。

标题优先级：

1. 手动标题：`titleSource=manual`。
2. 第一条用户消息前 24 个中文字符或 48 个英文字符：`titleSource=first_user_message`。
3. fallback：`新会话 YYYY-MM-DD HH:mm`。

summary 最小字段来自 transcript 事件：

1. `messageCount`：用户消息和 assistant 消息计数。
2. `lastMessageAt`：最后一条非 heartbeat 事件时间。
3. `lastUserMessage`：最近用户消息摘要，最多 120 字符。
4. `lastAssistantMessage`：最近 assistant 文本摘要，最多 120 字符。

## 9. 安全与边界

1. metadata API 仍需要沿用当前 session runtime token 策略。
2. API 不允许客户端传入任意 stateRoot。
3. session list 只读当前 `agent-dialog` 进程可访问的 stateRoot。
4. Web 不展示 `.agent-state` 内部路径。
5. metadata 文件损坏时保留原文件为 `.corrupt.<timestamp>`，重新创建空 index，并返回可诊断错误日志。

## 10. 验收标准

1. 创建会话并发送消息后，`session-metadata.json` 出现对应 session。
2. 重启 `agent-dialog` 后，旧 `agentDialogSessionId` 可以 restore，Web 能预加载旧 transcript。
3. control-plane 认为 sandbox recreated 时，仍优先传旧 `agentDialogSessionId`。
4. Web 文件刷新、浏览器刷新或 Vite 热更新后，不因为新 session id 过滤掉旧 transcript。
5. Web 可以看到最近会话标题、lastSeenAt、starred 和 archived 状态。
6. metadata 文件不存在时自动创建；损坏时不会阻断当前 session 创建。
