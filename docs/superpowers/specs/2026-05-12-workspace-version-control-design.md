# Workspace 版本管理设计

日期：2026-05-12  
状态：设计已确认，待实施计划  
父级设计：`docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`  
关联模块：`apps/web`、`apps/agent-dialog`、`apps/control-plane`

关联参考图：

- `docs/assets/web/2026-05-12-coze-version-control-reference.png`：Coze Code 工作台“版本控制”页面参考。

---

## 1. 背景

Agent Dialog 已经可以修改 workspace 文件，workspace observability 也开始提供 git status 和 changed files。但用户还缺少一个稳定的版本管理页面来回答几个核心问题：

1. 当前 workspace 是不是 Git 仓库？
2. AI 或用户改了哪些文件？
3. 每个文件的 diff 是什么？
4. 当前分支和 HEAD 是什么？
5. 哪些运行期状态不应该被提交？

因此版本管理作为工具体系里的一个子工具单独设计。它服务于“看清楚变更”和“把 Git 任务交给 AI 执行”，不做完整 Git 客户端。

## 2. 目标

1. workspace 创建或首次启动 session 后默认成为 Git 仓库。
2. 自动维护 `.gitignore`，至少忽略 `.agent-state/`。
3. Web 版本管理页展示分支、HEAD、clean 状态和最近刷新时间。
4. 展示 changed files，包括 modified、added、deleted、renamed、untracked。
5. 支持使用 diff2html 查看单文件 diff。
6. 支持查看最近提交历史。
7. Git 命令全部在 sandbox 内由 `agent-dialog` 执行。
8. commit、push / pull、remote 管理、branch checkout、merge、rebase 和 conflict resolution 由用户发起 AI 任务完成。
9. 项目表记录远程 Git 地址和凭证引用；缺失时可在 Web 版本管理页补充。
10. sandbox 创建完成后，把远程 Git 元数据和凭证注入状态同步到 `.agent-state`，但不写入 secret 明文。
11. 失败不阻断 Agent Dialog 聊天、文件预览和运行预览。

## 3. 非目标

1. UI 不做 stage / unstage 的复杂操作面板。
2. UI 不直接执行 commit。
3. UI 不直接执行 push / pull / remote 管理。
4. UI 不直接执行 branch checkout、merge、rebase、conflict resolution。
5. 第一版不接 GitHub、GitLab、Gitee 或 OAuth。
6. 第一版不把 control-plane 变成 Git 服务。
7. 第一版不自动清理已经被误加入 Git index 的 `.agent-state`。
8. 不把 Git 账号、密码、PAT 或 SSH 私钥明文写入 `.agent-state`。

这些 Git 写操作不是不支持，而是交给 AI 在 Agent Dialog / terminal / provider tool 中完成。版本管理页只提供事实展示和任务入口，避免 UI 复制一套复杂 Git 客户端。

## 4. 架构

```text
VersionControlTab
  -> agent-dialog-client
    -> POST /workspace/git/ensure
    -> GET /workspace/git/status
    -> GET /workspace/git/diff
    -> GET /workspace/git/log
      -> WorkspaceGitService
        -> safe workspace path
        -> git command executor
        -> porcelain parser
        -> ignore policy manager
```

职责边界：

| 模块 | 职责 |
|---|---|
| `web` | 版本管理 UI、刷新、diff2html 渲染、文件打开联动 |
| `agent-dialog` | Git 初始化、Git 命令执行、输出解析、`.gitignore` 维护、运行期 Git remote 配置 |
| `control-plane` | 保存项目级 remote URL、凭证引用和加密凭证，不代理 Git |

## 5. Git 初始化

### 5.1 触发时机

`agent-dialog` 在以下场景执行 `ensureRepository`：

1. `SessionSupervisor.ensureSession` 确认 workspacePath 后。
2. Web 打开版本管理页并调用 ensure API 时。
3. Web 检测到 `git.isRepo=false` 后用户点击“初始化 Git 仓库”时。

### 5.2 初始化规则

1. 如果 workspace 已经有 `.git`，不重新 `git init`。
2. 如果不是 Git 仓库，执行 `git init -b main`。
3. 如果当前 Git 不支持 `-b main`，降级为 `git init` 后 `git branch -M main`。
4. 初始化后不创建初始 commit。
5. 初始化失败只返回错误，不影响 session 创建成功。

### 5.3 `.gitignore` 策略

必须维护：

```gitignore
# vibe_work managed
.agent-state/
node_modules/
dist/
build/
.DS_Store
# vibe_work managed end
```

合并规则：

1. `.gitignore` 不存在时创建。
2. `.gitignore` 已存在时追加缺失规则。
3. 不删除用户已有规则。
4. 如果 managed block 已存在，只补齐缺失项。
5. `.agent-state/` 被用户手动删除后，下次 ensure 会补回。

风险提示：

1. 如果 `.agent-state` 已经被 Git 跟踪，版本管理页展示风险提示。
2. 第一版不自动执行 `git rm --cached .agent-state`，避免破坏用户已有 index。

### 5.4 远程仓库与凭证

推荐方案：项目表记录远程仓库地址和凭证引用，凭证由 control-plane 加密保存或映射到外部 secret；sandbox 创建完成后只向 agent-dialog 注入运行期可用的凭证材料，并在 `.agent-state` 中记录非敏感元数据。

`vw_projects` 建议新增字段：

| 字段 | 说明 |
|---|---|
| `git_remote_url` | 项目默认远程仓库地址，例如 HTTPS 或 SSH URL |
| `git_remote_name` | 默认 remote 名称，默认 `origin` |
| `git_credential_ref` | 凭证引用 id，指向加密凭证或外部 secret |
| `git_credential_type` | `pat`、`password`、`ssh_key`、`none` |
| `git_remote_configured_at` | 最近一次配置 remote 的时间 |

数据库不记录最后一次观察到的 branch、HEAD、dirty 状态、push 结果或 Git 当前状态。版本管理页每次展示时都以 sandbox workspace 内 `.git` 的实时读取结果为准。

如果需要保存加密凭证，建议单独建 `vw_git_credentials` 或复用后续集成管理的 credential store。`vw_projects.git_credential_ref` 只保存引用，避免项目主表直接承载大段加密 secret。

凭证存储规则：

1. 不推荐保存真实账号密码；优先使用 Git provider PAT 或 SSH deploy key。
2. 如果 MVP 阶段必须存数据库，必须加密保存，不能明文落库。
3. Web 只展示凭证是否已配置、类型和脱敏账号，不回显 secret。
4. `.agent-state` 不保存明文密码、PAT 或 SSH 私钥，只保存 remote URL、remote name、credentialRef 和 injectedAt。
5. sandbox 内如果需要执行 AI Git 任务，由 control-plane 在创建 sandbox 或恢复 session 时注入临时凭证文件、环境变量或 git credential helper。

`.agent-state/git-remote.json` 示例：

```json
{
  "schemaVersion": 1,
  "remoteName": "origin",
  "remoteUrl": "https://github.com/example/project.git",
  "credentialRef": "gitcred_123",
  "credentialType": "pat",
  "secretInjected": true,
  "injectedAt": "2026-05-12T10:00:00.000Z"
}
```

同步流程：

```text
Web VersionControlTab
  -> 保存 remote URL / credential
    -> control-plane vw_projects + credential store
      -> createOrGetSession / sandbox ready
        -> 注入 Git 凭证到 sandbox runtime
        -> agent-dialog 写入 .agent-state/git-remote.json
        -> AI Git 任务使用 remote 上下文执行 push / pull / branch 等操作
```

## 6. API 设计

所有 API 保持当前 browser API 鉴权方式，路径参数必须限制在当前 session workspace 内。

### 6.0 Remote config

远程仓库配置由 Web 调 control-plane 项目配置 API 保存，不由 agent-dialog 长期保存：

```text
PATCH /projects/:projectId/git/remote
```

请求：

```json
{
  "remoteUrl": "https://github.com/example/project.git",
  "remoteName": "origin",
  "credentialType": "pat",
  "credentialSecret": "<write-only-secret>"
}
```

规则：

1. `credentialSecret` 只允许写入，不允许任何读取接口回显。
2. control-plane 保存 `git_remote_url`、`git_remote_name`、`git_credential_ref`、`git_credential_type`。
3. control-plane 将凭证加密保存到 credential store 或映射到外部 secret。
4. session 创建或 sandbox 恢复时，control-plane 把凭证注入 sandbox runtime。
5. agent-dialog 根据注入结果写 `.agent-state/git-remote.json`，只记录非敏感元数据。

### 6.1 Ensure repository

```text
POST /v1/sessions/:sessionId/workspace/git/ensure
```

响应：

```json
{
  "sessionId": "adlg_123",
  "workspacePath": "/workspace/projects/project_1",
  "git": {
    "available": true,
    "isRepo": true,
    "initialized": true,
    "initializedByAgentDialog": true,
    "branch": "main",
    "head": null,
    "clean": false,
    "ignorePolicyOk": true
  },
  "gitignore": {
    "path": ".gitignore",
    "created": true,
    "updated": true,
    "managedRules": [".agent-state/", "node_modules/", "dist/", "build/", ".DS_Store"]
  }
}
```

错误策略：

| 状态 | 场景 |
|---|---|
| `git.available=false` | sandbox 内没有 Git 命令 |
| `SESSION_NOT_FOUND` | session 不存在 |
| `WORKSPACE_GIT_INIT_FAILED` | `git init` 或 `.gitignore` 写入失败 |

### 6.2 Git status

```text
GET /v1/sessions/:sessionId/workspace/git/status
```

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
    "clean": false,
    "ignorePolicyOk": true
  },
  "files": [
    {
      "path": "src/App.tsx",
      "status": "modified",
      "staged": false,
      "unstaged": true
    },
    {
      "path": "README.md",
      "status": "untracked",
      "staged": false,
      "unstaged": true
    }
  ],
  "refreshedAt": "2026-05-12T10:00:00.000Z"
}
```

命令建议：

```bash
git status --porcelain=v1 -z
git rev-parse --abbrev-ref HEAD
git rev-parse --short HEAD
git check-ignore .agent-state
```

### 6.3 Git diff

```text
GET /v1/sessions/:sessionId/workspace/git/diff?path=<relativePath>
```

响应：

```json
{
  "path": "src/App.tsx",
  "status": "modified",
  "diff": "diff --git a/src/App.tsx b/src/App.tsx\n@@ -1 +1 @@\n-old\n+new",
  "truncated": false,
  "maxBytes": 262144
}
```

规则：

1. `path` 必须是 workspace 相对路径。
2. 默认最大 256 KiB。
3. diff 超限时返回截断内容和 `truncated=true`。
4. untracked 文件可以返回空 diff，并提示“未跟踪文件暂无 Git diff”。
5. 删除文件允许返回 diff，但打开文件预览时展示文件已删除。

### 6.4 Diff 渲染

Web diff 展示使用 `diff2html`，不手写 unified diff parser。agent-dialog 仍只返回标准 unified diff 字符串，前端负责把 diff 字符串渲染为 HTML。

前端约束：

1. 依赖使用 `diff2html`，样式使用 `diff2html/bundles/css/diff2html.min.css` 或等价的按需样式入口。
2. 默认使用只读展示，不提供行内编辑。
3. 第一版优先支持 `line-by-line` 展示，后续可增加 side-by-side 切换。
4. diff 内容必须来自 agent-dialog API 返回值，不允许 Web 直接执行 Git。
5. diff 超限或为空时，不调用渲染器强行展示空白页面，而是展示明确状态。
6. 如果 diff2html 渲染失败，降级展示原始 unified diff 文本，方便排查。

### 6.5 Git log

```text
GET /v1/sessions/:sessionId/workspace/git/log?limit=20
```

响应：

```json
{
  "commits": [
    {
      "hash": "abc1234",
      "message": "Initial commit",
      "authorName": "AI Workspace",
      "authorEmail": "workspace@example.local",
      "committedAt": "2026-05-12T10:00:00.000Z"
    }
  ]
}
```

没有 commit 时返回空数组。

## 7. Web 页面设计

### 7.1 页面区域

| 区域 | 内容 |
|---|---|
| 顶部状态 | 分支、HEAD short hash、clean / dirty、最后刷新时间 |
| 风险提示 | Git 不可用、非仓库、`.agent-state` 已被跟踪 |
| 变更列表 | 文件路径、状态、staged / unstaged |
| Diff 面板 | 点击文件后用 diff2html 展示只读 diff |
| 提交历史 | 最近 N 条 commit |
| 操作栏 | 刷新、初始化 Git、打开文件 |

### 7.2 第一版操作

必须支持：

1. 打开版本管理 tab。
2. 自动调用 ensure 或提示初始化。
3. 刷新 status。
4. 点击变更文件查看 diff2html 渲染的 diff。
5. 点击变更文件打开编辑器文件 tab。
6. 查看提交历史。
7. 对 commit、push、pull、remote、branch、merge、rebase、conflict resolution 展示“交给 AI 处理”入口，把当前 Git 状态和用户意图发送到 Agent Dialog。
8. 如果项目没有 remote URL，在版本管理页展示“添加远程仓库”入口，保存到 control-plane 项目配置。
9. 如果没有 Git 凭证，允许用户补充 PAT、账号密码或 SSH key，但 Web 只发送一次 secret，不回显明文。

不做 UI 直连操作：

1. stage / unstage。
2. commit。
3. push / pull。
4. remote 管理。
5. branch checkout。
6. merge / rebase。
7. conflict resolution。

AI 任务入口示例：

| 用户动作 | 发送给 AI 的任务意图 |
|---|---|
| 提交当前变更 | “请检查当前 Git 变更，生成合适 commit message，并完成提交。” |
| 推送到远端 | “请检查 remote 配置和当前分支，然后把当前提交推送到远端。” |
| 拉取远端更新 | “请检查当前工作区状态，安全拉取远端更新，遇到冲突先说明处理方案。” |
| 解决冲突 | “请查看当前 Git 冲突文件，解释冲突原因并修复。” |
| 切换分支 | “请检查工作区是否干净，然后切换到指定分支。” |
| 配置远程仓库 | “请检查当前 Git 仓库 remote 配置，并按项目配置设置 origin。” |

## 8. 安全与兼容

1. Git 命令工作目录固定为解析后的 workspacePath。
2. 禁止拼接未校验的 shell 字符串，优先使用 argv 参数执行。
3. 每个 Git 命令必须有超时。
4. stdout / stderr 必须有大小上限。
5. `.git` 和 `.agent-state` 不进入文件树、文件预览和扫描结果。
6. `.agent-state/git-remote.json` 不包含明文 secret。
7. Git 初始化失败不影响 Agent Dialog 会话。
8. fake runtime 和 OpenSandbox runtime 使用同一套 agent-dialog 实现。
9. 远程 Git 凭证写入、读取和注入必须有审计日志，日志只记录 credentialRef 和脱敏账号。

## 9. 验收

agent-dialog 验收：

1. 新建 workspace 后 ensure 能创建 `.git/`。
2. `.gitignore` 包含 `.agent-state/`。
3. 已有 `.gitignore` 内容不会被覆盖。
4. `GET /workspace/git/status` 能返回 branch、head、clean 和 files。
5. 修改文件后 status 能返回 `modified` 或 `untracked`。
6. `GET /workspace/git/diff` 能返回单文件 diff。
7. 空提交历史时 log 返回空数组。
8. sandbox ready 后 `.agent-state/git-remote.json` 能记录 remote URL 和 credentialRef，但不包含明文 secret。

Web 验收：

1. 工具总览点击“版本控制”能打开版本管理页。
2. 页面能展示 Git 初始化、Git 不可用、dirty、clean 状态。
3. dirty 状态下能看到变更文件。
4. 点击文件能看到 diff2html 渲染的 diff。
5. 点击文件能打开文件预览。
6. `.agent-state` 被跟踪时展示风险提示。
7. 没有 remote URL 时可以在版本管理页添加远程仓库。
8. 已配置凭证时只展示脱敏状态，不回显 secret。

回归验收：

1. Agent Dialog 聊天可正常发送和恢复。
2. workspace 文件预览不展示 `.git` 和 `.agent-state`。
3. process queue、session metadata、uploads 仍写入 `.agent-state`。
4. OpenSandbox 和 fake runtime 行为一致。
5. 提交、推送、拉取、分支、合并、rebase 和冲突解决仍通过 AI 任务执行，不新增 UI 直连 Git 写操作。

## 10. 后续扩展

1. AI Git 任务模板：把常见 commit、push、pull、branch、merge、rebase、冲突处理封装为可点击任务。
2. AI 执行前风险预检：dirty workspace、未跟踪文件、remote 缺失、冲突状态。
3. AI 执行后结果展示：展示执行摘要，并通过重新读取 sandbox Git status / log 获得最新 branch、HEAD、clean 状态。
4. GitHub / GitLab / Gitee 集成：只提供凭证和远端上下文，具体 Git 操作仍由 AI 执行。
