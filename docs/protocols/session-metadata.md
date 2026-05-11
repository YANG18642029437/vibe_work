# Session Metadata 协议

日期：2026-05-11  
状态：设计中，待实现

## 作用

Session Metadata 协议定义 `agent-dialog` 如何在 `<stateRoot>` 内维护项目级 session index，并让 Web 查询最近会话、读取 metadata、修改标题 / 收藏 / 归档状态。该协议用于解决项目重启、sandbox 重建或 `agent-dialog` 进程重启后，历史聊天记录无法按项目找回的问题。

## 边界

- `agent-dialog` 是 metadata 的生产端和读取端。
- Web 通过 sandbox 内 `agent-dialog` browser API 读取和修改 metadata。
- control-plane 只保存当前 `agentDialogSessionId` 指针，不代理 metadata 和 transcript。
- metadata 文件位于 `<workspacePath>/.agent-state/session-metadata.json`。
- 完整 transcript 仍由 `transcript-events.jsonl` 保存，metadata 只保存摘要和索引字段。

## 持久化文件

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

## API

### List sessions

`GET /v1/sessions`

查询参数：

| 参数 | 默认 | 说明 |
|---|---:|---|
| `projectId` | 无 | 可选；传入时只返回该项目 session |
| `includeArchived` | `false` | 是否包含归档 session |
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
      "titleSource": "first_user_message",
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

排序规则：

1. `starred=true` 的 session 排在普通 session 前。
2. 同一收藏状态下按 `lastSeenAt` 倒序。
3. 默认排除 `archived=true`。

### Read metadata

`GET /v1/sessions/:sessionId/metadata`

响应为单个 session metadata。不存在时返回：

```json
{
  "error": {
    "code": "SESSION_NOT_FOUND",
    "message": "session metadata not found"
  }
}
```

### Update metadata

`PATCH /v1/sessions/:sessionId/metadata`

请求：

```json
{
  "title": "README 初始化",
  "starred": true,
  "archived": false
}
```

响应：

```json
{
  "agentSessionId": "ags_123",
  "agentDialogSessionId": "adlg_123",
  "title": "README 初始化",
  "titleSource": "manual",
  "starred": true,
  "archived": false,
  "updatedAt": "2026-05-11T12:05:00.000Z",
  "lastSeenAt": "2026-05-11T12:05:00.000Z"
}
```

更新规则：

1. `title` 传入时必须是 trim 后非空字符串。
2. 手动修改标题后 `titleSource=manual`。
3. 未传入字段保持原值。
4. `updatedAt` 和 `lastSeenAt` 由服务端写入。

## 与 Transcript 的关系

- metadata 不保存完整对话内容。
- transcript 预加载仍读取 `transcript-events.jsonl`。
- Web 切换历史 session 时，使用目标 `agentDialogSessionId` 调用 `/transcript`。
- 如果 metadata 指向的 transcript 已不存在，Web 展示空 transcript 和“历史事件不可用”的错误状态。

## 错误

| 状态码 | code | 场景 |
|---:|---|---|
| 400 | `INVALID_SESSION_METADATA` | title 为空、limit 越界或请求体非法 |
| 401 | `UNAUTHORIZED` | runtime token 无效 |
| 404 | `SESSION_NOT_FOUND` | session metadata 不存在 |
| 500 | `SESSION_METADATA_FAILED` | metadata 文件读取或写入失败 |

## 兼容规则

1. 没有 `session-metadata.json` 时自动创建空 index。
2. 旧 `session.json` 可以作为当前 session metadata 的 bootstrap 来源。
3. metadata 文件损坏时保留原文件副本，重新创建空 index，不阻断新 session 创建。
4. 第一版不迁移或读取 Codex / Claude 原生历史目录。
