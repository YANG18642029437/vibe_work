# Workspace Version Control Protocol

日期：2026-05-12

## 边界

- `control-plane` 保存项目级 remote URL、remote name、credentialRef 和加密后的 Git 凭证。
- `agent-dialog` 读取 sandbox workspace 内 `.git` 的实时状态，并提供 ensure、status、diff 和 log API。
- `web` 展示版本控制页、remote 表单和 diff2html 渲染结果。
- 数据库不保存当前 branch、HEAD、dirty 状态、push 结果或最后一次观察到的 Git 状态。
- `.agent-state/git-remote.json` 只保存 remote 元数据、credentialRef 和注入状态，不保存账号密码、PAT 或 SSH 私钥明文。
- commit、push、pull、branch、merge、rebase 和 conflict resolution 由用户发起 AI 任务完成，Web 不直接实现复杂 Git 客户端。

## Control-plane API

### `GET /projects/{projectId}/git/remote`

返回当前项目的安全 remote 配置视图。

```json
{
  "remoteUrl": "https://github.com/example/project.git",
  "remoteName": "origin",
  "credentialType": "pat",
  "credentialConfigured": true,
  "usernameHint": "octocat",
  "secretHint": "****abcd",
  "configuredAt": "2026-05-12T10:00:00Z"
}
```

### `PATCH /projects/{projectId}/git/remote`

写入 remote 配置和可选凭证 secret。`credentialSecret` 是 write-only 字段，任何读取接口都不能回显。

```json
{
  "remoteUrl": "https://github.com/example/project.git",
  "remoteName": "origin",
  "credentialType": "pat",
  "username": "octocat",
  "credentialSecret": "<write-only-secret>"
}
```

## Agent-dialog API

### `POST /v1/sessions/{sessionId}/workspace/git/ensure`

确保 workspace 是 Git 仓库，并补齐 `.gitignore` managed block。

### `GET /v1/sessions/{sessionId}/workspace/git/status`

读取 sandbox `.git` 的实时状态，返回 branch、HEAD、clean 状态和 changed files。

### `GET /v1/sessions/{sessionId}/workspace/git/diff?path=<path>`

读取单文件 unified diff。`path` 必须是 workspace 相对路径。

### `GET /v1/sessions/{sessionId}/workspace/git/log?limit=20`

读取最近提交历史。`limit` 由 agent-dialog 限制在安全范围内。

## Web 行为

- “新标签页”打开工具总览页。
- “版本控制”工具页打开后调用 ensure/status/log 和 remote config。
- 用户选择 changed file 后，Web 请求单文件 diff，并使用 `diff2html` 渲染。
- “提交当前变更”和“推送到远端”只发送 Agent Dialog 消息，不直接执行 Git 写操作。
