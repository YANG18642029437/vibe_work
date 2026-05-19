# Workspace Version Control Protocol

日期：2026-05-14

## 边界

- `control-plane` 不再作为工作台 Git remote 的主写入面，只保留旧 API 兼容。
- `agent-dialog` 读取 sandbox workspace 内 `.git` 的实时状态，并提供 ensure、status、diff、log 和 runtime config API。
- `web` 展示版本控制页、remote 表单和 diff2html 渲染结果。
- 数据库不保存当前 branch、HEAD、dirty 状态、push 结果或最后一次观察到的 Git 状态。
- `.agent-state/runtime-configs/` 保存 remote 和 credential runtime config。初期 secret 明文保存，后续再引入统一加密工具。
- commit、push、pull、branch、merge、rebase 和 conflict resolution 由用户发起 AI 任务完成，Web 不直接实现复杂 Git 客户端。

## Skill 依赖

新标签页只有在当前 session 已安装 `vibe-work-git-governance` Skill 时展示 `版本控制` 入口。未安装、Skill 列表加载中或 Skill Center 读取失败时，Web 不展示该入口。

`vibe-work-git-governance` 的职责是约束 AI 在修改 workspace 后检查 Git 状态、排除运行态/密钥/依赖/构建产物、提交应提交变更，并在远程仓库可用时推送。Web 只展示状态和发送当前会话消息，不直接执行 commit 或 push。

## AI Run 结束后的强制治理

每次普通 AI run 完成后，`agent-dialog` 先确认当前 session 已安装 `vibe-work-git-governance` Skill；未安装时不执行 Git status、不会自动排队治理消息，只发送 `gitGovernance.status=skipped`。已安装时才读取当前 workspace Git status。若 workspace 是 Git 仓库且存在变更文件，`agent-dialog` 会在同一会话自动排队一条内部 Git 治理消息，要求 provider 使用 `$vibe-work-git-governance` 执行标准流程。

内部 Git 治理消息带运行时标记，不会在完成后再次触发 Git 治理，避免无限循环。若 Git 不可用、workspace 不是 Git 仓库或 status 读取失败，`agent-dialog` 不阻塞后续消息，但会发送 `status` 事件：

```json
{
  "processState": "idle",
  "gitGovernance": {
    "status": "skipped",
    "reason": "WORKSPACE_NOT_GIT_REPO"
  }
}
```

当自动治理任务已排队时，`status` 事件包含 `gitGovernance.status=queued` 和治理 runId。Web 可直接消费该状态，也可继续依赖消息流展示治理过程。commit、push 和冲突处理仍由 AI 根据 Skill 执行，Web 不直接写 Git。

## Agent-dialog Runtime Config API

### `GET /v1/sessions/{sessionId}/runtime-configs`

返回当前 sandbox 已保存的 runtime config。Git remote 示例：

```json
{
  "sessionId": "adlg_xxx",
  "configs": [{
    "configType": "git.remote",
    "configData": {
      "configKey": "origin",
      "remoteName": "origin",
      "remoteUrl": "https://github.com/example/project.git"
    },
    "restorePolicy": "sandbox_local",
    "sync": { "status": "unsynced" }
  }]
}
```

### `PUT /v1/sessions/{sessionId}/runtime-configs`

写入单条 runtime config。Git credential 初期允许明文 secret：

```json
{
  "configType": "git.credential",
  "configData": {
    "configKey": "origin",
    "credentialType": "pat",
    "username": "octocat",
    "secret": "<plaintext-secret>",
    "secretHint": "****abcd"
  },
  "restorePolicy": "sandbox_local"
}
```

### `POST /v1/sessions/{sessionId}/runtime-configs/sync`

用户手动点击同步时批量回调 control-plane：

```json
{
  "configs": [
    { "configType": "git.remote", "configKey": "origin" },
    { "configType": "git.credential", "configKey": "origin" }
  ]
}
```

callback 缺失或失败不影响 sandbox 内 runtime config 使用。

## Agent-dialog Git API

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
- “版本控制”工具入口依赖 `vibe-work-git-governance`，工具页打开后调用 ensure/status/log 和 runtime config。
- 用户选择 changed file 后，Web 请求单文件 diff，并使用 `diff2html` 渲染。
- 用户保存 remote 后，Web 直接写入 agent-dialog runtime config；用户点击“同步配置”后才批量回调 control-plane。
- “提交当前变更”和“推送到远端”只发送 Agent Dialog 消息，不直接执行 Git 写操作。
- 普通 AI run 结束后如有 Git 变更，agent-dialog 自动排队 Git 治理消息；Web 不需要额外提醒 AI 记得执行 Git Skill。
