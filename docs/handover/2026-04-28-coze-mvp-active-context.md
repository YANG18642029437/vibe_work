# Coze MVP 接手上下文（活跃）

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`  
目标：把 `vibe_work` 推进到 Coze 风格的用户交互前后端最小闭环（项目创建页面 -> 项目/任务工作台 -> AI/自然语言任务入口 -> sandbox 执行 -> 文件/日志查看 -> 预览/部署入口 -> 总结、commit、push）

文档合并说明：2026-04 历史 `spec/plan/summary/research` 明细已合并到 `docs/domains/`，原始文件归档到 `docs/archive/2026-04/`。本文早期条目中的旧路径如果不可直接打开，请按同名文件到归档目录下查找。

## 2026-04-29 最新进展（pi-agent 渐进式引入 pi-mono 内核）

1. 架构决策已收敛为“保留 `apps/pi-agent` 服务壳 + 渐进替换内部 runtime”：
   - 保留 `GET /healthz`、`POST /v1/planning/build` 对外边界，避免打断 Java control-plane 链路。
2. `apps/pi-agent` 已新增 sandbox-aware tool 适配基础：
   - 新增 `SandboxControlPlaneClient`，封装 task API（`files/read`、`files/write`、`run-command`、`logs`）。
   - `ToolRegistry` 从纯工具名升级为“工具定义 + API 映射提示”。
3. planning 输入与 provider prompt 已明确执行边界：
   - 强约束模型不要假设在 pi-agent 宿主机执行文件和 shell 操作。
4. 已引入后续内核替换依赖：
   - `@mariozechner/pi-ai`
   - `@mariozechner/pi-agent-core`
   - `@mariozechner/pi-coding-agent`
5. 本阶段验证状态（见本轮 summary）：
   - `pi-agent test/build`、`control-plane-java test`、`web test`、`git diff --check`。

相关文档：

- 设计：`docs/superpowers/specs/2026-04-29-pi-agent-pi-mono-incremental-kernel-design.md`
- 计划：`docs/superpowers/plans/2026-04-29-pi-agent-pi-mono-incremental-kernel.md`
- 总结：`docs/summaries/2026-04-29-pi-agent-pi-mono-incremental-kernel-summary.md`

## 2026-04-29 最新进展（PV + Git 工作空间基础闭环）

1. Java control-plane sandbox 创建链路已支持 `workspaceKey`：
   - `TaskExecutionBiz` 在创建 sandbox 时透传 `task.projectId`。
2. K8s 网关已按 `workspaceKey` 生成并复用 PVC：
   - `workspaceClaim` 命名规则：`vw-ws-<normalized-key>`。
   - 自动 `kubectl get pvc` 检查，不存在时 `kubectl apply` 创建。
   - Pod 创建改为 manifest apply，并挂载 PVC 到 `/workspace`。
3. sandbox 元数据补充：
   - `vw_sandboxes` 新增 `workspace_claim`（Flyway `V2` migration）。
   - `SandboxEntity` 与状态读取已返回 `workspaceClaim`。
4. 新建 sandbox 后会做 git bootstrap（best-effort）：
   - 初始化仓库、配置 user、创建基础 `.gitignore`。
   - 成功/失败写入 `runtime_output` 事件，不阻断主执行。
5. runtime-agent 镜像已安装 `git`（`apk add --no-cache git`）。
6. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`
7. K8s smoke（本机）已验证同项目 PVC 复用：
   - 两次 task 运行对应 sandbox 的 `workspaceClaim` 相同。
   - 第二次 task 成功读取第一次 task 写入的 `persist.txt`（`stdoutMatched=true`）。

相关文档：

- 设计：`docs/superpowers/specs/2026-04-29-pv-git-workspace-foundation-design.md`
- 计划：`docs/superpowers/plans/2026-04-29-pv-git-workspace-foundation.md`
- 总结：`docs/summaries/2026-04-29-pv-git-workspace-foundation-summary.md`

## 2026-04-29 最新进展（项目对话 SSE 实时流）

1. Java control-plane 已新增 conversation SSE 接口：
   - `GET /tasks/{id}/conversations/stream`
   - 支持 `afterId` 游标增量推送
   - 事件类型：`ready` / `conversation` / `heartbeat`
2. Java conversation 列表响应已增加 `id` 字段（数据库主键），用于前端 cursor 续传。
3. MyBatis 已新增增量查询：
   - `TaskConversationMapper.selectAfterIdByTaskId`
   - `TaskConversationService.listAfterId`
4. `apps/web` 已接入 `EventSource` 订阅：
   - 选中 task 后优先实时订阅对话事件
   - 自动去重、更新 cursor、联动 runtime panel tab
   - SSE 不可用时 busy 期间回退 1s 轮询
5. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-sse-live-stream-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-sse-live-stream.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-project-conversation-sse-live-stream-summary.md`

## 2026-04-29 最新进展（Task 工作空间存储管理）

1. Java control-plane 已新增 task 维度文件写入接口：
   - `POST /tasks/{id}/files/write`
   - 通过 `taskExecutionBiz.resolveTaskWithSandbox` 绑定 sandbox，并调用 runtime-agent `/files/write`
2. 写入成功后追加对话事件：
   - `runtime_command`: `write_file path=...`
   - `runtime_output`: `path=... | written=true/false`
3. Web 工作台文件面板已升级：
   - 文件内容改为可编辑 `Textarea`
   - 新增 `保存`
   - 新增“新建文件路径 + 新建”
4. Web hook 已新增：
   - `saveWorkspaceFile`
   - `createWorkspaceFile`
   - 写入后刷新文件列表、当前文件和 conversations
5. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-task-workspace-storage-management-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-task-workspace-storage-management.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-task-workspace-storage-management-summary.md`

## 2026-04-29 最新进展（项目对话入口收敛与实时刷新）

1. 对话区主路径已收敛到单主入口：
   - 主界面常驻仅 `发送`。
   - `计划确认执行`仅在 `planPending` 条件下展示。
2. 调试能力已收纳到 `高级调试` 折叠区：
   - `仅生成计划`
   - `执行命令`
   - 命令输入框
3. 发送路径统一为项目级 `ai-chat`（`mode=run`），贴近 Coze 项目内连续对话入口。
4. 执行过程已增加实时刷新：
   - `busy` 期间每 1s 轮询 `GET /tasks/{id}/conversations`，持续更新对话事件与面板联动。
5. 本阶段验证状态：
   - 通过：`pnpm --filter @vibe-work/web test -- App.test.tsx`
   - 通过：`pnpm --filter @vibe-work/web test`
   - 通过：`pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-entry-simplification-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-entry-simplification.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-project-conversation-entry-simplification-summary.md`

提交记录：

- commit：`81d6527`（`feat: simplify conversation entry and add live refresh`）

## 2026-04-29 最新进展（pi-agent AgentSession Runtime 重构）

1. 已按 `pi-mono/packages/coding-agent` 的 `AgentSession / AgentSessionRuntime / sdk` 抽象继续重构 `apps/pi-agent`：
   - 新增 `apps/pi-agent/src/core/agent-session.ts`
   - 新增 `apps/pi-agent/src/core/agent-session-runtime.ts`
   - 新增 `apps/pi-agent/src/core/sdk.ts`
2. `PlanningService` 调用链已从 `CodingAgentHost` 改为 `AgentSessionRuntime.runPlanning(...)`。
3. runtime event 已扩展 `turn_start`、`turn_end`，并与既有 `session_start/resource_loaded/tool_registry_ready/planning_result` 组成完整 turn 生命周期。
4. 已清理被替代模块：
   - 删除 `apps/pi-agent/src/core/coding-agent-host.ts`
   - 删除 `apps/pi-agent/src/sessions/transcript-store.ts`
5. 当前验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-agent-session-runtime-refactor-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-agent-session-runtime-refactor.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-pi-agent-agent-session-runtime-refactor-summary.md`

提交记录：

- commit：`06c79e6`（`refactor: align pi-agent runtime with coding-agent sessions`）
- 分支：`codex/coze-mvp-foundation`

## 2026-04-29 最新进展（pi-agent coding-agent bootstrap 重构）

1. 已参考 `https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent` 抽取 headless 小闭环边界：
   - `AgentSession` 对应本项目 `CodingAgentHost`。
   - `SessionManager` 对应本项目 `sessions/session-manager.ts`。
   - `ResourceLoader` 对应本项目 `core/resource-loader.ts`。
   - `ToolRegistry` 对应本项目 `core/tool-registry.ts`。
   - `EventBus` 对应本项目 `core/event-bus.ts`。
2. `apps/pi-agent` 已新增 coding-agent 风格内部模块：
   - `apps/pi-agent/src/core/coding-agent-host.ts`
   - `apps/pi-agent/src/core/event-bus.ts`
   - `apps/pi-agent/src/core/resource-loader.ts`
   - `apps/pi-agent/src/core/tool-registry.ts`
   - `apps/pi-agent/src/sessions/session-manager.ts`
3. `PlanningService` 已改为委托 `CodingAgentHost`：
   - begin planning 时解析 session、加载 `pi-resources/SYSTEM.md`、准备工具集合并收集 runtime events。
   - complete planning 时写入 pi-style session JSONL。
4. `/v1/planning/build` 保持原响应字段兼容，并新增 `runtime` metadata：
   - `sessionId`
   - `sessionKey`
   - `resources`
   - `tools`
   - `events`
5. session JSONL 已从旧单行 planning record 升级为 pi-style：
   - 首行 `type=session/version=3/id/key/timestamp/cwd`
   - 后续 `message` 与 `custom/planning_result` entries，带 `id/parentId/timestamp`
6. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-coding-agent-bootstrap-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-coding-agent-bootstrap.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-pi-agent-coding-agent-bootstrap-summary.md`

提交记录：

- commit：本阶段提交见当前分支最新提交记录
- 分支：`codex/coze-mvp-foundation`

## 2026-04-29 最新进展（pi-agent session/transcript 启动闭环）

1. `apps/pi-agent` 已新增最小 session/transcript 机制：
   - `POST /v1/planning/build` 支持可选 `sessionKey`。
   - `PlanningBuildResponse` 回显 `sessionKey`。
   - 新增 `TranscriptStore`，按 `sessionKey` 追加写入 JSONL transcript。
   - 默认路径 `.pi-bot/sessions/transcripts`，可通过 `PI_AGENT_TRANSCRIPT_DIR` 覆盖。
2. Java `PiAgentPlanningClient` 已增加 `sessionKey` 透传：
   - 请求体新增 `sessionKey`。
   - 默认按 `project_<projectId>__task_<taskId>` 生成稳定追踪键。
3. 已新增/更新测试：
   - `apps/pi-agent/src/planning.test.ts`：新增 transcript 落盘断言。
   - `AiPlanningSupportTest`：新增请求体 `sessionKey` 断言。
4. 工程治理更新：
   - 根目录 `.gitignore` 新增 `.pi-bot/`，避免 transcript 本地文件干扰 Git 工作区。
5. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-session-transcript-bootstrap-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-session-transcript-bootstrap.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-pi-agent-session-transcript-bootstrap-summary.md`

提交记录：

- commit：`28bb40c`（`feat: add pi-agent session transcripts`）
- 分支：`codex/coze-mvp-foundation`

## 2026-04-29 最新进展（pi-agent 结构化 code_reference 集成）

1. `apps/pi-agent` 的 `POST /v1/planning/build` 已支持结构化 `codeReferences`：
   - rule-based/mock 规划会返回默认引用（如 `index.html`、`src/main.ts`、`README.md`）。
   - provider 模式可解析 LLM 输出的 `codeReferences`；若缺失会回退 command 推断。
2. Java `AiPlanning` 已新增 `codeReferences` 字段并保持旧构造兼容。
3. Java `PiAgentPlanningClient` 已支持读取 `codeReferences`。
4. `ProjectTaskController` 规划事件写入已优先使用结构化引用生成 `code_reference`，不再只依赖 command 猜测。
5. 新增/更新测试：
   - `apps/pi-agent/src/planning.test.ts`：断言 `codeReferences`。
   - `AiPlanningSupportTest`：断言 `pi-agent` 引用解析。
   - `ProjectTaskControllerTest`：新增 structured reference 事件断言。
6. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`（首次沙箱内因 `tsx` IPC pipe `EPERM` 失败，提权重跑通过）
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-code-reference-integration-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-code-reference-integration.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-pi-agent-code-reference-integration-summary.md`

提交记录：

- commit：`f31a3ea`（`feat: integrate pi-agent structured code references`）
- 分支：`codex/coze-mvp-foundation`

## 2026-04-29 最新进展（Task 文件读取事件同步）

1. Java control-plane 已在 `GET /tasks/{id}/files/read` 成功路径写入对话事件：
   - `role=assistant`
   - `kind=file_read_event`
   - `content=path=<path> | source=workspace.file_open`
2. `apps/web` 在 `openWorkspaceFile` 成功后新增 conversation 刷新，用户点击文件后左侧对话流可即时看到文件读取事件。
3. 已新增 Java 单测：
   - `readTaskFileAppendsFileReadConversationEvent`
4. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`git diff --check`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-task-file-read-event-sync-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-task-file-read-event-sync.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-task-file-read-event-sync-summary.md`

提交记录：

- commit：`ec29c94`（`feat: sync file read conversation events`）
- 分支：`codex/coze-mvp-foundation`

## 2026-04-29 最新进展（项目对话事件驱动运行面板联动）

1. `apps/web` 运行面板 tab 已从组件内部状态改为页面级受控状态：
   - 新增 `RuntimePanelTab`（`preview/deploy/output/logs`）。
   - `useWorkbenchPage` 统一持有 `runtimePanelTab`。
2. 对话事件新增运行面板联动建议：
   - `runtime_output/test_result/runtime_command` -> `output` tab。
   - `deployment_event` -> `deploy` tab。
   - 在 `refreshTaskConversations` 后依据最新事件自动切换。
3. 事件映射新增部署识别：
   - `result` 含 `deploy/deployment/publish/release/发布/上线` 关键词时映射为 `deployment_event`。
4. 交互联动补强：
   - 预览按钮 -> `preview` tab
   - 部署按钮 -> `deploy` tab
   - 执行完成 -> `output` tab
5. 已补齐前端测试断言：
   - AI 执行后自动选中 `输出` tab。
   - 项目对话中出现部署事件后自动选中 `部署` tab。
6. 本阶段验证状态：
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - 通过：`bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - 通过：`bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - 通过：`git diff --check`
   - `pnpm run test:control-plane-java` 首次在沙箱内失败（端口绑定/JVM attach 受限），提权重跑后通过。

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-runtime-panel-event-linkage-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-runtime-panel-event-linkage.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-runtime-panel-event-linkage-summary.md`

## 2026-04-29 最新进展（项目对话事件流展示）

1. `apps/web` 项目对话面板已从原始 `role/kind/content` 平铺展示，改为结构化对话事件流：
   - `prompt -> user_message`
   - `plan -> planning_result`
   - `command -> runtime_command`
   - `result -> runtime_output`
   - 测试相关 result 自动识别为 `test_result`
2. 已新增事件映射层与 UI 组件：
   - `apps/web/src/lib/workbench/conversation-events.ts`
   - `apps/web/src/components/workbench/conversation-event-card.tsx`
3. 对话事件卡片会展示事件类型、中文标题、说明、metadata、原始内容和时间戳，`plan` 内容支持解析 `strategy` / `command`。
4. 本阶段验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - `git diff --check`
   - `curl -fsS http://127.0.0.1:8337/healthz`
   - `curl -fsS http://localhost:5173/api/projects`
5. 说明：
   - 本阶段不改 Java API、数据库与 sandbox 执行链路，只做前端事件展示层。
   - 后续应推进 SSE/轮询事件追加，并让 pi-agent/control-plane 生产 `assistant_thought`、`file_read_event`、`code_reference`、`deployment_event` 等真实事件。

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-event-stream-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-event-stream.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-project-conversation-event-stream-summary.md`

## 2026-04-29 最新进展（Java-only 控制面 + 项目级 AI 对话）

1. 历史 `apps/control-plane`（TypeScript）已按用户要求删除，控制面统一为 Java：
   - 主工程：`apps/control-plane-java`
   - 主启动命令：`pnpm run start:control-plane-java`
2. 已新增项目级 AI 对话入口：
   - Java API：`POST /projects/{id}/ai-chat`
   - Web 入口：项目对话面板 `发送` 按钮，可直接输入需求并自动创建/切换 task。
3. 本阶段验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
4. 说明：
   - 本文档下方历史区块中仍包含旧 TS control-plane 命令，仅用于追溯，不再作为当前可执行路径。

## 2026-04-29 最新进展（Task 计划确认后执行模式）

1. `apps/web` 已新增“计划待确认”状态机：
   - `AI 生成计划` 成功后标记当前 task 为待确认。
   - 切换任务/项目、AI 执行、手动执行成功后清理待确认状态。
2. `ProjectWorkbenchPanel` 已新增确认入口：
   - 新按钮：`确认并执行计划`（仅待确认状态可点击）。
   - 新状态提示：`计划待确认：可编辑命令后执行` / `暂无待确认计划`。
3. 已补齐前端测试：
   - 覆盖 `AI 生成计划` 不会直接执行；
   - 覆盖点击 `确认并执行计划` 后才调用 `/run-command`；
   - 覆盖执行后待确认状态清理。
4. 本机验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-task-plan-confirm-run-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-task-plan-confirm-run.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-task-plan-confirm-run-summary.md`

## 2026-04-29 最新进展（项目对话式工作台结构重构）

1. 已按 Coze 项目观察结论重构 `apps/web` 主体验：
   - 左侧项目侧边栏：项目列表、项目创建、后台任务流水。
   - 主区域三栏：项目对话、工作区文件、运行面板。
2. 已拆分前端组件：
   - `project-task-rail.tsx`
   - `project-conversation-panel.tsx`
   - `project-file-explorer.tsx`
   - `project-runtime-panel.tsx`
   - `project-workbench-panel.tsx` 收敛为组合组件。
3. 已通过 shadcn CLI 新增 `tabs` 组件，并在运行面板中提供 `预览 / 部署 / 输出 / 日志` tabs。
4. 已按 TDD 增加结构断言：
   - `项目对话`
   - `工作区文件`
   - `运行面板`
   - `后台任务流水`
5. 已完成代码审查修复：
   - 删除无实际行为的对话输入区占位按钮。
   - `预览` / `部署` 操作会同步切换运行面板 tab。
   - 新增回归断言覆盖占位按钮不存在和部署后 tab 选中。
6. 本机验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - `git diff --check`
   - Browser Use 打开 `http://localhost:5173/`，确认三栏工作台和运行面板 tabs 可见。

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-workspace-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-workspace.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-project-conversation-workspace-summary.md`

## 2026-04-29 最新进展（pi-agent 独立 AI planning 服务）

1. 已新增 `apps/pi-agent` headless planning 服务：
   - `GET /healthz`
   - `POST /v1/planning/build`
   - `pi-resources/SYSTEM.md`
   - rule-based / mock / OpenAI-compatible provider 结构。
2. 已新增 Java `PiAgentPlanningClient`：
   - `PI_AGENT_ENABLED=true` 时优先调用 `apps/pi-agent`；
   - 请求携带 `projectId/taskId/context.taskTitle`；
   - pi-agent 不可用时回退 Java 本地 rule-based。
3. 已更新配置：
   - Java control-plane 使用 `PI_AGENT_BASE_URL=http://127.0.0.1:8357`。
   - pi-agent provider 使用 `PI_AGENT_API_BASE_URL=http://127.0.0.1:8317/v1` 与 `PI_AGENT_API_KEY`。
   - `.env.example` 已将旧 Java `AI_*` 标记为 deprecated。
4. 本机验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - `bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-integration-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-integration.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-pi-agent-integration-summary.md`

2026-04-29 追加约束：后续 `apps/pi-agent` 架构演进必须以 `https://github.com/badlogic/pi-mono` 作为一手参考，并结合 `/Users/yangyongxiang/Downloads/coze-cli-source/lib/__templates__/pi-agent` 转化为本项目可验证的小闭环。已同步更新 `AGENTS.md`、`README.md`、`pi-agent` 设计文档、`pi-agent` 总结文档和 `vibe-work-agent` heartbeat prompt。重点参考边界包括 `pi-ai`、`pi-agent-core`、`pi-coding-agent`、resource loader、session/transcript、tool registry、streaming events；不得把 `pi-agent` 退化回 Java 内部 prompt/provider 代码，也不得一次性照搬完整复杂平台。

## 2026-04-29 最新进展（Task AI 先规划后执行入口）

1. TypeScript control-plane 已新增 `POST /tasks/:id/ai-plan`：
   - 输入 prompt（可选，空时回退 task.prompt）；
   - 返回 `task + planning`；
   - 写入 `prompt/plan` 对话消息；
   - 不触发 sandbox/runtime 执行。
2. Java control-plane 已新增 `POST /tasks/{id}/ai-plan`：
   - 与 TS 保持同语义；
   - 同步抽取 `resolveAiPrompt` 和 `planningView`，供 `ai-run` 复用。
3. `apps/web` 已新增“AI 生成计划”按钮：
   - 调用 `/api/tasks/:id/ai-plan`；
   - 展示 planning；
   - 回填 command，方便后续执行。
4. 本机验证已通过：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane build`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - `bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'`
   - `bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-task-ai-plan-entry-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-task-ai-plan-entry.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-task-ai-plan-entry-summary.md`

## 2026-04-29 最新进展（Java HTTP 公共工具类）

1. 已在 `control-plane-common` 新增 HTTP 工具类：
   - `com.vibework.controlplane.support.HttpClientSupport`
2. 已完成调用迁移：
   - `AiPlanningSupport#sendRemoteRequest` 改为调用 `HttpClientSupport.postJson(...)`
   - 移除业务类中直接 `HttpClient/HttpRequest/HttpResponse` 请求拼装逻辑
3. 本机验证已通过（JDK 21）：
   - `JAVA_HOME=/Users/yangyongxiang/Desktop/dev/java21 PATH=/Users/yangyongxiang/Desktop/dev/java21/bin:$PATH mvn -pl control-plane-app -am test`
   - `JAVA_HOME=/Users/yangyongxiang/Desktop/dev/java21 PATH=/Users/yangyongxiang/Desktop/dev/java21/bin:$PATH mvn -pl control-plane-app -am -DskipTests package`
4. 说明：
   - 本机默认 `JAVA_HOME` 仍是 JDK 17，若直接执行 Maven 会报 `release 21` 不支持；已通过显式切换 JDK 21 完成验证。

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-java-http-client-common-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-java-http-client-common.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-java-http-client-common-summary.md`

## 2026-04-29 最新进展（Web 文件拆分规范对齐）

1. 已按参考项目 `/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub/skill-hub-admin` 完成 `apps/web` 前端拆分规范对齐。
2. 已完成结构重构：
   - `App.tsx` 收敛为入口壳。
   - 新增 `pages/WorkbenchPage.tsx` 页面编排层。
   - 新增 `hooks/use-workbench-page.ts` 业务状态与副作用编排层。
   - 新增 `lib/workbench/api.ts`、`constants.ts`、`formatters.ts`。
   - 新增 `types/workbench.ts`。
3. 组件与测试已迁移到新目录引用：
   - `components/workbench/*`
   - `src/api.test.ts`
4. 已清理旧聚合文件，避免双轨并存：
   - `src/api.ts`
   - `src/types.ts`
   - `src/workbench-constants.ts`
   - `src/workbench-formatters.ts`
5. 已新增 `apps/web/README.md`，固化目录分层与开发约束。
6. 本机验证已通过：
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-web-structure-convention-reference-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-web-structure-convention-reference.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-web-structure-convention-reference-summary.md`

## 2026-04-29 最新进展（MyBatis-Plus SQL 规范）

1. 已新增项目级规则：复杂 SQL 必须落在 `resources/mapper/*.xml`，禁止在 Java 代码中堆砌 SQL。
2. 已完成代表性迁移：
   - `DeploymentMapper.xml`：按 task 列表、最新 deployment、按 deploymentId 查询。
   - `TaskConversationMapper.xml`：最近 N 条消息“先取最新再正序展示”子查询。
3. 服务层已改为调用 XML Mapper：
   - `DeploymentServiceImpl`
   - `TaskConversationServiceImpl`
4. 已补齐 MyBatis mapper XML 加载配置：
   - `mybatis-plus.mapper-locations: classpath*:/mapper/**/*.xml`
5. 本机验证已通过：
   - `mvn -pl control-plane-app -am test`
   - `mvn -pl control-plane-app -am -DskipTests package`
   - `pnpm --filter @vibe-work/control-plane test`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-mybatis-plus-sql-convention-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-mybatis-plus-sql-convention.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-mybatis-plus-sql-convention-summary.md`

## 2026-04-29 最新进展（`.env` 配置集中管理）

1. 新增根目录配置模板：
   - `.env.example`（可提交）
   - `.env`（本地使用，不提交）
2. `.gitignore` 已新增：
   - `.env`
   - `.env.*`
   - `!.env.example`
3. 新增统一加载脚本：
   - `scripts/with-env.sh`
   - `scripts/start-control-plane-java.sh`
4. 常用入口已接入 `.env`：
   - `package.json`：`dev/start/build control-plane`、`dev:web`、`demo`
   - `examples/demo.sh`：直接调用时也会读 `.env`
   - `apps/web/vite.config.ts`：支持 `VITE_PROXY_TARGET`
5. 文档已补齐：
   - 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-env-centralization-design.md`
   - 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-env-centralization.md`
   - 总结：`docs/archive/2026-04/summaries/2026-04-29-env-centralization-summary.md`

## 2026-04-29 最新进展（Java AI Provider + Sandbox 写权限修复）

1. `POST /tasks/:id/ai-run` 已接入 OpenAI Compatible provider：
   - 优先 `POST /responses`
   - 回退 `POST /chat/completions`
   - 失败自动回退 rule-based
2. 已支持 `AI_MODEL=codex` 兼容回退：
   - `codex` 不可用时自动重试 `gpt-5.4`
3. 修复 sandbox 命令写文件权限阻塞：
   - `runtime-agent` 增加 workspace 可写性探测
   - `WORKSPACE_ROOT` 不可写时自动回退 `/tmp/workspace`
   - Dockerfile 增加 `/workspace` 目录创建与 `chown`
4. 本机验证已通过：
   - `mvn -pl control-plane-app -am test`
   - `mvn -pl control-plane-app -am -DskipTests package`
   - `docker build -t vibe-work-runtime-agent:aifix-20260429 .`
   - Java + PostgreSQL + K8s smoke：`projects/tasks -> ai-run(remote-llm) -> files/read -> delete sandbox`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-java-ai-provider-integration-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-java-ai-provider-integration.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-java-ai-provider-integration-summary.md`

## 2026-04-29 最新进展（Java 多模块）

1. `apps/control-plane-java` 已从单模块改为 Maven 多模块：
   - `control-plane-common`
   - `control-plane-postgres-mybatis`
   - `control-plane-redis`
   - `control-plane-sandbox-core`
   - `control-plane-k8s`
   - `control-plane-app`
2. 数据层从 JPA 迁移为 PostgreSQL + MyBatis-Plus（Mapper + Wrapper 查询）。
3. 引入 Lombok 并在实体/配置/服务中使用，减少样板代码。
4. Sandbox 与 K8s 解耦：
   - `sandbox-core` 定义 `SandboxGateway`
   - `k8s` 模块 `KubectlSandboxGateway` 实现接口
5. 本机验证已通过：
   - `mvn -pl control-plane-app -am test`
   - `mvn -pl control-plane-app -am -DskipTests package`
   - Java jar 启动 + PostgreSQL Flyway 建表
   - Docker/K8s smoke：`healthz -> projects/tasks -> sandboxes -> run-command -> preview/logs -> delete sandbox`

相关文档：

- 设计：`docs/archive/2026-04/superpowers/specs/2026-04-29-java-multi-module-architecture-design.md`
- 计划：`docs/archive/2026-04/superpowers/plans/2026-04-29-java-multi-module-architecture.md`
- 总结：`docs/archive/2026-04/summaries/2026-04-29-java-multi-module-architecture-summary.md`

## 一、当前进度

### 已完成

1. 创建开发分支：`codex/coze-mvp-foundation`。
2. 创建 1 分钟线程心跳自动化：
   - automation id：`vibe-work-agent`
   - 名称：`vibe_work 主监督 Agent 持续推进`
   - 作用：配置为每 1 分钟回看当前目标是否完成，未完成则继续推进并更新设计文档、执行 plan、总结文档和接手文档。
   - 当前验证：已通过 Codex app 渲染 automation card，并在当前线程执行等价 dry run；下一次实际 heartbeat 触发后继续记录触发时间和动作。
3. 落地 `runtime-agent`（Go）骨架：
   - 路由：`GET /healthz`
   - 路由：`POST /files/write`
   - 路由：`GET /files/read`
   - 路由：`GET /files/list`
   - 路由：`POST /exec`
   - 路由：`GET /logs`
   - 关键能力：路径限制在 workspace、命令超时、输出截断、内存日志队列
4. 落地 `control-plane`（TypeScript + Fastify）骨架：
   - `POST /sandboxes`
   - `GET /sandboxes/:id`
   - `DELETE /sandboxes/:id`
   - `POST /sandboxes/:id/files/write`
   - `GET /sandboxes/:id/files/read`
   - `GET /sandboxes/:id/files/list`
   - `POST /sandboxes/:id/exec`
   - `GET /sandboxes/:id/logs`
5. 增加部署与演示资源：
   - `deploy/k8s/namespace.yaml`
   - `deploy/k8s/sandbox-pod-example.yaml`
   - `examples/demo.sh`
6. 已更新目录规则文档：
   - `AGENTS.md`
   - `README.md`

7. 已完成首轮可运行验证：
   - `pnpm install` 成功
   - `pnpm --filter @vibe-work/control-plane build` 成功
   - `go test ./...`（`apps/runtime-agent`）通过
   - `go build ./...`（`apps/runtime-agent`）通过
   - `docker build -t vibe-work-runtime-agent:local .`（`apps/runtime-agent`）成功
8. 已修复本地 k8s 网络连通阻塞：
   - 控制面不再通过 `NodePort + 127.0.0.1` 访问 runtime-agent
   - 改为通过 `kube-apiserver proxy` 访问 sandbox 内 runtime-agent
   - 并增加 `pod/service` 多路径回退，提升不同本地集群实现下的兼容性
9. `examples/demo.sh` 已在本地跑通完整闭环：
   - create sandbox -> write file -> exec -> logs -> delete sandbox
10. 已建立主监督 Agent 与交付治理文档闭环：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
   - plan 索引：`docs/superpowers/plans/README.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-agent-supervision-governance.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-agent-supervision-governance-summary.md`
   - summary 索引：`docs/summaries/README.md`
11. 已为 `control-plane` 增加 sandbox TTL 自动 GC：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-control-plane-ttl-gc.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
   - 关键能力：按 `createdAt + ttlSeconds` 自动删除过期 sandbox；删除失败时保留记录等待下一轮重试。
   - 已修复创建失败 orphan 风险：Pod/Service 已创建但 readiness 失败时，会 best-effort 清理已创建资源。
12. 已使用 Browser Use 观察 Coze Code 首页，并形成 Coze 风格目标路线图：
   - 观察记录：`docs/archive/2026-04/research/2026-04-28-coze-code-home-observation.md`
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-coze-style-roadmap.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-coze-style-roadmap-summary.md`
   - 下一阶段：项目/任务账本 API。
13. 已为 `control-plane` 增加 Project / Task 账本 API：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-project-task-ledger-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-project-task-ledger.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-project-task-ledger-summary.md`
   - API：`POST /projects`、`GET /projects`、`GET /projects/:id`、`POST /projects/:id/tasks`、`GET /projects/:id/tasks`、`GET /tasks/:id`
   - 测试：control-plane 当前 `tests 11 / pass 11`。
14. 已为 `control-plane` 增加 Task 执行元数据 API：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-execution-metadata-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-execution-metadata.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-execution-metadata-summary.md`
   - API：`PATCH /tasks/:id`
   - 可更新字段：`status`、`planPath`、`summaryPath`、`sandboxId`、`verificationStatus`、`commitHash`
   - 测试：control-plane 当前 `tests 17 / pass 17`。
15. 已为 `control-plane` 增加 Task 最小命令执行编排：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-run-command-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-run-command.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-run-command-summary.md`
   - API：`POST /tasks/:id/run-command`
   - 关键能力：创建或复用 sandbox，调用 runtime-agent `/exec`，按 `exitCode` 回写 task `status` 和 `verificationStatus`。
   - 测试：control-plane 当前 `tests 23 / pass 23`。
   - K8s smoke：已通过真实 runtime-agent 镜像执行 `printf hello-from-task` 并删除 sandbox。
16. 已为 `control-plane` 增加 Task 执行日志快照 API：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-logs-snapshot-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-logs-snapshot.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-logs-snapshot-summary.md`
   - API：`GET /tasks/:id/logs`
   - 关键能力：按 task 的 `sandboxId` 读取 runtime-agent `/logs`，支持 `limit`，并处理未绑定 sandbox。
   - 测试：control-plane 当前 `tests 27 / pass 27`。
   - K8s smoke：已通过真实 runtime-agent 镜像执行 `printf hello-log-snapshot`，再通过 task logs API 读到对应 exec 日志并删除 sandbox。
17. 已将最终范围扩展为用户交互前后端产品：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-user-facing-product-scope.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-user-facing-product-scope-summary.md`
   - 已更新 `vibe-work-agent` heartbeat automation prompt，明确不能只做 Runtime Agent、底层 sandbox 或后端 API。
   - 已更新 `AGENTS.md`、`README.md` 和 Coze 风格路线图，下一阶段优先进入 `apps/web` 用户前端工作台基础壳。
18. 已落地 `apps/web` 用户前端工作台基础壳：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-web-workbench-foundation-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-web-workbench-foundation.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-web-workbench-foundation-summary.md`
   - package：`apps/web`
   - 能力：项目列表、项目创建、应用类型切换、自然语言需求输入、初始 task 创建、任务状态、命令运行入口、stdout/stderr/logs 面板、预览入口和部署入口。
   - 验证：前端测试、前端构建、control-plane 测试、control-plane 构建、runtime-agent Go 测试均已通过；Vite `/api` proxy 已通过 HTTP smoke 创建 project 和 initial task。
19. 已完成 Task 工作区文件视图：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-workspace-files-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-workspace-files.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-workspace-files-summary.md`
   - control-plane API：`GET /tasks/:id/files/list`、`GET /tasks/:id/files/read`
   - web 能力：任务执行成功后自动刷新 workspace 文件列表，自动读取首个普通文件内容，并支持点击文件切换内容。
   - 验证：control-plane 测试/构建、web 测试/构建、runtime-agent go test 均通过；Docker/K8s smoke 已验证 task->run-command->files list/read->sandbox delete 全链路。
20. 已完成 Task HTML 预览入口：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-html-preview-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-html-preview.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-html-preview-summary.md`
   - control-plane API：`GET /tasks/:id/preview`
   - web 能力：有 sandbox 的 task 可点击“预览”，读取 `index.html` 并在 iframe 中展示；文件缺失时显示空状态。
   - 验证：control-plane 测试/构建、web 测试/构建、runtime-agent go test 均通过；Docker/K8s smoke 已验证 task->run-command->preview->sandbox delete 全链路。
21. 已完成 Task 部署入口占位执行记录：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-placeholder-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-placeholder.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-deploy-placeholder-summary.md`
   - control-plane API：`POST /tasks/:id/deploy`、`GET /tasks/:id/deployments/latest`
   - web 能力：有 sandbox 的 task 可点击“部署”，展示部署占位状态、target、message 和 logs。
   - 验证：control-plane 测试/构建、web 测试/构建、runtime-agent go test 均通过；Docker/K8s smoke 已验证 task->run-command->deploy->deployments/latest->sandbox delete 全链路。
22. 已完成 Task 部署历史列表：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-history-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-history.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-deploy-history-summary.md`
   - control-plane API：`GET /tasks/:id/deployments`（新增）、`GET /tasks/:id/deployments/latest`（兼容）。
   - web 能力：部署面板新增“部署历史（N）”，支持 task 切换自动刷新与部署后自动刷新。
   - 验证：control-plane 测试 `41/41` 通过，web 测试 `6/6` 通过，构建通过，Docker/K8s smoke 已验证 deploy 两次后历史顺序正确且 latest 匹配。
23. 已完成 Task 部署审计快照：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-audit-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-audit.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-deploy-audit-summary.md`
   - control-plane API：`POST /tasks/:id/deploy`、`GET /tasks/:id/deployments/latest`、`GET /tasks/:id/deployments` 均已附带 `taskSnapshot`。
   - web 能力：部署面板新增“交付快照”，展示 task status / verification / commit / plan / summary；部署历史同步展示 commit。
   - 验证：control-plane 测试 `41/41` 通过，web 测试 `6/6` 通过，构建通过，Docker/K8s smoke 已验证 snapshot 字段匹配并完成 sandbox 清理。
24. 已完成 Task AI 自然语言执行入口：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-ai-run-entry-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-ai-run-entry.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-ai-run-entry-summary.md`
   - control-plane API：`POST /tasks/:id/ai-run`
   - web 能力：新增“AI 输入 + AI 执行”入口，展示 planning strategy/command，执行后刷新 logs 与 workspace。
   - 验证：control-plane 测试 `44/44` 通过，web 测试 `7/7` 通过，Docker/K8s smoke 已验证 ai-run -> files/read -> sandbox delete 全链路。
25. 已完成 Web 前端结构优化（React + shadcn）：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-web-shadcn-optimization-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-web-shadcn-optimization.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-web-shadcn-optimization-summary.md`
   - 关键变更：完成 shadcn 组件迁移（Card/Button/Input/Textarea/Badge/Separator）、Tailwind v4 主题入口、删除旧 `styles.css`。
   - 验证：web 测试/构建通过，后端和 runtime-agent 回归通过。
26. 已完成 Task 部署详情视图：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-deployment-detail-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-deployment-detail.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-deployment-detail-summary.md`
   - control-plane API：新增 `GET /tasks/:id/deployments/:deploymentId`。
   - web 能力：部署历史记录支持点击并拉取目标 deployment 详情（message/logs/snapshot）。
   - 验证：control-plane 测试 `46/46` 通过，web 测试 `7/7` 通过，Docker/K8s smoke 已验证按 deploymentId 查询详情与 deploy-history 联动一致并完成 sandbox 清理。
27. 已完成 Task 中心工作流（多任务创建与切换）：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-center-workflow-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-center-workflow.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-center-workflow-summary.md`
   - web 能力：支持同项目创建后续 task、任务列表切换当前 task、并按选中 task 执行 AI/命令链路。
   - 验证：web 测试 `9/9` 通过，web 构建通过，control-plane 和 runtime-agent 回归通过。
28. 已完成前后端模块拆分（避免单文件堆积）：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-frontend-backend-modularization-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-frontend-backend-modularization.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-frontend-backend-modularization-summary.md`
   - 后端拆分：`server-context / parsers / ai-planning / deployments / task-execution / routes(task+sandbox)`，`server.ts` 收敛为装配入口。
   - 前端拆分：`project-list-panel / project-create-panel / project-workbench-panel / workbench-constants / workbench-formatters`，`App.tsx` 收敛为状态编排。
   - 关键行数变化：`apps/control-plane/src/server.ts 782 -> 66`；`apps/web/src/App.tsx 784 -> 477`。
   - 验证：control-plane 测试/构建、web 测试/构建、runtime-agent go test 通过；Docker/K8s smoke（task run-command -> files/read -> logs -> delete sandbox）通过。
29. 已完成 Task 对话时间线（AI Conversation Timeline）：
   - 设计文档：`docs/archive/2026-04/superpowers/specs/2026-04-28-task-conversation-timeline-design.md`
   - 执行 plan：`docs/archive/2026-04/superpowers/plans/2026-04-28-task-conversation-timeline.md`
   - 总结文档：`docs/archive/2026-04/summaries/2026-04-28-task-conversation-timeline-summary.md`
   - control-plane API：新增 `GET /tasks/:id/conversations`，支持按 task 拉取 `prompt/plan/command/result`。
   - web 能力：工作台新增“AI 对话”面板；task 切换和执行后自动刷新对话时间线。
   - 验证：control-plane 测试 `48/48` 通过，web 测试 `10/10` 通过，Docker/K8s smoke 已验证 ai-run 后对话四段链路可回看并完成 sandbox 清理。

### 最新一次验证（Task 对话时间线）

日期：2026-04-28

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 smoke：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/conversations?limit=10`
5. `DELETE /sandboxes/:sandboxId`

结果：

- 测试/构建全部 `exit code 0`
- smoke 关键输出：`messageCount=4`，`roles=[user,assistant,assistant,system]`，`kinds=[prompt,plan,command,result]`
- `assistantCommand=true`、`resultHasExitCode=true`
- sandbox 删除成功（清理脚本去掉 `DELETE` 的 JSON content-type 请求头后返回 200）。

页面可用性等价验证：

- 本轮未单独启用 Browser Use IAB；使用 React Testing Library 覆盖 AI 执行后“对话消息可见”路径，并完成前端测试与构建作为等价验证。

### 最新一次验证（前后端模块拆分）

日期：2026-04-28

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
docker build -t vibe-work-runtime-agent:local .
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 smoke：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（写入 `README.md`）
4. `GET /tasks/:id/files/read?path=README.md`
5. `GET /tasks/:id/logs?limit=10`
6. `DELETE /sandboxes/:sandboxId`

结果：

- 测试/构建全部 `exit code 0`
- smoke 结果：`taskStatus=succeeded`、`verificationStatus=passed`、`fileContent=module-split-smoke-2`
- sandbox 删除成功。

### 最新一次验证（Task 中心工作流）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：全部 exit code 0。

页面可用性验证：

- 通过 React Testing Library 覆盖“创建后续 task -> 自动选中 -> AI 执行命中新 task”完整路径；
- Browser Use IAB 本轮未单独启用，采用前端测试 + 构建作为等价验证。

### 最新一次验证（Task 部署详情）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：全部 exit code 0。

Docker/K8s smoke（已通过）：

1. `docker build -t vibe-work-runtime-agent:local .`
2. `CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start`
3. `POST /projects` -> `POST /projects/:id/tasks` -> `POST /tasks/:id/run-command`
4. `PATCH /tasks/:id` 后连续 `POST /tasks/:id/deploy` 两次
5. `GET /tasks/:id/deployments?limit=10`
6. `GET /tasks/:id/deployments/:deploymentId`
7. `DELETE /sandboxes/:sandboxId`

关键检查结果：

- `historyCount >= 2`：true
- `historyLatestIsSecond`：true
- `detailId == deploy2`：true
- `detailCommit == smoke-detail-commit-2`：true

### 最近一次主监督 Agent dry run

日期：2026-04-28

说明：Codex automation 工具当前提供创建、更新、查看和删除能力，没有暴露单独的“立即运行一次”动作。本轮已通过 `view` 确认 `vibe-work-agent` 自动化可被 app 渲染，并在当前线程手动执行同等心跳检查流程：

1. 读取 `AGENTS.md`。
2. 读取 `README.md`。
3. 扫描 `docs/superpowers/`、`docs/handover/`、`docs/summaries/`。
4. 执行 `git status --short -uall`。

结果：心跳检查流程可以完整执行；当前未提交变更均为本轮新增或更新的治理文档。

### 子智能体复核记录

日期：2026-04-28

只读子智能体已复核本轮治理文档，发现并已处理以下问题：

1. 强化执行链路代码变更必须执行 Docker 或 K8s 级验证的规则。
2. 调整 automation 状态表述，避免把 card 渲染检查误写成已观察实际 heartbeat 触发。
3. 在 `AGENTS.md` 中固化设计、plan、summary、测试和 handover 闭环。
4. 使用 `git status --short -uall` 记录未跟踪文件明细，并新增 `docs/superpowers/plans/README.md` 索引。

### 阶段提交与推送规则

日期：2026-04-28

用户新增要求：每个阶段完成之后都要提交并 push 代码。

当前规则已固化到：

- `AGENTS.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-agent-supervision-governance.md`
- `docs/archive/2026-04/summaries/2026-04-28-agent-supervision-governance-summary.md`

本阶段完成验证后，需要执行：

```bash
git add AGENTS.md README.md docs/handover/2026-04-28-coze-mvp-active-context.md docs/handover/README.md docs/archive/2026-04/summaries/2026-04-28-agent-supervision-governance-summary.md docs/summaries/README.md docs/archive/2026-04/superpowers/plans/2026-04-28-agent-supervision-governance.md docs/superpowers/plans/README.md docs/archive/2026-04/superpowers/specs/2026-04-28-agent-supervision-governance-design.md
git commit -m "docs: add agent supervision governance"
git push origin codex/coze-mvp-foundation
```

### 用户最终验收规则

日期：2026-04-28

用户明确要求：

- 需要一个 Agent 按规范制定计划并完成需求。
- 用户只需要最后校验结果。
- 最终目标是达到 Coze Code/Coze Coding 那种效果。
- 项目必须包含和用户交互的前后端产品，不仅是 Runtime Agent；页面实现、项目创建、任务/对话、文件/日志、预览和部署入口都属于目标范围。
- 如对 Coze 的实现和体验不清楚，直接用 Browser Use 打开 `https://code.coze.cn/home` 观察。

当前已执行：

- 更新 `vibe-work-agent` heartbeat automation prompt。
- 更新 `AGENTS.md`。
- 更新 `docs/archive/2026-04/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`。
- 新增 `docs/archive/2026-04/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`。
- 新增 `docs/archive/2026-04/superpowers/plans/2026-04-28-user-facing-product-scope.md`。
- 新增 `docs/archive/2026-04/summaries/2026-04-28-user-facing-product-scope-summary.md`。
- 更新 `README.md`、Coze 路线图、handover 和目录索引。

### 最近一次验证

日期：2026-04-28

本阶段验证 `apps/web` 用户前端工作台基础壳：

```bash
pnpm --filter @vibe-work/web test
```

结果：exit code 0，`Test Files 2 passed`、`Tests 2 passed`。

```bash
pnpm --filter @vibe-work/web build
```

结果：exit code 0，`tsc -p tsconfig.json && vite build` 成功。

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 27`、`pass 27`、`fail 0`。

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 执行成功。

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

本地页面验证：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
pnpm --filter @vibe-work/web dev --host 127.0.0.1 --port 5173
```

Browser Use 的 IAB 后端本轮未暴露可连接实例；已使用 React Testing Library + jsdom 与 Vite `/api` proxy HTTP smoke 进行等价验证。HTTP smoke 通过 Vite proxy 创建 project 和 initial task，返回：

```json
{
  "projectName": "前端主路径验证",
  "taskTitle": "生成初始版本",
  "projectsTotal": 1,
  "tasksTotal": 1,
  "proxyWorked": true
}
```

本阶段未修改 runtime-agent 或 K8s sandbox 执行链路，因此不新增 Docker/K8s 级验证。

本阶段验证用户交互前后端产品范围治理文档与自动化 prompt 更新：

```bash
git diff --check
```

结果：exit code 0。

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 27`、`pass 27`、`fail 0`。

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 执行成功。

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

说明：本阶段未修改前端页面代码，也未修改 sandbox 执行链路，因此不新增 Browser Use 页面验证或 Docker/K8s 级验证。后续 `apps/web` 前端阶段必须补充页面可用性验证。

本阶段最近一次完整执行链路验证为 `control-plane` Task 执行日志快照 API：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 27`、`pass 27`、`fail 0`。

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 执行成功。

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

结果：exit code 0，镜像 `vibe-work-runtime-agent:local` 构建成功。

Task logs snapshot K8s smoke test：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后通过 HTTP 创建 project、task，调用 `POST /tasks/:id/run-command`：

```json
{
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 120,
  "timeoutMs": 5000,
  "command": "printf hello-log-snapshot"
}
```

再调用 `GET /tasks/:id/logs?limit=5`。结果：exit code 0，返回 `task.status=succeeded`、`verificationStatus=passed`、`execution.stdout=hello-log-snapshot`、`logsTotal=1`、`hasExecLog=true`；生成 sandbox `9fabc5d8`，随后 `DELETE /sandboxes/9fabc5d8` 返回 `deleted=true`。

```bash
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

结果：exit code 0，create -> write -> exec -> logs -> delete 全链路通过。

### 最近一次验证（Task 工作区文件视图）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `control-plane`：`tests 30`、`pass 30`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 4 passed`
- `control-plane build` / `web build` / `runtime-agent go test` 均 exit code 0

Docker/K8s smoke：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `README.md` 与 `src/smoke.ts`）
4. `GET /tasks/:id/files/list?path=.`
5. `GET /tasks/:id/files/list?path=src`
6. `GET /tasks/:id/files/read?path=README.md`
7. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "runExitCode": 0,
  "rootItems": ["README.md", "src"],
  "srcItems": ["smoke.ts"],
  "readmeContent": "hello-file"
}
```

sandbox 删除成功：`deleted sandbox: 9cc99d6a`。

TTL GC K8s smoke test：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=1000 pnpm --filter @vibe-work/control-plane start
curl -sS -X POST http://127.0.0.1:8337/sandboxes \
  -H 'content-type: application/json' \
  -d '{"image":"vibe-work-runtime-agent:local","ttlSeconds":1}'
```

结果：等待 GC 后再次查询 sandbox 返回 404 / `SANDBOX_NOT_FOUND`；control-plane 日志记录 `scanned=1 expired=1 deleted=1 failed=0`。

### 最近一次验证（Task HTML 预览入口）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane`：`tests 33`、`pass 33`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 5 passed`
- `control-plane build` / `web build` / `runtime-agent go test` 均 exit code 0

Docker/K8s smoke：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `index.html`）
4. `GET /tasks/:id/preview`
5. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "projectId": "project_4ca0bfc4f7bf",
  "taskId": "task_87a3d0e4e72d",
  "sandboxId": "502a1034",
  "runExitCode": 0,
  "previewStatus": "ready",
  "previewEntryPath": "index.html",
  "markerFound": true
}
```

sandbox 删除成功：`DELETE /sandboxes/502a1034` 返回 200。

页面运行验证：

Browser Use IAB 后端本轮未暴露可连接实例；已按 Browser Use skill 初始化失败后采用等价验证：React Testing Library 覆盖点击“预览”后的 iframe `srcdoc`，并通过 Vite HTTP smoke 验证页面与 `/api` proxy 可用。

```json
{
  "pageStatus": 200,
  "appEntryFound": true,
  "proxyStatus": 200,
  "projectCount": 0
}
```

### 最近一次验证（Task 部署入口占位执行记录）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane`：`tests 37`、`pass 37`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 6 passed`
- `control-plane build` / `web build` / `runtime-agent go test` 均 exit code 0

Docker/K8s smoke：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `index.html`）
4. `POST /tasks/:id/deploy`
5. `GET /tasks/:id/deployments/latest`
6. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "projectId": "project_ebddf9a94bc0",
  "taskId": "task_4fdb67a0e6df",
  "sandboxId": "0c852444",
  "runExitCode": 0,
  "deploymentId": "deploy_333b5117ea25",
  "deploymentStatus": "ready",
  "deploymentTarget": "k8s-sandbox",
  "latestMatched": true,
  "logsCount": 3
}
```

sandbox 删除成功：`DELETE /sandboxes/0c852444` 返回 200。

页面可用性等价验证：

Browser Use IAB 后端本轮仍未暴露可连接实例；已通过 React Testing Library 覆盖“运行任务后点击部署并展示部署面板”路径。

### 最近一次验证（Task 部署历史列表）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane`：`tests 41`、`pass 41`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 6 passed`
- `control-plane build` / `web build` / `runtime-agent go test` 均 exit code 0

Docker/K8s smoke：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `index.html`）
4. `POST /tasks/:id/deploy`（两次）
5. `GET /tasks/:id/deployments?limit=10`
6. `GET /tasks/:id/deployments/latest`
7. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "projectId": "project_4c13e6b23f40",
  "taskId": "task_6858218b859d",
  "sandboxId": "886358aa",
  "runExit": 0,
  "deploy1": "deploy_8a768c9deb08",
  "deploy2": "deploy_9ff6ad2b2e50",
  "historyCount": 2,
  "historyFirst": "deploy_9ff6ad2b2e50",
  "historySecond": "deploy_8a768c9deb08",
  "latest": "deploy_9ff6ad2b2e50",
  "latestMatched": true
}
```

sandbox 删除成功：`DELETE /sandboxes/886358aa` 返回 200。

页面可用性等价验证：

Browser Use IAB 后端本轮仍未暴露可连接实例；已通过 React Testing Library 覆盖“部署后显示部署历史列表”路径。

### 最近一次验证（Task AI 入口 + shadcn 结构优化）

日期：2026-04-28

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane`：`tests 44`、`pass 44`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 7 passed`
- `control-plane build` / `web build` / `runtime-agent go test` 均 exit code 0

Docker/K8s smoke：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/files/read?path=index.html`
5. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "projectId": "project_b31ab6e58414",
  "taskId": "task_e8fa988bf59d",
  "sandboxId": "c484bd0d",
  "planningStrategy": "html_scaffold",
  "executionExitCode": 0,
  "filePath": "/workspace/index.html",
  "fileHasAiMarker": true,
  "deleteSuccess": true
}
```

说明：`ai-run` 生成的 `index.html` 已通过 task files API 读取并校验，sandbox 已完成删除。

页面可用性等价验证：

本轮可用工具集中未检索到 Browser Use 可调用接口；已通过 React Testing Library 覆盖创建项目、AI 执行、预览、部署、文件展示主路径，并完成前端构建与 Docker/K8s 执行链路 smoke。

### 最近一次验证（Java control-plane 富对话事件产出）

日期：2026-04-29

本轮目标：把项目内 AI 规划从旧 `prompt/plan/command/result` 进一步升级为更接近 Coze 对话式编程的语义化事件流。Java control-plane 在 `ai-chat`、`ai-run`、`ai-plan` 中统一写入：

- `assistant_thought`
- `planning_result`
- `command_suggestion`
- `code_reference`

前端已支持后端直接返回这些 kind，并保留旧消息映射兼容。

已执行最小回归：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

结果：

- `App.test.tsx`：5 tests passed。
- `control-plane-java`：6 tests passed，Maven reactor build success。

已执行完整回归：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

结果：

- `web test`：2 test files passed，13 tests passed。
- `web build`：TypeScript + Vite build success。
- `control-plane-java test`：6 tests passed，Maven reactor build success。
- `control-plane-java build`：Maven package success。
- `git diff --check`：exit code 0。

提交记录：

- commit：`25a4300`（`feat: emit rich planning conversation events`）
- 分支：`codex/coze-mvp-foundation`

### 下一步（继续向 Coze 风格产品体验收敛）

1. 在 Task 对话时间线基础上增加“计划确认后执行”模式，支持编辑命令再运行。
2. 对话消息引入持久化账本（替代内存 store），支持分页与跨进程回看。
3. 增强预览能力：支持刷新、指定入口文件、静态资源相对路径或后续端口代理。

## 二、重点约束

1. 用户要求：全程自主决策推进，不等待额外确认。
2. 用户要求：文档必须可中断接手，新的 chat 能快速接上。
3. 用户提醒：Go SDK 在 `dev` 目录。
   - 已确认存在：`/Users/yangyongxiang/Desktop/dev/go1.22.9/bin/go`
   - 文档与命令需显式支持该路径。

## 三、仓库关键路径

- `apps/control-plane-java/`
- `apps/web/`
- `apps/runtime-agent/`
- `deploy/k8s/`
- `examples/demo.sh`
- `docs/archive/2026-04/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-coze-style-roadmap-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-project-task-ledger-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-run-command-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-logs-snapshot-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-workspace-files-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-html-preview-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-placeholder-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-history-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-audit-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-ai-run-entry-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-web-shadcn-optimization-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-conversation-timeline-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-user-facing-product-scope-summary.md`
- `docs/archive/2026-04/summaries/2026-04-28-web-workbench-foundation-summary.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`

## 四、建议接手动作（命令）

在仓库根目录执行：

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
```

### 1) 安装 Node 依赖

```bash
pnpm install
```

### 2) 使用 dev 目录 Go SDK 进行测试/构建

```bash
export PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH"
go version
go test ./...   # 在 apps/runtime-agent 目录执行
```

### 3) 构建 runtime-agent 镜像（本地）

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

### 4) 启动 control-plane（Java）

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
pnpm run start:control-plane-java
```

### 5) 执行端到端 demo

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

## 五、已知风险

1. 当前 sandbox 生命周期由内存记录管理，control-plane 重启后会丢失映射；TTL GC 只能清理内存中可见的 sandbox（符合 MVP 预期，后续可改为持久化或 K8s label 扫描）。创建阶段 readiness 失败已做 best-effort cleanup，但如果 cleanup 本身失败，仍需人工或后续 K8s label 扫描兜底。
2. 路径防护为“绝对路径 + 相对路径约束”的最小实现，未做 symlink 级别强化。
3. k8s proxy 路径在不同发行版/网关配置下可能有行为差异；当前已做多路径回退，但仍建议在目标集群做一次 smoke test。

## 六、完成定义（本轮）

1. `runtime-agent` 单测与构建已通过（Go SDK 路径来自 `dev` 目录）。
2. `control-plane` 可启动并通过 kube-apiserver proxy 成功调用 runtime-agent。
3. `examples/demo.sh` 已完整跑通创建/写文件/执行命令/日志/销毁。
4. 文档可让新会话直接接手，无需重新调研上下文。
