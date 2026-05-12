# Agent Dialog 对齐 yepanywhere 能力路线设计

日期：2026-05-11  
状态：已完成，Phase 1-5 已平齐落地
关联文档：
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`
- `docs/modules/agent-dialog/README.md`
- `docs/research/2026-05-08-yepanywhere-server-client-mapping.md`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/docs/codewiki/temp/dependency_graphs/yepanywhere_dependency_graph.json`

---

## 1. 背景

当前 `agent-dialog` 已经具备容器内最小 runtime：session create/restore、message queue、Codex/Claude/fake provider、SSE replay、transcript、approval、interrupt、workspace list/read 和模型/权限模式切换。

对照 yepanywhere dependency graph 后，剩余差距主要不是“单个接口缺失”，而是完整工作台运行期的几组基础设施：

1. provider catalog：provider 状态、模型和能力发现。
2. upload / attachments：附件上传、落盘和 provider 输入转换。
3. workspace observability：git status、文件变更 watch 和 changed files。
4. session index / metadata：会话标题、最近会话、收藏、归档和轻量索引。
5. worker / process governance：容量、队列、超时、终止和进程治理。

这些能力如果一次性实现，会把 `agent-dialog` 从 runtime 服务拉成完整 yepanywhere server。当前项目的目标仍是 OpenSandbox 容器内 AI 开发 runtime，因此应按最小闭环逐步吸收 yepanywhere 的成熟结构。

## 2. 设计原则

1. `agent-dialog` 只承接容器内运行期能力，不接管 control-plane 的项目、sandbox 生命周期。
2. 优先做能直接辅助 AI 开发的能力：provider 状态、附件、git diff、文件变更、会话恢复。
3. 每个方向都必须有独立协议和 smoke，不依赖一次性完成全部路线。
4. 借鉴 yepanywhere 的模块边界和事件语义，但裁剪掉本项目当前不需要的远程访问、移动设备、推送通知和完整账号系统。
5. OpenSandbox 模式下，所有会话状态、附件缓存和索引优先落在 `<workspacePath>/.agent-state`，随 workspace volume 持久化。

## 3. 分阶段路线

### Phase 1：Provider Catalog

目标是让 Web 和 control-plane 能稳定知道每个 provider 当前是否可用、有哪些模型、支持哪些运行期能力。

范围：

1. `GET /v1/providers`
2. provider installed/authenticated/enabled 状态。
3. 模型目录和默认模型。
4. `interrupt`、`approval`、`thinking`、`dynamicModel`、`slashCommands` 等 capability。
5. Web 根据 capability 展示或禁用模型切换、thinking、approval 等控件。

不做：

1. 不实现完整 provider 账号登录。
2. 不做工具级 `gh`、`curl`、`web_search` 逐项探测。
3. 不新增复杂 Runtime Capability Model。

### Phase 2：Upload / Attachments

目标是让用户可以上传图片、文档和普通文件，并把附件作为标准 message 输入传给 provider。

范围：

1. HTTP multipart 上传作为第一版。
2. 上传文件落在 `.agent-state/uploads` 或 workspace 的受控目录。
3. 明确 `UploadedFile` 协议。
4. Codex/Claude provider 将附件转换成各自支持的输入格式。
5. 文件大小、MIME、路径和清理策略。

不做：

1. 第一版不做 WebSocket 分片上传。
2. 第一版不做跨 session 附件复用。
3. 第一版不做对象存储。

### Phase 3：Workspace Observability

目标是让 Web 能看到 AI 修改了什么，并能在文件树、changed files 和 preview 之间建立反馈。

范围：

1. workspace git status API。
2. workspace watcher。
3. `workspace.changed` 或扩展 `file_changed` 事件。
4. changed files 面板。
5. 忽略 `.git`、`node_modules`、`.agent-state` 等路径。

不做：

1. 不在 agent-dialog 内实现 git commit/push。
2. 不替代 coding agent 自己的 git 操作。
3. 不做大型仓库全量实时索引。

### Phase 4：Session Index / Metadata

目标是改善长期会话体验，让 session title、最近会话、收藏、归档和恢复有稳定状态；同时解决项目重启、sandbox 重建或 `agent-dialog` 进程重启后，历史聊天记录无法按项目找回的问题。

当前恢复链路仍直接依赖 control-plane 返回的 `agentDialogSessionId`。如果 sandbox 被重建时生成了新的 `agentDialogSessionId`，前端会按新 session 过滤 transcript，导致旧记录虽然可能仍在 `.agent-state/transcript-events.jsonl`，但界面上看起来像“聊天记录丢失”。Phase 4 需要把“项目级会话索引”和“当前运行时 session”解耦。

范围：

1. `.agent-state/session-metadata.json`
2. 轻量 session index。
3. title 自动生成和手动覆盖。
4. starred / archived / lastSeenAt。
5. transcript summary 的最小字段。
6. sandbox 重建时优先使用旧 `agentDialogSessionId` 执行 `restore_or_create`，避免当前会话无故换号。
7. session index 记录 projectId、agentSessionId、agentDialogSessionId、workspacePath、stateRoot、createdAt、lastSeenAt 和 archived 状态。
8. transcript 预加载支持按 session index 恢复最近会话，不能只依赖当前新建 session id。
9. Web 提供最近会话入口，项目重新打开后默认恢复最近未归档会话。

不做：

1. 第一版不扫描用户宿主机上所有 Claude/Codex 原生历史。
2. 第一版不做跨项目全局搜索。
3. 第一版不做复杂缓存淘汰。
4. 第一版不合并多个项目的 transcript，也不把历史会话提升为全局账号级历史。
5. 第一版不强行恢复已经丢失 stateRoot 的聊天记录；OpenSandbox 模式仍要求 `<workspacePath>/.agent-state` 位于持久化 workspace volume 内。

### Phase 5：Worker / Process Governance

目标是让 `agent-dialog` 在长时间运行、并发消息、卡死 provider 和多 session 场景下更可控。

范围：

1. session/process 状态机收敛。
2. queue max size、queue status、cancel queued message。
3. active run timeout 和 idle timeout。
4. terminated process 记录。
5. supervisor capacity 和简单清理策略。

不做：

1. 不实现 yepanywhere 完整 worker pool 抢占策略。
2. 不做跨 sandbox 调度。
3. 不做多租户 quota。

## 4. 推荐实施顺序

1. Provider Catalog：是后续 UI 控件、模型目录、附件支持和 provider 健康检查的共同基础。
2. Upload / Attachments：直接提升 AI 开发输入能力。
3. Workspace Observability：让 AI 改动可见，提升调试和验收效率。
4. Session Index / Metadata：改善长期使用体验。
5. Worker / Process Governance：在前面能力增多后再治理复杂运行状态。

## 5. 需要新增的专题文档

| 方向 | 设计文档 | 协议文档 |
|---|---|---|
| Provider Catalog | `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md` | `docs/protocols/provider-capability.md` |
| Upload / Attachments | `docs/superpowers/specs/2026-05-11-agent-dialog-upload-attachments-design.md` | `docs/protocols/upload-attachment.md` |
| Workspace Observability | `docs/superpowers/specs/2026-05-11-agent-dialog-workspace-observability-design.md` | `docs/protocols/workspace-observability.md` |
| Session Index / Metadata | `docs/superpowers/specs/2026-05-11-agent-dialog-session-index-metadata-design.md` | `docs/protocols/session-metadata.md` |
| Worker / Process Governance | `docs/superpowers/specs/2026-05-11-agent-dialog-worker-process-governance-design.md` | `docs/protocols/process-queue.md` |

专题文档不需要一次性全部写满。每个专题进入实施前，先补齐对应 design、plan、protocol 和 runbook。

## 6. 完成状态

截至 2026-05-12，路线中的 Phase 1-5 已完成首版闭环：

| Phase | 状态 | 当前事实 |
|---|---|---|
| Phase 1 Provider Catalog | 已完成 | `agent-dialog` 提供 `GET /v1/providers`，Web 可读取 provider、模型、默认值和 capability，并据此控制 provider / model 相关入口。 |
| Phase 2 Upload / Attachments | 已完成 | Web 支持附件选择和上传；`agent-dialog` 将文件落盘到 `.agent-state/uploads`，并把附件作为标准 message 输入传给 provider。 |
| Phase 3 Workspace Observability | 已完成 | `agent-dialog` 提供 workspace files、git status、changes API；Web 展示 changed files，支持刷新后继续查看工作区变更。 |
| Phase 4 Session Index / Metadata | 已完成 | `.agent-state/session-metadata.json` 记录最近会话、标题、收藏、归档和摘要；Web 支持最近会话恢复、重命名、收藏和归档。 |
| Phase 5 Worker / Process Governance | 已完成 | `agent-dialog` 收敛 process / queue 状态，提供 queue status、cancel queued run、active run timeout 和运行状态事件；Web 展示 active run、排队消息和取消入口。 |

补充完成项：

1. 真实上下文百分比已对齐 yepanywhere 的“已使用百分比”语义，Web 不再展示剩余百分比。
2. `agent-dialog` 的 provider context payload 增加 `usedPercent`，保留 `remainingPercent` 兼容旧事件。
3. Codex 从 `thread/tokenUsage/updated` 提取 provider 真值；Claude 同时支持从 `assistant.message.usage` 和 `result.usage` 提取真值，并优先使用 `result.modelUsage[*].contextWindow` 作为上下文窗口分母。
4. 当 provider 暂未返回 usage 时，Web 显示 `--%` 占位，不再使用前端估算制造伪百分比。

剩余注意事项：

1. 已有历史 transcript 如果没有保存 `payload.context`，不会自动补出历史上下文百分比；新消息会按当前 provider 事件写入。
2. 当前路线完成的是 OpenSandbox 本地实验项目的最小 yepanywhere 能力平齐，不包含 yepanywhere 的完整账号系统、跨 sandbox 调度、全局搜索或完整 worker pool 抢占策略。
