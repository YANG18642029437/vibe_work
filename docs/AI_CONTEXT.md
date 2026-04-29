# AI 快速上下文

更新时间：2026-04-29  
当前分支：`codex/coze-mvp-foundation`  
当前基线：`a359b35 feat: add sse conversation streaming`

本文用于让新会话、子智能体和自动化任务用更少 token 接手项目。默认先读本文，再按任务读取少量细分文档；不要为了“了解项目”全量读取 `docs/superpowers/specs/`、`docs/superpowers/plans/`、`docs/summaries/`。

## 推荐读取顺序

1. `AGENTS.md`：项目硬规则、目录、提交推送、pi-agent 约束。
2. `docs/AI_CONTEXT.md`：当前文件，理解全貌、状态和文档地图。
3. `docs/handover/2026-04-28-coze-mvp-active-context.md`：需要最近阶段现场时再读。
4. `README.md`：需要完整索引、命令或状态长列表时再读。
5. 当前任务相关的 `spec + plan + summary`：只读同主题文件。

## 一句话定位

`vibe_work` 是本地实验项目，用来验证 Coze Code 风格的最小产品闭环：用户在前端创建项目并输入自然语言需求，Java control-plane 创建/复用 K8s sandbox，独立 `pi-agent` 负责 AI planning，容器内 `runtime-agent` 执行文件和命令操作，最后把对话事件、文件、日志、预览和部署记录回显给用户。

## 当前架构

```text
apps/web
  -> apps/control-plane-java
     -> apps/pi-agent              # AI planning / session / transcript / codeReferences / runtime events
     -> Kubernetes sandbox Pod
        -> apps/runtime-agent      # files / exec / logs in container workspace
  -> PostgreSQL / MyBatis-Plus     # project / task / conversation / deployment records
  -> Redis                         # 已有模块边界，保持 MVP 接入
```

## 用户主流程

1. 用户进入项目列表或项目工作台。
2. 前端通过 Java control-plane 创建项目、创建/切换 task。
3. 用户在项目级对话入口点击 `发送` 提交需求。
4. Java control-plane 调用 `apps/pi-agent` 生成 planning；失败时回退 rule-based planning。
5. Java control-plane 创建或复用 K8s sandbox，并通过 runtime-agent 写文件、执行命令、读日志。
6. 对话区通过 `GET /tasks/{id}/conversations/stream` SSE 优先接收事件；SSE 不可用时 busy 期间回退轮询。
7. 运行面板联动展示输出、日志、文件、预览、部署历史和部署详情。

## 模块职责

- `apps/web`：React + Vite + shadcn 工作台，负责项目/任务 UI、项目级 AI 对话、SSE 事件流、文件/日志/预览/部署入口。
- `apps/control-plane-java`：Java 21 Spring Boot 多模块控制面，负责 API、账本、任务编排、conversation events、deployment 记录、K8s sandbox 调度、pi-agent client。
- `apps/pi-agent`：独立 AI planning 服务，负责 `/healthz`、`POST /v1/planning/build`、provider/fallback、session/transcript、resource/tool registry、AgentSessionRuntime、结构化 `codeReferences`。
- `apps/runtime-agent`：Go 容器内 runtime agent，负责 workspace 文件读写、命令执行和日志快照。
- `deploy/k8s`：namespace、sandbox Pod 示例和部署模板。
- `examples`：端到端 demo 和样例任务。

## 已完成能力压缩版

- 治理闭环：主监督 Agent、设计/计划/总结/handover、验证记录、阶段 commit/push 规则已建立。
- Coze 调研：已观察 Coze Code 首页和项目工作台，并映射到项目创建、AI 对话、容器工作区、预览、部署、日志闭环。
- Sandbox MVP：控制面创建 K8s Pod，Pod 内 runtime-agent 提供 `/healthz`、`/files/write`、`/files/read`、`/files/list`、`/exec`、`/logs`。
- Task 基础链路：Project/Task 账本、执行元数据、命令执行、日志快照、workspace 文件、HTML 预览、部署占位、部署历史、部署审计、部署详情。
- 前端工作台：项目列表/创建、task 中心、AI 输入、文件视图、日志/输出、预览 iframe、部署入口、部署历史和详情。
- Java 迁移：早期 TS control-plane 已移除，主后端迁移为 Java 多模块工程，包含 common、postgres-mybatis、redis、sandbox-core、k8s、app。
- 数据与 SQL：PostgreSQL + MyBatis-Plus 已落地；复杂查询约定放在 `resources/mapper/*.xml`，不要在 Java 里堆复杂 SQL。
- 配置治理：根目录 `.env` 和 `.env.example` 已建立，常用脚本优先通过 `scripts/with-env.sh` 加载。
- AI planning：已支持 `ai-plan`、`ai-run`、项目级 `ai-chat`、先规划后执行、计划确认后执行。
- pi-agent 独立化：AI provider、prompt/schema/fallback 从 Java 抽到 `apps/pi-agent`；Java 只通过 `PI_AGENT_BASE_URL` 调用并保留 fallback。
- pi-agent 架构：参考 `pi-mono` 和 Coze CLI 模板，已有 session/transcript、resource loader、tool registry、event bus、AgentSessionRuntime、runtime metadata。
- 对话事件：已支持 `assistant_thought`、`planning_result`、`command_suggestion`、`runtime_command`、`runtime_output`、`test_result`、`deployment_event`、`file_read_event`、`code_reference`。
- 实时体验：项目对话已接入 SSE，`EventSource` 优先订阅增量事件，失败时回退 1s 轮询。
- 入口收敛：主界面常驻 `发送`；`计划确认执行` 仅在 `planPending` 时展示；调试能力收纳到高级调试。

## 当前边界与风险

- `apps/pi-agent` 已是 pi-mono 风格 headless 小闭环，但还不是完整 pi-mono 平台；不要把它退回 Java prompt 代码，也不要一次性照搬完整复杂平台。
- 当前 SSE 推送的是 conversation 事件，不是 runtime stdout/stderr 逐行流式回传。
- 部署仍是 MVP 占位记录，不是真实云发布系统。
- sandbox Pod 可能因 TTL、调试或任务绑定而较多；清理前确认是否仍有 task 依赖。
- runtime workspace 文件和日志跟 sandbox 生命周期强相关，sandbox 删除后不能假定仍可读取。
- 文档数量已经很大；新增长期文档前优先更新本文或 README 索引，避免继续碎片化。

## 文档地图

### 必读入口

- `AGENTS.md`：协作规则、目录约定、pi-agent 与 pi-mono 约束、提交推送要求。
- `docs/AI_CONTEXT.md`：本快速上下文。
- `docs/handover/2026-04-28-coze-mvp-active-context.md`：最近阶段活跃接手上下文。
- `README.md`：完整项目介绍、当前内容索引、状态长列表、配置和命令。

### 外部调研

- `docs/research/2026-04-28-coze-code-home-observation.md`：Coze Code 首页入口、信息结构、对本项目的最小映射。
- `docs/research/2026-04-28-coze-code-implementation-logic.md`：从体验反推 Coze 工作台、控制面、sandbox/devbox、预览、部署和日志实现逻辑。
- `docs/research/2026-04-28-coze-coding-workflow-summary.md`：Coze Coding 项目工作台、容器工作区、编辑和持续开发流程。
- `docs/summaries/2026-04-29-coze-project-workspace-experience-summary.md`：项目内部对话式编程工作台体验和差距。

### 治理与产品路线

同主题通常有三件套：`docs/superpowers/specs/*-design.md`、`docs/superpowers/plans/*.md`、`docs/summaries/*-summary.md`。

- `2026-04-28-agent-supervision-governance`：主监督 Agent、文档链路、验证留痕。
- `2026-04-28-user-final-acceptance-governance`：用户默认只做最终验收，Agent 自主推进。
- `2026-04-28-coze-style-roadmap`：Coze 风格目标路线图。
- `2026-04-28-user-facing-product-scope`：产品范围必须覆盖前端体验，不只做底层 API。

### Sandbox 与 runtime

- `2026-04-28-runtime-sandbox-design`：K8s runtime sandbox MVP 总设计。
- `2026-04-28-control-plane-ttl-gc`：sandbox TTL 自动 GC。
- `2026-04-28-task-run-command`：按 task 创建/复用 sandbox 并执行命令。
- `2026-04-28-task-logs-snapshot`：按 task 读取 runtime-agent 日志。
- `2026-04-28-task-workspace-files`：按 task 查看 workspace 文件。
- `2026-04-28-task-html-preview`：读取 `index.html` 并生成预览入口。

### Project / Task / Deployment API

- `2026-04-28-project-task-ledger`：Project / Task 账本 API。
- `2026-04-28-task-execution-metadata`：task 状态、plan、summary、sandbox、验证状态、commit hash。
- `2026-04-28-task-deploy-placeholder`：部署入口占位记录。
- `2026-04-28-task-deploy-history`：部署历史列表。
- `2026-04-28-task-deploy-audit`：部署审计快照。
- `2026-04-28-task-deployment-detail`：部署详情视图。
- `2026-04-28-task-center-workflow`：多任务创建与切换。

### Web 工作台

- `2026-04-28-web-workbench-foundation`：用户前端工作台基础壳。
- `2026-04-28-web-shadcn-optimization`：React + shadcn 结构优化。
- `2026-04-28-frontend-backend-modularization`：前后端模块拆分。
- `2026-04-29-web-structure-convention-reference`：参考 `skill-hub-admin` 的前端目录拆分规范。
- `2026-04-29-project-conversation-workspace`：项目对话式工作台结构重构。
- `2026-04-29-project-conversation-entry-simplification`：项目对话入口收敛与实时刷新。

### Java control-plane

- `2026-04-29-java-control-plane-migration`：Java control-plane 初始迁移。
- `2026-04-29-java-multi-module-architecture`：Java 多模块、PostgreSQL、MyBatis-Plus、Redis、Sandbox/K8s 分层。
- `2026-04-29-java-ai-provider-integration`：早期 Java AI provider 接入；现长期方向是 AI 逻辑迁到 `apps/pi-agent`。
- `2026-04-29-java-http-client-common`：统一 HTTP 调用工具。
- `2026-04-29-mybatis-plus-sql-convention`：简单 CRUD 用 MyBatis-Plus，复杂 SQL 放 XML mapper。
- `2026-04-29-env-centralization`：`.env` 配置集中管理。

### AI / pi-agent

- `2026-04-28-task-ai-run-entry`：Task 自然语言执行入口。
- `2026-04-29-task-ai-plan-entry`：Task 先规划后执行入口。
- `2026-04-29-task-plan-confirm-run`：计划确认后执行模式。
- `2026-04-29-pi-agent-integration`：独立 `apps/pi-agent` planning 服务接入。
- `2026-04-29-pi-agent-code-reference-integration`：结构化 `codeReferences` 从 pi-agent 到 Java conversation events。
- `2026-04-29-pi-agent-session-transcript-bootstrap`：`sessionKey` 和 JSONL transcript。
- `2026-04-29-pi-agent-coding-agent-bootstrap`：resource loader、tool registry、event bus、coding-agent host。
- `2026-04-29-pi-agent-agent-session-runtime-refactor`：AgentSessionRuntime / SDK 风格重构。

### 对话事件与实时体验

- `2026-04-28-task-conversation-timeline`：Task 对话时间线。
- `2026-04-29-project-ai-chat-entry`：项目级 AI 对话入口。
- `2026-04-29-project-conversation-event-stream`：结构化项目对话事件流展示。
- `2026-04-29-runtime-panel-event-linkage`：事件驱动运行面板 tab 联动。
- `2026-04-29-control-plane-rich-conversation-events`：Java 产出富对话事件。
- `2026-04-29-task-file-read-event-sync`：打开 workspace 文件后同步写入 `file_read_event`。
- `2026-04-29-project-conversation-sse-live-stream`：项目对话 SSE 实时流，当前基线已完成并推送。

## 按任务读文档

- 改 `apps/web`：读 Web 工作台、对话事件、SSE、前端结构规范相关文档。
- 改 `apps/control-plane-java`：读 Java control-plane、Task API、conversation events、MyBatis SQL 规范相关文档。
- 改 `apps/pi-agent`：读 pi-agent integration、code reference、session transcript、coding-agent bootstrap、AgentSessionRuntime 文档；必要时参考 `pi-mono`。
- 改 sandbox/runtime：读 runtime sandbox、task run command、workspace files、logs、TTL GC，并做 Docker 或 K8s 级验证。
- 做产品体验：读 Coze research、project conversation workspace、entry simplification、event stream、runtime panel linkage。
- 只看当前进度：读本文 + active handover；不要读所有 summary。

## 常用命令

```bash
# 加载 .env 后运行 Java 测试/构建
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java

# pi-agent
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run dev:pi-agent

# web
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run dev:web

# 健康检查
curl -fsS http://127.0.0.1:8337/healthz
curl -fsS http://127.0.0.1:5173/api/healthz

# 文档/空白检查
git diff --check
```

## 接手结论

后续 AI 不需要一次性加载所有 `docs`。本文已经把 2026-04-28 到 2026-04-29 的研究、设计、计划、总结和 handover 压缩成可导航地图。除非当前任务要修改某条链路，否则先读本文、`AGENTS.md` 和必要的最近 handover 就够了。
