# vibe_work

`vibe_work` 是一个本地实验项目，用于实现“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的最小可运行原型。

## 当前目标

第一版采用 K8s Pod 原生方案，并逐步补齐用户可操作的前后端工作台：

```text
用户前端工作台
  -> 项目创建、项目列表、自然语言/AI 对话、任务中心、文件/日志、预览、部署入口
  -> Java control-plane API
  -> Kubernetes API 创建 sandbox Pod
  -> Pod 内运行 Go runtime-agent
  -> 控制面调用 runtime-agent 写文件、读文件、执行命令、读取日志
  -> 控制面删除 sandbox Pod
```

这个项目不是直接替代 Gas Town、LinkWork 或 Coze Code，而是先验证一个更小但完整的产品闭环：用户能通过前端创建项目和任务，主 Agent 能通过控制面调度独立容器 sandbox，最终把文件、日志、预览、部署和阶段结果回显给用户。

## 参考方向

- Coze Runtime：云端 Agent 与容器 runtime-agent 分离。
- Coze Code / Coze Coding：项目创建、AI 对话、容器工作区、预览、部署和日志闭环。
- pi-mono：`apps/pi-agent` 后续 runtime/session/tools/resources/Dashboard 架构的一手参考，重点关注 `@mariozechner/pi-ai`、`pi-agent-core`、`pi-coding-agent` 和 Agent Host 分层。
- LinkWork：Workstation / Instance / Task，K8s 容器隔离，一岗位一镜像。
- Gas Town：任务账本、工作流、长期 crew 与临时 worker 的协作思路。

## 当前内容

- `AGENTS.md`：项目执行规则和维护边界。
- `docs/AI_CONTEXT.md`：AI 快速加载上下文，汇总当前架构、流程、风险和文档地图；新会话优先读取它以减少 token。
- `docs/superpowers/specs/2026-04-28-runtime-sandbox-design.md`：K8s Sandbox MVP 设计文档。
- `docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`：主监督 Agent、定时任务、文档闭环和验证留痕机制设计文档。
- `docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`：Coze 风格最终目标路线图设计文档。
- `docs/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md`：control-plane sandbox TTL 自动 GC 设计文档。
- `docs/superpowers/specs/2026-04-28-project-task-ledger-design.md`：Project / Task 账本 API 设计文档。
- `docs/superpowers/specs/2026-04-28-task-execution-metadata-design.md`：Task 执行元数据 API 设计文档。
- `docs/superpowers/specs/2026-04-28-task-run-command-design.md`：Task 最小命令执行编排设计文档。
- `docs/superpowers/specs/2026-04-28-task-logs-snapshot-design.md`：Task 执行日志快照 API 设计文档。
- `docs/superpowers/specs/2026-04-28-task-workspace-files-design.md`：Task 工作区文件视图设计文档。
- `docs/superpowers/specs/2026-04-28-task-html-preview-design.md`：Task HTML 预览入口设计文档。
- `docs/superpowers/specs/2026-04-28-task-deploy-placeholder-design.md`：Task 部署入口占位执行记录设计文档。
- `docs/superpowers/specs/2026-04-28-task-deploy-history-design.md`：Task 部署历史列表设计文档。
- `docs/superpowers/specs/2026-04-28-task-deploy-audit-design.md`：Task 部署审计快照设计文档。
- `docs/superpowers/specs/2026-04-28-task-deployment-detail-design.md`：Task 部署详情视图设计文档。
- `docs/superpowers/specs/2026-04-28-task-center-workflow-design.md`：Task 中心工作流（多任务创建与切换）设计文档。
- `docs/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`：用户交互前后端产品范围设计文档。
- `docs/superpowers/specs/2026-04-28-web-workbench-foundation-design.md`：用户前端工作台基础壳设计文档。
- `docs/superpowers/specs/2026-04-28-task-ai-run-entry-design.md`：Task AI 自然语言执行入口设计文档。
- `docs/superpowers/specs/2026-04-28-web-shadcn-optimization-design.md`：Web 前端结构优化（React + shadcn）设计文档。
- `docs/superpowers/specs/2026-04-28-frontend-backend-modularization-design.md`：前后端模块拆分设计文档。
- `docs/superpowers/specs/2026-04-28-task-conversation-timeline-design.md`：Task 对话时间线设计文档。
- `docs/superpowers/specs/2026-04-29-java-control-plane-migration-design.md`：Java control-plane 迁移设计文档。
- `docs/superpowers/specs/2026-04-29-java-multi-module-architecture-design.md`：Java 多模块架构改造（PostgreSQL + MyBatis-Plus / Redis / Sandbox / K8s / Lombok）设计文档。
- `docs/superpowers/specs/2026-04-29-java-ai-provider-integration-design.md`：Java AI Provider 接入与 sandbox 写权限修复设计文档（OpenAI Compatible）。
- `docs/superpowers/specs/2026-04-29-env-centralization-design.md`：配置集中管理设计文档（`.env`）。
- `docs/superpowers/specs/2026-04-29-mybatis-plus-sql-convention-design.md`：Java MyBatis-Plus SQL 规范设计文档。
- `docs/superpowers/specs/2026-04-29-web-structure-convention-reference-design.md`：Web 前端文件拆分规范对齐（参考 skill-hub-admin）设计文档。
- `docs/superpowers/specs/2026-04-29-java-http-client-common-design.md`：Java HTTP 调用公共工具类抽离设计文档。
- `docs/superpowers/specs/2026-04-29-task-ai-plan-entry-design.md`：Task AI 先规划后执行入口设计文档。
- `docs/superpowers/specs/2026-04-29-pi-agent-integration-design.md`：`pi-agent` 独立 Agent 服务接入设计文档。
- `docs/superpowers/specs/2026-04-29-task-plan-confirm-run-design.md`：Task 计划确认后执行模式设计文档。
- `docs/superpowers/specs/2026-04-29-project-conversation-workspace-design.md`：项目对话式工作台结构重构设计文档。
- `docs/superpowers/specs/2026-04-29-project-ai-chat-entry-design.md`：项目级 AI 对话入口设计文档。
- `docs/superpowers/specs/2026-04-29-project-conversation-event-stream-design.md`：项目对话事件流展示设计文档。
- `docs/superpowers/specs/2026-04-29-project-conversation-sse-live-stream-design.md`：项目对话 SSE 实时流设计文档。
- `docs/superpowers/specs/2026-04-29-runtime-panel-event-linkage-design.md`：项目对话事件驱动运行面板联动设计文档。
- `docs/superpowers/specs/2026-04-29-control-plane-rich-conversation-events-design.md`：Java control-plane 富对话事件产出设计文档。
- `docs/superpowers/specs/2026-04-29-task-file-read-event-sync-design.md`：Task 文件读取事件同步设计文档。
- `docs/superpowers/specs/2026-04-29-task-workspace-storage-management-design.md`：Task 工作空间存储管理设计文档。
- `docs/superpowers/specs/2026-04-29-pi-agent-code-reference-integration-design.md`：pi-agent 结构化 code_reference 集成设计文档。
- `docs/superpowers/specs/2026-04-29-pi-agent-session-transcript-bootstrap-design.md`：pi-agent session/transcript 启动闭环设计文档。
- `docs/superpowers/specs/2026-04-29-pi-agent-coding-agent-bootstrap-design.md`：pi-agent coding-agent bootstrap 重构设计文档。
- `docs/superpowers/specs/2026-04-29-pi-agent-agent-session-runtime-refactor-design.md`：pi-agent AgentSession Runtime 重构设计文档。
- `docs/superpowers/plans/README.md`：执行计划目录索引。
- `docs/superpowers/plans/2026-04-28-agent-supervision-governance.md`：主监督 Agent 与交付治理执行计划。
- `docs/superpowers/plans/2026-04-28-coze-style-roadmap.md`：Coze 风格最终目标路线图执行计划。
- `docs/superpowers/plans/2026-04-28-control-plane-ttl-gc.md`：control-plane sandbox TTL 自动 GC 执行计划。
- `docs/superpowers/plans/2026-04-28-project-task-ledger.md`：Project / Task 账本 API 执行计划。
- `docs/superpowers/plans/2026-04-28-task-execution-metadata.md`：Task 执行元数据 API 执行计划。
- `docs/superpowers/plans/2026-04-28-task-run-command.md`：Task 最小命令执行编排执行计划。
- `docs/superpowers/plans/2026-04-28-task-logs-snapshot.md`：Task 执行日志快照 API 执行计划。
- `docs/superpowers/plans/2026-04-28-task-workspace-files.md`：Task 工作区文件视图执行计划。
- `docs/superpowers/plans/2026-04-28-task-html-preview.md`：Task HTML 预览入口执行计划。
- `docs/superpowers/plans/2026-04-28-task-deploy-placeholder.md`：Task 部署入口占位执行记录执行计划。
- `docs/superpowers/plans/2026-04-28-task-deploy-history.md`：Task 部署历史列表执行计划。
- `docs/superpowers/plans/2026-04-28-task-deploy-audit.md`：Task 部署审计快照执行计划。
- `docs/superpowers/plans/2026-04-28-task-deployment-detail.md`：Task 部署详情视图执行计划。
- `docs/superpowers/plans/2026-04-28-task-center-workflow.md`：Task 中心工作流（多任务创建与切换）执行计划。
- `docs/superpowers/plans/2026-04-28-user-facing-product-scope.md`：用户交互前后端产品范围执行计划。
- `docs/superpowers/plans/2026-04-28-web-workbench-foundation.md`：用户前端工作台基础壳执行计划。
- `docs/superpowers/plans/2026-04-28-task-ai-run-entry.md`：Task AI 自然语言执行入口执行计划。
- `docs/superpowers/plans/2026-04-28-web-shadcn-optimization.md`：Web 前端结构优化（React + shadcn）执行计划。
- `docs/superpowers/plans/2026-04-28-frontend-backend-modularization.md`：前后端模块拆分执行计划。
- `docs/superpowers/plans/2026-04-28-task-conversation-timeline.md`：Task 对话时间线执行计划。
- `docs/superpowers/plans/2026-04-29-java-control-plane-migration.md`：Java control-plane 初始迁移执行计划。
- `docs/superpowers/plans/2026-04-29-java-multi-module-architecture.md`：Java 多模块架构改造执行计划。
- `docs/superpowers/plans/2026-04-29-java-ai-provider-integration.md`：Java AI Provider 接入执行计划（OpenAI Compatible）。
- `docs/superpowers/plans/2026-04-29-env-centralization.md`：配置集中管理执行计划（`.env`）。
- `docs/superpowers/plans/2026-04-29-mybatis-plus-sql-convention.md`：Java MyBatis-Plus SQL 规范执行计划。
- `docs/superpowers/plans/2026-04-29-web-structure-convention-reference.md`：Web 前端文件拆分规范对齐（参考 skill-hub-admin）执行计划。
- `docs/superpowers/plans/2026-04-29-java-http-client-common.md`：Java HTTP 调用公共工具类抽离执行计划。
- `docs/superpowers/plans/2026-04-29-task-ai-plan-entry.md`：Task AI 先规划后执行入口执行计划。
- `docs/superpowers/plans/2026-04-29-pi-agent-integration.md`：`pi-agent` 独立 Agent 服务接入执行计划。
- `docs/superpowers/plans/2026-04-29-task-plan-confirm-run.md`：Task 计划确认后执行模式执行计划。
- `docs/superpowers/plans/2026-04-29-project-conversation-workspace.md`：项目对话式工作台结构重构执行计划。
- `docs/superpowers/plans/2026-04-29-project-ai-chat-entry.md`：项目级 AI 对话入口执行计划。
- `docs/superpowers/plans/2026-04-29-project-conversation-event-stream.md`：项目对话事件流展示执行计划。
- `docs/superpowers/plans/2026-04-29-project-conversation-sse-live-stream.md`：项目对话 SSE 实时流执行计划。
- `docs/superpowers/plans/2026-04-29-runtime-panel-event-linkage.md`：项目对话事件驱动运行面板联动执行计划。
- `docs/superpowers/plans/2026-04-29-control-plane-rich-conversation-events.md`：Java control-plane 富对话事件产出执行计划。
- `docs/superpowers/plans/2026-04-29-task-file-read-event-sync.md`：Task 文件读取事件同步执行计划。
- `docs/superpowers/plans/2026-04-29-task-workspace-storage-management.md`：Task 工作空间存储管理执行计划。
- `docs/superpowers/plans/2026-04-29-pi-agent-code-reference-integration.md`：pi-agent 结构化 code_reference 集成执行计划。
- `docs/superpowers/plans/2026-04-29-pi-agent-session-transcript-bootstrap.md`：pi-agent session/transcript 启动闭环执行计划。
- `docs/superpowers/plans/2026-04-29-pi-agent-coding-agent-bootstrap.md`：pi-agent coding-agent bootstrap 重构执行计划。
- `docs/superpowers/plans/2026-04-29-pi-agent-agent-session-runtime-refactor.md`：pi-agent AgentSession Runtime 重构执行计划。
- `docs/summaries/README.md`：需求完成总结目录索引。
- `docs/summaries/2026-04-28-agent-supervision-governance-summary.md`：主监督 Agent 与交付治理设置总结。
- `docs/summaries/2026-04-28-coze-style-roadmap-summary.md`：Coze 风格最终目标路线图总结。
- `docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md`：control-plane sandbox TTL 自动 GC 完成总结。
- `docs/summaries/2026-04-28-task-execution-metadata-summary.md`：Task 执行元数据 API 完成总结。
- `docs/summaries/2026-04-28-task-run-command-summary.md`：Task 最小命令执行编排完成总结。
- `docs/summaries/2026-04-28-task-logs-snapshot-summary.md`：Task 执行日志快照 API 完成总结。
- `docs/summaries/2026-04-28-task-workspace-files-summary.md`：Task 工作区文件视图完成总结。
- `docs/summaries/2026-04-28-task-html-preview-summary.md`：Task HTML 预览入口完成总结。
- `docs/summaries/2026-04-28-task-deploy-placeholder-summary.md`：Task 部署入口占位执行记录完成总结。
- `docs/summaries/2026-04-28-task-deploy-history-summary.md`：Task 部署历史列表完成总结。
- `docs/summaries/2026-04-28-task-deploy-audit-summary.md`：Task 部署审计快照完成总结。
- `docs/summaries/2026-04-28-task-deployment-detail-summary.md`：Task 部署详情视图完成总结。
- `docs/summaries/2026-04-28-task-center-workflow-summary.md`：Task 中心工作流（多任务创建与切换）完成总结。
- `docs/summaries/2026-04-28-user-facing-product-scope-summary.md`：用户交互前后端产品范围治理总结。
- `docs/summaries/2026-04-28-web-workbench-foundation-summary.md`：用户前端工作台基础壳完成总结。
- `docs/summaries/2026-04-28-task-ai-run-entry-summary.md`：Task AI 自然语言执行入口完成总结。
- `docs/summaries/2026-04-28-web-shadcn-optimization-summary.md`：Web 前端结构优化（React + shadcn）完成总结。
- `docs/summaries/2026-04-28-frontend-backend-modularization-summary.md`：前后端模块拆分完成总结。
- `docs/summaries/2026-04-28-task-conversation-timeline-summary.md`：Task 对话时间线完成总结。
- `docs/summaries/2026-04-29-java-multi-module-architecture-summary.md`：Java 多模块架构改造完成总结。
- `docs/summaries/2026-04-29-java-ai-provider-integration-summary.md`：Java AI Provider 接入与 sandbox 写权限修复总结。
- `docs/summaries/2026-04-29-env-centralization-summary.md`：配置集中管理总结（`.env`）。
- `docs/summaries/2026-04-29-mybatis-plus-sql-convention-summary.md`：Java MyBatis-Plus SQL 规范落地总结。
- `docs/summaries/2026-04-29-web-structure-convention-reference-summary.md`：Web 前端文件拆分规范对齐（参考 skill-hub-admin）完成总结。
- `docs/summaries/2026-04-29-java-http-client-common-summary.md`：Java HTTP 调用公共工具类抽离完成总结。
- `docs/summaries/2026-04-29-task-ai-plan-entry-summary.md`：Task AI 先规划后执行入口完成总结。
- `docs/summaries/2026-04-29-pi-agent-integration-summary.md`：`pi-agent` 独立 Agent 服务接入完成总结。
- `docs/summaries/2026-04-29-task-plan-confirm-run-summary.md`：Task 计划确认后执行模式完成总结。
- `docs/summaries/2026-04-29-coze-project-workspace-experience-summary.md`：Coze 项目内部对话式编程工作台体验总结。
- `docs/summaries/2026-04-29-project-conversation-workspace-summary.md`：项目对话式工作台结构重构完成总结。
- `docs/summaries/2026-04-29-project-ai-chat-entry-summary.md`：项目级 AI 对话入口完成总结。
- `docs/summaries/2026-04-29-remove-ts-control-plane-summary.md`：移除 TypeScript control-plane 完成总结。
- `docs/summaries/2026-04-29-project-conversation-event-stream-summary.md`：项目对话事件流展示完成总结。
- `docs/summaries/2026-04-29-project-conversation-sse-live-stream-summary.md`：项目对话 SSE 实时流完成总结。
- `docs/summaries/2026-04-29-runtime-panel-event-linkage-summary.md`：项目对话事件驱动运行面板联动完成总结。
- `docs/summaries/2026-04-29-control-plane-rich-conversation-events-summary.md`：Java control-plane 富对话事件产出完成总结。
- `docs/summaries/2026-04-29-task-file-read-event-sync-summary.md`：Task 文件读取事件同步完成总结。
- `docs/summaries/2026-04-29-task-workspace-storage-management-summary.md`：Task 工作空间存储管理完成总结。
- `docs/summaries/2026-04-29-pi-agent-code-reference-integration-summary.md`：pi-agent 结构化 code_reference 集成完成总结。
- `docs/summaries/2026-04-29-pi-agent-session-transcript-bootstrap-summary.md`：pi-agent session/transcript 启动闭环完成总结。
- `docs/summaries/2026-04-29-pi-agent-coding-agent-bootstrap-summary.md`：pi-agent coding-agent bootstrap 重构完成总结。
- `docs/summaries/2026-04-29-pi-agent-agent-session-runtime-refactor-summary.md`：pi-agent AgentSession Runtime 重构完成总结。
- `docs/research/2026-04-28-coze-coding-workflow-summary.md`：Coze Coding 项目工作台体验总结，记录项目管理、AI 对话、容器工作区、预览和部署闭环。
- `docs/research/2026-04-28-coze-code-home-observation.md`：通过 Browser Use 观察 Coze Code 首页后的体验结构记录。
- `docs/handover/2026-04-28-coze-mvp-active-context.md`：可中断接手文档，记录当前进度、运行命令、阻塞点和下一步。
- `apps/control-plane-java/`：Java 控制面（JDK 21）多模块实现，包含 `common/postgres-mybatis/redis/sandbox-core/k8s/app`。
- `apps/pi-agent/`：独立 AI planning 服务，负责 `/healthz`、`/v1/planning/build`、provider 调用、prompt/schema/fallback 与后续对齐 pi-mono 的 pi resources/runtime/session/tools/Dashboard 扩展。
- `apps/web/`：React + Vite + shadcn 用户前端工作台，负责项目创建、任务/对话、日志、预览和部署入口。
- `apps/web/README.md`：前端目录分层与开发规范（参考 `skill-hub-admin`）。
- `apps/runtime-agent/`：Go runtime-agent，负责容器内文件操作、命令执行、日志返回。
- `deploy/k8s/`：K8s 命名空间与 sandbox Pod 示例清单。
- `examples/demo.sh`：端到端 MVP 演示脚本。
- `docs/research/2026-04-28-coze-code-implementation-logic.md`：Coze Code 实现逻辑反推，记录工作台、控制面 API、sandbox/devbox、预览、部署、日志和对 `vibe_work` MVP 的映射。

## 本地配置（`.env`）

1. 复制模板：

```bash
cp .env.example .env
```

2. 修改 `.env` 中本机配置（如 `DB_PASSWORD`、`JAVA_HOME`、`PI_AGENT_API_KEY`）。
3. 常用命令会自动加载 `.env`：
   - `pnpm run test:control-plane-java`
   - `pnpm run build:control-plane-java`
   - `pnpm run start:control-plane-java`
   - `pnpm run dev:pi-agent`
   - `pnpm run dev:web`
   - `pnpm run demo`

说明：`.env` 已被 `.gitignore` 忽略，不会提交到仓库；请只提交 `.env.example`。

## 当前状态

项目进入 MVP 开发阶段，核心骨架已创建：

- `runtime-agent` API 路由已落地：`/healthz`、`/files/write`、`/files/read`、`/files/list`、`/exec`、`/logs`
- `control-plane-java` API 路由已落地：`/sandboxes`、`/sandboxes/:id/*`
- `control-plane-java` Project / Task 账本 API 已落地：`/projects`、`/projects/:id/tasks`、`/tasks/:id`
- `control-plane-java` Task 执行元数据 API 已落地：`PATCH /tasks/:id`，可记录 task 状态、plan、summary、sandbox、验证状态和阶段 commit。
- `control-plane-java` Task 最小执行编排 API 已落地：`POST /tasks/:id/run-command`，可创建或复用 sandbox 执行一条命令并回写 task 状态。
- `control-plane-java` Task 执行日志快照 API 已落地：`GET /tasks/:id/logs`，可按 task 读取绑定 sandbox 的 runtime-agent 日志。
- `control-plane-java` Task 工作区文件 API 已落地：`GET /tasks/:id/files/list`、`GET /tasks/:id/files/read`，可按 task 读取绑定 sandbox 的 workspace 文件列表与内容。
- `control-plane-java` Task HTML 预览 API 已落地：`GET /tasks/:id/preview`，可按 task 读取绑定 sandbox 的 `index.html` 并返回 ready/missing 预览状态。
- `control-plane-java` Task 部署入口 API 已落地：`POST /tasks/:id/deploy`、`GET /tasks/:id/deployments/latest`，可按 task 生成并读取部署占位记录。
- `control-plane-java` Task 部署历史 API 已落地：`GET /tasks/:id/deployments`，支持按 task 回看部署历史并按 `limit` 返回。
- `control-plane-java` Task 部署审计快照已落地：deployment 记录新增 `taskSnapshot`，固化 `taskStatus`、`verificationStatus`、`planPath`、`summaryPath`、`commitHash`。
- `control-plane-java` Task 部署详情 API 已落地：`GET /tasks/:id/deployments/:deploymentId`，支持按 task 查询单条 deployment 详情。
- `control-plane-java` Task AI 规划入口已落地：`POST /tasks/:id/ai-plan`，支持先返回 planning（不执行命令），并写入 `prompt/plan` 对话记录。
- `control-plane-java` Task AI 执行入口已落地：`POST /tasks/:id/ai-run`，支持 pi-agent 规划（失败回退 rule-based）并返回 `planning + execution`。
- `control-plane-java` 项目级 AI 对话入口已落地：`POST /projects/:id/ai-chat`，支持直接在项目上下文发送需求并自动创建/切换 task。
- `control-plane-java` AI 规划链路已启用富对话事件：`ai-chat`、`ai-run`、`ai-plan` 会写入 `assistant_thought`、`planning_result`、`command_suggestion` 和保守推断的 `code_reference`。
- `control-plane-java` 已完成多模块拆分：`control-plane-common`、`control-plane-postgres-mybatis`、`control-plane-redis`、`control-plane-sandbox-core`、`control-plane-k8s`、`control-plane-app`，并完成 PostgreSQL + MyBatis-Plus 替换与 Docker/K8s 链路验证。
- `control-plane-java` 已增加 MyBatis-Plus SQL 规范：复杂查询优先迁移到 `resources/mapper/*.xml`，并已将 Deployment / TaskConversation 代表性复杂查询迁移到 XML。
- `control-plane-java` 已新增 HTTP 公共工具类 `HttpClientSupport`，并将 `AiPlanningSupport` 外部 AI 调用迁移为统一工具类调用。
- `apps/pi-agent` 已新增 headless planning API：`GET /healthz`、`POST /v1/planning/build`，支持 rule-based / mock / OpenAI-compatible provider fallback。
- `control-plane-java` 已新增 `PiAgentPlanningClient`，当 `PI_AGENT_ENABLED=true` 时 `ai-plan/ai-run` 优先通过 `apps/pi-agent` 获取 planning，Java 只保留 rule-based 兜底。
- `control-plane-java` 已支持消费 `pi-agent` 结构化 `codeReferences`，规划阶段 `code_reference` 事件优先由 `pi-agent` 提供文件引用，不再只依赖 command 猜测。
- `apps/pi-agent` 已新增 session/transcript 启动闭环：`/v1/planning/build` 支持 `sessionKey`，并按 `PI_AGENT_TRANSCRIPT_DIR` 将 planning 追加写入 JSONL transcript。
- `apps/pi-agent` 已新增 coding-agent bootstrap 内部边界：`CodingAgentHost` 统一编排 session、resource、tool registry、runtime events 和 planning 落盘，响应新增兼容的 `runtime` 元数据。
- `runtime-agent` 已增加 workspace 可写性探测与 `/tmp/workspace` 回退，修复部分 sandbox 场景下的写入权限问题。
- 已新增根目录 `.env` 统一配置入口（本地使用）与 `.env.example` 模板（可提交），并为常用启动脚本接入自动加载。
- 已把最终范围明确为用户交互前后端产品，后续阶段必须推进 `apps/web` 工作台和支撑页面的后端 API，不能只停留在 Runtime Agent 或底层 sandbox。
- `apps/web` 用户前端工作台已补齐文件视图：任务运行后自动刷新文件列表，支持点击文件读取内容。
- `apps/web` 用户前端工作台已启用工作空间写入管理：支持编辑已打开文件并保存，支持输入路径新建文件，写入链路统一走 `POST /tasks/:id/files/write`。
- `apps/web` 用户前端工作台已启用预览入口：有 sandbox 的 task 可点击“预览”，将 task preview API 返回的 HTML 渲染到 iframe。
- `apps/web` 用户前端工作台已启用部署入口：有 sandbox 的 task 可点击“部署”，并展示部署占位状态和日志。
- `apps/web` 用户前端工作台已启用部署历史列表：部署后显示“部署历史（N）”，并在 task 切换时自动刷新。
- `apps/web` 用户前端工作台已启用部署审计展示：部署面板展示 commit、plan、summary、verification 快照，历史记录同步展示 commit。
- `apps/web` 用户前端工作台已启用部署详情切换：可点击部署历史记录并拉取目标 deployment 详情（message/logs/snapshot）。
- `apps/web` 用户前端工作台已启用 AI 执行入口：支持自然语言触发 task 执行并展示 planning strategy/command。
- `apps/web` 用户前端工作台已启用 AI 生成计划入口：支持先生成 planning 并回填 command，再按需选择“运行任务”或“AI 执行”。
- `apps/web` 用户前端工作台已启用计划确认后执行：`AI 生成计划` 后进入“待确认”状态，支持编辑命令并点击“确认并执行计划”再触发执行。
- `apps/web` 用户前端工作台已启用任务中心迭代：支持创建后续 task、切换当前 task，并按选中 task 执行 AI/命令链路。
- `control-plane-java` 已启用 Task 对话时间线 API：`GET /tasks/:id/conversations`，可回看 prompt/plan/command/result。
- `apps/web` 用户前端工作台已启用 AI 对话面板：按 task 展示 prompt/plan/command/result 时间线。
- `apps/web` 已完成项目对话式工作台结构重构：项目侧边栏承载项目/后台任务流水，主区域拆分为项目对话、工作区文件和运行面板，运行面板使用 shadcn Tabs 展示预览/部署/输出/日志。
- `apps/web` 项目对话面板已启用项目级 `发送` 入口：无需先手动创建 task，可直接触发 AI 对话并回写任务流水、文件、日志和对话。
- `apps/web` 项目对话面板已启用结构化对话事件流：将 prompt/plan/command/result 渲染为 `user_message`、`planning_result`、`runtime_command`、`runtime_output`、`test_result` 等事件卡片。
- `apps/web` 项目对话事件流已支持后端直接返回语义化 kind：`assistant_thought`、`command_suggestion`、`code_reference`、`file_read_event`、`runtime_output`、`test_result`、`deployment_event`。
- `apps/web` 项目对话已接入 `EventSource` 实时订阅：优先通过 `GET /tasks/{id}/conversations/stream` 接收增量事件，SSE 不可用时 busy 期间回退轮询。
- `control-plane-java` Task 文件读取链路已写入 `file_read_event`：`GET /tasks/{id}/files/read` 成功后追加 `path/source` 事件，支持项目对话回看文件读取动作。
- `apps/web` 运行面板已启用事件联动：对话最新事件为 `runtime_output/test_result` 时自动切到“输出”tab，部署相关事件自动切到“部署”tab。
- `apps/web` 已完成 React + shadcn 结构优化：统一组件体系和主题样式入口。
- `apps/web` 已完成参考 `skill-hub-admin` 的文件拆分规范对齐：`App` 入口壳 + `pages/hooks/lib/types/components` 分层，并新增 `apps/web/README.md` 约束开发规范。
- 已完成前后端模块拆分：Java control-plane 拆分为 Maven 多模块，web 工作台拆分为 panel 组件与常量/格式化模块。
- 已补充 K8s 资源模板与 demo 脚本
- 已完成 Coze Code 首页观察，并已推进到 task 级 sandbox 命令执行编排。
- 历史 `apps/control-plane`（TypeScript）已移除，后端主链路统一为 Java `apps/control-plane-java`。

仍待完成内容见 `docs/handover/2026-04-28-coze-mvp-active-context.md`。

最新验证状态（2026-04-29）：

- 已通过本地端到端 demo（create -> write -> exec -> logs -> delete）。
- 控制面已改为通过 kube-apiserver proxy 调用 runtime-agent，避免本地 k8s 对 Pod/NodePort 直连限制带来的阻塞。
- 已创建主监督 Agent heartbeat automation：`vibe-work-agent`，配置为每 1 分钟唤醒当前线程检查上下文、推进任务并维护文档/测试记录；当前已完成 automation card 渲染检查和等价 dry run，下一次实际 heartbeat 触发后继续在 handover 中留痕。
- 已通过 TTL GC K8s smoke test：创建 `ttlSeconds=1` 的 sandbox 后，后台 GC 删除成功，再查询返回 `SANDBOX_NOT_FOUND`。
- 已通过 task-files Docker/K8s smoke：任务执行生成 `README.md` 与 `src/smoke.ts`，`/tasks/:id/files/list` 与 `/tasks/:id/files/read` 读取成功并删除 sandbox。
- 已通过 task-preview Docker/K8s smoke：任务执行生成 `index.html`，`GET /tasks/:id/preview` 返回 `ready` 且 HTML 包含 `preview-smoke` 标记，随后删除 sandbox。
- 已通过 task-deploy Docker/K8s smoke：任务执行后调用 `POST /tasks/:id/deploy` 与 `GET /tasks/:id/deployments/latest`，返回 `ready` 且 latest 记录匹配，随后删除 sandbox。
- 已通过 task-deploy-history Docker/K8s smoke：同一 task 连续 deploy 两次后，`GET /tasks/:id/deployments` 返回 2 条且顺序正确，`GET /tasks/:id/deployments/latest` 与历史首条一致，随后删除 sandbox。
- 已通过 project-conversation-event-stream 前端与 Java 回归：`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`，并通过 `curl` 验证本地 Java `/healthz` 与 Vite `/api/projects` 代理链路。
- 已通过 project-conversation-sse-live-stream 前后端回归：`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`git diff --check`，覆盖 mapper 增量查询、SSE 接口编译链路与前端订阅兜底逻辑。
- 已通过 runtime-panel-event-linkage 前端与 Java 回归：`pnpm --filter @vibe-work/web test -- App.test.tsx`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run build:control-plane-java`、`git diff --check`；`pnpm run test:control-plane-java` 在沙箱内首次受限后，提权重跑通过。
- 已通过 control-plane-rich-conversation-events 前端与 Java 回归：`pnpm --filter @vibe-work/web test -- App.test.tsx`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`git diff --check` 通过，覆盖后端富事件写入与前端语义化 kind 渲染。
- 已通过 task-file-read-event-sync 前端与 Java 回归：`pnpm run test:control-plane-java`、`pnpm --filter @vibe-work/web test -- App.test.tsx`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run build:control-plane-java`、`git diff --check` 通过，覆盖 `files/read` 产出 `file_read_event` 与前端即时刷新对话流。
- 已通过 task-workspace-storage-management 前后端回归：`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`git diff --check` 通过，覆盖 `tasks/{id}/files/write`、工作台“保存/新建文件”交互与对话事件回写。
- 已通过 pi-agent-code-reference-integration 前端与 Java 回归：`pnpm --filter @vibe-work/pi-agent test/build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`git diff --check` 通过，覆盖 `codeReferences -> PiAgentPlanningClient -> code_reference` 事件链路。
- 已通过 pi-agent-session-transcript-bootstrap 前端与 Java 回归：`pnpm --filter @vibe-work/pi-agent test/build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`git diff --check` 通过，覆盖 `sessionKey -> transcript JSONL -> Java 请求透传` 链路。
- 已通过 pi-agent-coding-agent-bootstrap 前端与 Java 回归：`pnpm --filter @vibe-work/pi-agent test/build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`git diff --check` 通过，覆盖 `CodingAgentHost -> runtime metadata -> pi-style session entries` 链路。
- 已通过 pi-agent-agent-session-runtime-refactor 前端与 Java 回归：`pnpm --filter @vibe-work/pi-agent test/build`、`pnpm run test:control-plane-java`、`pnpm run build:control-plane-java`、`pnpm --filter @vibe-work/web test`、`pnpm --filter @vibe-work/web build`、`git diff --check` 通过，覆盖 `AgentSessionRuntime -> turn lifecycle events -> planning/runtime metadata` 链路。
- 已通过 task-deploy-audit Docker/K8s smoke：任务执行后回写 task 元数据再 deploy，`deployment.taskSnapshot` 与 latest/history 的 `commitHash/planPath/summaryPath` 均匹配预期并完成 sandbox 清理。
- 已通过 task-deployment-detail Docker/K8s smoke：同一 task 连续 deploy 两次后，`GET /tasks/:id/deployments/:deploymentId` 返回目标记录详情，且 `taskSnapshot.commitHash` 与第二次 deploy 回写值一致。
- 已通过 task-ai-run-entry Docker/K8s smoke：`POST /tasks/:id/ai-run` 生成 `index.html` 并可通过 `GET /tasks/:id/files/read` 读取，随后删除 sandbox。
- 已通过 task-conversation-timeline Docker/K8s smoke：`POST /tasks/:id/ai-run` 后，`GET /tasks/:id/conversations` 返回 `prompt/plan/command/result` 四段消息并完成 sandbox 清理。
- 已通过 task-ai-plan-entry 本机验证：`POST /tasks/:id/ai-plan` 对应的 Java/Web 测试与构建通过（`web test/build`、`mvn test/package`）。
- 已通过 pi-agent 本机验证：`pnpm --filter @vibe-work/pi-agent test/build`、Java `mvn test` 已通过，`PiAgentPlanningClient` 成功/失败回退测试通过。
- 已通过 task-plan-confirm-run 本机验证：`web test/build` 通过，新增用例覆盖“先计划、后确认执行”链路。
- 已通过 project-ai-chat-entry 本机验证：`web App.test.tsx` 用例通过，覆盖项目级 `发送 -> /projects/:id/ai-chat -> 自动切换 task` 链路。
- 已通过 Java-only control-plane 验证：`pnpm run test:control-plane-java` 与 `pnpm run build:control-plane-java` 通过，确认 TS control-plane 删除后主链路可用。
