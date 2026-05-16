# Agent Dialog Workspace Observability 设计

日期：2026-05-11  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-upload-attachments-design.md`
- `docs/protocols/agent-event.md`
- `docs/protocols/session-runtime.md`
- `docs/protocols/workspace-observability.md`
- `docs/modules/agent-dialog/FLOWS.md`
- `docs/modules/web/FLOWS.md`

---

## 1. 背景

`agent-dialog` 当前已经具备最小 workspace 文件能力：

1. `GET /v1/sessions/:sessionId/workspace/files` 返回文件树。
2. `GET /v1/sessions/:sessionId/workspace/files/read` 读取单个文件内容。
3. Web `WorkspaceFilesPanel` 已能展示文件树和 `changedFiles`。
4. `AgentEvent` 已定义 `file_changed`，Web reducer 会把最近变更合并到 `changedFiles`。
5. Codex app-server provider 已尝试从上游事件中提取 `file_changed`。

但这些能力还没有形成稳定的“AI 改了什么”闭环：

1. `file_changed` 主要依赖 provider 私有事件，Claude 和 fake provider 没有一致来源。
2. Web 只能看到瞬时 SSE 变更，刷新或重连后缺少可恢复的 changed files 状态。
3. 文件树没有 git status，用户难以判断哪些文件是新增、修改、删除或未跟踪。
4. `agent-dialog` 没有统一忽略规则和变更观测缓存。
5. 没有面向 smoke 的协议，后续实现容易把 watcher、git status 和 UI 面板混在一起。

Phase 3 需要把 workspace observability 收敛为独立能力：用 git status 提供可靠事实，用轻量观察器补齐非 git workspace 和 provider 事件缺口，用 Web changed files 面板让用户可见 AI 修改结果。

## 2. 目标

1. `agent-dialog` 提供 workspace git status API，返回分支、HEAD、clean 状态和文件级变更。
2. `agent-dialog` 提供 changed files API，返回当前 session 最近观察到的文件变更。
3. `file_changed` 事件 payload 收敛为稳定协议，支持 provider 事件、observer 扫描和 git status 三种来源。
4. workspace 观察器忽略 `.git`、`node_modules`、`.agent-state`、构建产物和依赖目录。
5. Web changed files 面板可以展示变更类型、git 状态和最近更新时间，并支持点击打开文件。
6. 文件树刷新与变更事件联动，AI 修改文件后用户不需要手动猜测是否刷新。
7. 变更缓存写入 `<stateRoot>`，session 恢复后仍能看到最近变更摘要。

## 3. 非目标

1. 不在 `agent-dialog` 内实现 git commit、push、branch checkout 或 conflict resolution。
2. 不替代 coding agent 自己的 git 操作。
3. 不做大型仓库全量实时索引。
4. 不做跨 session、跨 project 的全局文件搜索。
5. 不读取 `.git` 内部对象或解析完整 diff 内容。
6. 不把上传附件目录计入用户 workspace 变更。
7. 不新增 control-plane 代理接口；workspace observability 仍是 sandbox 内 `agent-dialog` browser API。

## 4. 推荐方案

第一版采用“git status + 轻量变更观察器 + 现有 `file_changed` 事件”的组合：

```text

provider event / turn completed / manual refresh
  -> WorkspaceObservationService
    -> 过滤 workspace 路径和忽略目录
    -> 维护 changed files cache
    -> 按需调用 git status
    -> 写入 <stateRoot>/workspace-observation.json
      -> GET /workspace/changes
      -> GET /workspace/git/status
      -> SSE file_changed
        -> Web changed files panel + files query refresh
```

选择这个方案的原因：

1. git status 是最可靠的用户可理解事实，能直接对应验收和提交前检查。
2. 现有 `file_changed` 事件和 Web changed files 状态已经存在，扩展成本低。
3. 轻量观察器可以覆盖 fake/Claude 或 provider 事件缺失场景，不强依赖某一个 coding agent 的私有事件。
4. 不引入完整索引器，保持 OpenSandbox MVP 小而闭环。

不采用第一版方案：

1. **完整文件系统实时 watcher**：跨 Docker/K8s/PVC 的事件可靠性差，容易在大型仓库触发过多事件。
2. **只依赖 provider 事件**：Codex、Claude、fake 的事件能力不一致，刷新后也无法恢复。
3. **只展示 git status**：非 git workspace 或 AI 临时生成文件时体验不足，且无法承接上游 provider 的实时变更事件。

## 5. API 设计

### 5.1 Git status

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
    },
    {
      "path": "docs/notes.md",
      "status": "untracked",
      "staged": false,
      "unstaged": true
    }
  ],
  "refreshedAt": "2026-05-11T12:00:00.000Z"
}
```

错误策略：

| 状态码 | code | 场景 |
|---:|---|---|
| 404 | `SESSION_NOT_FOUND` | session 不存在 |
| 200 | `git.available=false` | 容器内没有 git 或命令不可用 |
| 200 | `git.isRepo=false` | workspace 不是 git 仓库 |
| 500 | `WORKSPACE_GIT_STATUS_FAILED` | 非预期执行失败 |

git 命令只允许在已解析的 `workspacePath` 下执行，第一版使用：

```bash
git status --porcelain=v1 -z
git rev-parse --abbrev-ref HEAD
git rev-parse --short HEAD
```

每个命令必须带超时，避免 provider 长时间运行时阻塞 browser API。

### 5.2 Changed files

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

`changes` 默认最多保留最近 50 个路径。同一路径重复出现时更新 `lastSeenAt`，不重复插入。

### 5.3 `file_changed` 事件

继续使用现有事件类型，不新增 `workspace.changed`。payload 扩展为：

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

兼容策略：

1. Web 继续接受只有 `path + changeType` 的旧 payload。
2. 新字段只作为展示增强，不影响消息流和 transcript。
3. `file_changed` 可以写入 replay buffer，但不要求写入长期 transcript；当前实现如何存 transcript，以现有 `DialogProcess` 规则为准。

## 6. 观察器设计

第一版不依赖完整实时 watcher，使用三个触发点：

1. provider 上游事件触发：收到 provider 文件变更事件时，立即写入 cache 并广播 `file_changed`。
2. turn 边界触发：`turn.completed` 后做一次 workspace snapshot diff，补齐 provider 没上报的变更。
3. Web 手动刷新触发：调用 `/workspace/git/status` 或 `/workspace/changes` 时刷新 git status 并合并 cache。

snapshot diff 只记录文件级元数据：

```ts
interface WorkspaceSnapshotEntry {
  path: string;
  sizeBytes: number;
  modifiedAtMs: number;
}
```

对比规则：

| 场景 | changeType |
|---|---|
| 新路径出现 | `created` |
| 已有路径 size 或 mtime 变化 | `updated` |
| 旧路径消失 | `deleted` |

扫描限制：

| 限制 | 默认值 |
|---|---:|
| 最大深度 | 8 |
| 最大文件数 | 2000 |
| 单次扫描超时 | 3000 ms |
| changed files cache | 50 |

## 7. 忽略规则

统一忽略规则放在 `apps/agent-dialog/src/workspace/` 下，供文件列表、读文件、snapshot diff 和 git status 过滤复用。

默认忽略：

```text
.git/
.agent-state/
node_modules/
dist/
build/
coverage/
.next/
.turbo/
target/
vendor/
```

规则说明：

1. `.agent-state/uploads` 不进入 workspace changed files，避免用户上传文件污染 AI 代码变更。
2. `.git` 不展示、不读取、不扫描。
3. 过滤只针对 Web observability，不阻止 coding agent 自己访问 workspace。
4. 后续如果需要项目自定义忽略规则，再增加 `.agent-observe-ignore`，第一版不做。

## 8. Web 使用方式

Web 侧保持现有三栏工作台，不新增复杂页面：

1. `useProjectWorkspaceSession` 在 session ready 后加载文件树、changed files 和 preview。
2. SSE 收到 `file_changed` 后更新 runtime state，并触发文件树 query 失效或延迟刷新。
3. `WorkspaceFilesPanel` 把“最近变更”提升为可点击列表，展示路径、变更类型、git status 和最近更新时间。
4. 点击 changed file 时复用 `readWorkspaceFile`；删除文件显示“文件已删除或不可读取”。
5. 如果 git 不可用或 workspace 不是 git repo，Web 展示观察器变更，不显示 git 错误阻断工作台。

第一版不做 diff viewer。用户需要 diff 时，可以让 coding agent 执行 `git diff`，或后续新增独立 diff API。

## 9. 安全和边界

1. 所有路径必须通过 `resolveWorkspacePath` 或同等安全解析，禁止 `..` 路径逃逸。
2. API 返回相对路径，不返回宿主机敏感路径。
3. git 命令不能接受客户端传入的任意参数。
4. 扫描和 git status 必须忽略 `.agent-state`，避免暴露上传文件或 session state。
5. 单次 API 需要有数量和时间限制，避免大仓库拖垮 `agent-dialog`。

## 10. 持久化策略

changed files cache 写入：

```text
<stateRoot>/workspace-observation.json
```

结构：

```json
{
  "version": 1,
  "workspacePath": "/workspace/projects/project_1",
  "changes": [],
  "lastSnapshotAt": "2026-05-11T12:00:00.000Z"
}
```

持久化只用于恢复最近变更提示，不作为审计日志。文件损坏时忽略并重建 cache，不阻断 session。

## 11. 验收标准

1. git repo workspace 中修改、新增、删除文件后，`GET /workspace/git/status` 返回对应文件状态。
2. 非 git workspace 中修改文件后，`GET /workspace/changes` 仍能返回 observer 变更。
3. `file_changed` payload 兼容旧字段，并能携带 `source`、`gitStatus` 等增强字段。
4. Web 最近变更面板能展示 API 返回和 SSE 推送的变更，并能点击打开仍存在的文件。
5. `.git`、`node_modules`、`.agent-state`、`target` 等目录不会出现在文件树、changed files 或 snapshot diff 中。
6. session 恢复后，Web 能从 `/workspace/changes` 看到最近变更摘要。
7. git 不存在或 workspace 不是 git repo 时，API 返回 200 和可解释状态，不让工作台报错。

## 12. 实施顺序

1. 补 `docs/protocols/workspace-observability.md`，固定 API 和 payload。
2. 在 `agent-dialog` 增加 workspace ignore、git status parser 和 observation store。
3. 为 session routes 增加 `/workspace/git/status` 和 `/workspace/changes`。
4. 在 provider 文件变更事件和 turn completed 后接入 observation store。
5. Web 增加 changed files API client、hook 查询和面板展示。
6. 更新模块文档、runbook 和 smoke 脚本。
