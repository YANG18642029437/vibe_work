# AI 快速上下文

更新时间：2026-04-30
当前分支：`codex/open-sandbox-replacement`

本文用于让新会话、子智能体和自动化任务用更少 token 接手项目。默认先读本文，再按任务读取 `docs/domains/` 下的少量主题文档；不要为了“了解项目”全量读取 `docs/archive/`、`docs/superpowers/` 或 `docs/summaries/`。

## 推荐读取顺序

1. `AGENTS.md`：项目硬规则、目录、提交推送、pi-agent 约束。
2. `docs/AI_CONTEXT.md`：当前文件，理解全貌、状态和文档地图。
3. `docs/domains/README.md`：长期主题文档索引。
4. 当前任务相关的 1 到 2 个 `docs/domains/*.md`。
5. `docs/handover/2026-04-28-coze-mvp-active-context.md`：需要最近现场时再读。
6. `docs/archive/2026-04/`：只有需要原始 spec / plan / summary / research 细节时再读。

## 一句话定位

`vibe_work` 正在从旧的 task + K8s runtime-agent MVP，迁移到 OpenSandbox + 容器内 `agent-bridge` + Codex/Claude agent session。目标是产品层删除 task，消息和 transcript 留在容器内，control-plane 只保存 project、agent session、sandbox 路由和部署元数据。

## 当前目标架构

```text
apps/web
  -> apps/control-plane-java
     -> OpenSandbox lifecycle / files / ports
        -> sandbox container
           -> apps/agent-bridge
              -> codex exec/resume 或 codex app-server
              -> @anthropic-ai/claude-agent-sdk
           -> /workspace
     -> PostgreSQL / MyBatis-Plus
        -> projects
        -> agent_sessions
        -> deployments
```

旧的 `apps/pi-agent` 暂时保留但不进入新主链路；`apps/runtime-agent` 进入废弃路线。

## 新目标用户主流程

1. 用户进入项目列表或项目工作台。
2. 前端通过 Java control-plane 创建项目和 agent session。
3. 用户在单一 composer 中发送自然语言需求。
4. control-plane 创建/恢复 OpenSandbox sandbox，并调用容器内 `agent-bridge`。
5. `agent-bridge` 调 Codex/Claude，输出 bridge event。
6. 页面通过 `GET /agent-sessions/{sessionId}/events/stream` 接收 SSE，渲染成 turn-based 对话。
7. 文件、日志、预览和部署入口后续改为 agent session API。

## 模块职责

- `apps/web`：React + Vite + shadcn 工作台，目标改为项目/agent session UI、turn-based AI 对话、SSE 事件流、文件/日志/预览/部署入口。
- `apps/control-plane-java`：Java 21 Spring Boot 多模块控制面，目标只保存 project / agent_session / deployment 元数据，并代理 OpenSandbox 与 `agent-bridge`。
- `apps/pi-agent`：独立 AI planning 服务，负责 `/healthz`、`POST /v1/planning/build`、provider/fallback、session/transcript、resource/tool registry、AgentSessionRuntime、结构化 `codeReferences`。
- `apps/agent-bridge`：容器内 TypeScript 服务，已具备 health、session、message、SSE replay/live、Codex exec provider、Claude SDK provider 的第一版 MVP。
- `apps/runtime-agent`：Go 容器内 runtime agent，旧链路组件，进入废弃路线。
- `deploy/k8s`：namespace、sandbox Pod 示例和部署模板。
- `examples`：端到端 demo 和样例任务。

## 主题文档地图

- `docs/domains/governance-and-roadmap.md`：交付治理、最终验收规则、Coze 风格路线图和产品范围。
- `docs/domains/coze-code-research.md`：Coze Code / Coze Coding 体验调研与实现逻辑反推。
- `docs/domains/sandbox-runtime.md`：K8s sandbox、runtime-agent、命令执行、日志、文件与预览。
- `docs/domains/task-api-and-deployment.md`：Project / Task 账本、执行元数据、任务中心和部署生命周期。
- `docs/domains/ai-task-planning.md`：Task / Project 级 AI 规划、执行和计划确认链路。
- `docs/domains/project-conversation-workspace.md`：项目对话式工作台、事件流、运行面板联动和 SSE。
- `docs/domains/control-plane-java.md`：Java control-plane 迁移、多模块、配置、MyBatis 与 HTTP 工具。
- `docs/domains/pi-agent-architecture.md`：独立 pi-agent、pi-mono 对齐、session、transcript、tool/resource/runtime。
- `docs/domains/web-workbench.md`：Web 工作台基础、shadcn 优化、前后端拆分和前端结构规范。

## 已完成能力压缩版

- 治理闭环：主监督 Agent、设计/计划/总结/handover、验证记录、阶段 commit/push 规则已建立。
- Coze 调研：已观察 Coze Code 首页和项目工作台，并映射到项目创建、AI 对话、容器工作区、预览、部署、日志闭环。
- Sandbox MVP：控制面创建 K8s Pod，Pod 内 runtime-agent 提供 `/healthz`、`/files/write`、`/files/read`、`/files/list`、`/exec`、`/logs`。
- PV + Git 基础闭环：sandbox 按 `projectId` 复用 PVC 挂载 `/workspace`，新 sandbox 自动执行 git bootstrap。
- Task 基础链路：Project/Task 账本、执行元数据、命令执行、日志快照、workspace 文件、HTML 预览、部署占位、部署历史、部署审计、部署详情。
- 前端工作台：项目列表/创建、task 中心、AI 输入、文件视图、日志/输出、预览 iframe、部署入口、部署历史和详情。
- Java 迁移：早期 TS control-plane 已移除，主后端迁移为 Java 多模块工程，包含 common、postgres-mybatis、redis、sandbox-core、k8s、app。
- AI planning：已支持 `ai-plan`、`ai-run`、项目级 `ai-chat`、先规划后执行、计划确认后执行。
- agent session control-plane：Java 已新增 `project -> agent session -> message -> SSE` no-task API，并保存 `vw_agent_sessions` 元数据。
- OpenSandbox 官方 SDK：Java `OpenSandboxClient` 已从手写 REST 切换到官方 `com.alibaba.opensandbox:sandbox:1.0.9`，并使用 bridge `/healthz` 作为 sandbox ready 判定。
- pi-agent 独立化：AI provider、prompt/schema/fallback 从 Java 抽到 `apps/pi-agent`；Java 只通过 `PI_AGENT_BASE_URL` 调用并保留 fallback。
- pi-agent 演进策略：保留现有 HTTP 服务壳（`/healthz`、`/v1/planning/build`），逐步引入 `pi-mono` 包替换内部 provider/runtime，不做整屋替换。
- 实时体验：项目对话已接入 SSE，`EventSource` 优先订阅增量事件，失败时回退 1s 轮询。
- 文档收敛：历史 spec / plan / summary / research 已合并为 `docs/domains/` 主题文档，原始明细归档到 `docs/archive/2026-04/`。

## 当前边界与风险

- 开始工作前必须看 `git status --short --untracked-files=all`，当前可能存在其他人或自动流程的未提交现场。
- 新目标不新增 `agent_messages` / `agent_events` 数据库表，Codex/Claude 消息和 transcript 留在容器内。
- `apps/agent-bridge` 当前是第一版本地 MVP，还没有接入 Java control-plane 和 Web 主链路。
- `apps/agent-bridge` 已接入 Java control-plane，本地模式已能通过 HTTP + SSE 跑通；Web 主界面仍未切到新 API。
- `apps/control-plane-java` 接 OpenSandbox 时，需要显式钉住 `kotlinx-serialization-json-jvm` 与 `kotlinx-serialization-core-jvm` 的 `1.9.0`，否则 Spring Boot BOM 会降级到 `1.6.3` 并触发官方 SDK `AbstractMethodError`。
- `apps/pi-agent` 已是 pi-mono 风格 headless 小闭环，但还不是完整 pi-mono 平台。
- `apps/pi-agent` 工具边界已收敛为 sandbox-aware：read/write/bash/logs 语义应映射到 control-plane task API，不应直接落到宿主机执行。
- 当前 SSE 推送的是 conversation 事件，不是 runtime stdout/stderr 逐行流式回传。
- 部署仍是 MVP 占位记录，不是真实云发布系统。
- 本机直接跑 `agent-bridge` 时，如果 `codex` 不在 Node 进程 PATH 内，需要显式设置 `AGENT_BRIDGE_CODEX_COMMAND`。
- sandbox Pod 可能因 TTL、调试或任务绑定而较多；清理前确认是否仍有 task 依赖。
- runtime 日志跟 sandbox 生命周期强相关；workspace 文件在同项目 PVC 上可复用，但仍缺少删除/重命名/快照管理。

## 常用命令

```bash
# Java control-plane
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java

# agent-bridge
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build
bash ./examples/opensandbox-agent-bridge-smoke.sh

# pi-agent
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build

# web
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build

# health / whitespace
curl -fsS http://127.0.0.1:8337/healthz
curl -fsS http://127.0.0.1:5173/api/healthz
git diff --check
```

## 接手结论

后续 AI 不需要一次性加载所有 `docs`。本文和 `docs/domains/` 已经把 2026-04-28 到 2026-04-29 的研究、设计、计划、总结和 handover 压缩成可导航地图。除非当前任务要追溯原始验证记录，否则不要读取 `docs/archive/2026-04/`。
