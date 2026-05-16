# Workspace Observability 协议

日期：2026-05-11  
状态：当前事实

## 作用

Workspace Observability 协议定义 Web 如何通过 `agent-dialog` 查看 AI 对 workspace 的文件变更。该协议只描述运行期观测，不负责 git commit、push、分支切换或 control-plane sandbox 生命周期。

## 当前边界

- `control-plane` 不代理 workspace observability。
- Web 在项目 session ready 后直连 sandbox 内 `agent-dialog`。
- 所有 API 返回 workspace 相对路径。
- `.git`、`.agent-state`、`node_modules` 和常见构建产物默认忽略。

## Git Status API

`GET /v1/sessions/:sessionId/workspace/git/status`

响应：

```json
{
  "sessionId": "adlg_123",
  "workspacePath": "/workspace/projects/project_1",
  "git": {
    "available": true,
    "isRepo": true,
    "branch": "main",
    "head": "abc1234",
    "clean": false
  },
  "files": [
    {
      "path": "src/App.tsx",
      "status": "modified",
      "staged": false,
      "unstaged": true
    }
  ],
  "refreshedAt": "2026-05-11T12:00:00.000Z"
}
```

`status` 允许值：

| 值 | 含义 |
|---|---|
| `modified` | 已修改 |
| `added` | 已新增到 index |
| `deleted` | 已删除 |
| `renamed` | 重命名 |
| `copied` | 复制 |
| `untracked` | 未跟踪 |
| `unknown` | 无法精确映射 |

当 git 不可用或 workspace 不是 git 仓库时，接口仍返回 200：

```json
{
  "sessionId": "adlg_123",
  "workspacePath": "/workspace/projects/project_1",
  "git": {
    "available": false,
    "isRepo": false,
    "branch": null,
    "head": null,
    "clean": true
  },
  "files": [],
  "observedChanges": [],
  "refreshedAt": "2026-05-11T12:00:00.000Z"
}
```

## Changed Files API

`GET /v1/sessions/:sessionId/workspace/changes`

响应：

```json
{
  "sessionId": "adlg_123",
  "workspacePath": "/workspace/projects/project_1",
  "changes": [
    {
      "path": "src/App.tsx",
      "changeType": "updated",
      "source": "git_status",
      "gitStatus": "modified",
      "firstSeenAt": "2026-05-11T12:00:00.000Z",
      "lastSeenAt": "2026-05-11T12:00:05.000Z"
    }
  ],
  "refreshedAt": "2026-05-11T12:00:05.000Z"
}
```

字段说明：

| 字段 | 含义 |
|---|---|
| `path` | workspace 相对路径 |
| `changeType` | `created`、`updated`、`deleted` |
| `source` | `provider`、`observer`、`git_status` |
| `gitStatus` | 可选 git 状态 |
| `firstSeenAt` | 第一次观察到该路径变化的时间 |
| `lastSeenAt` | 最近一次观察到该路径变化的时间 |

## `file_changed` 事件

SSE 仍使用现有 `file_changed` 类型。payload：

```ts
interface FileChangedPayload {
  path: string;
  changeType: "created" | "updated" | "deleted";
  source?: "provider" | "observer" | "git_status";
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
}
```

兼容规则：

1. 只包含 `path` 的旧事件仍按 `updated` 处理。
2. Web 不依赖 `source` 才能展示基础变更。
3. 同一路径多次变化时，Web 和 `agent-dialog` 都应去重后保留最近状态。

## 错误

| 状态码 | code | 场景 |
|---:|---|---|
| 404 | `SESSION_NOT_FOUND` | session 不存在 |
| 400 | `INVALID_FILE_PATH` | 内部解析发现非法路径 |
| 500 | `WORKSPACE_GIT_STATUS_FAILED` | git status 非预期失败 |
| 500 | `WORKSPACE_OBSERVATION_FAILED` | observation cache 非预期失败 |

git 不存在、workspace 不是 git repo、changed files cache 缺失，都不作为错误返回。

## 安全规则

1. 客户端不能传入 git 参数。
2. API 不返回宿主机真实路径以外的敏感信息，文件路径统一为 workspace 相对路径。
3. `.agent-state` 不进入 git status 过滤后的文件列表和 changed files。
4. API 需要限制返回条数，第一版 changed files 默认最多 50 条。
