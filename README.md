# vibe_work

`vibe_work` 是一个本地实验项目，用于验证“Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 agent-bridge + Codex/Claude 长连接对话”的最小产品闭环。

## 快速读取

新会话不要全量扫描 `docs`。推荐顺序：

1. `AGENTS.md`
2. `docs/AI_CONTEXT.md`
3. `docs/domains/README.md`
4. 当前任务相关的 1 到 2 个 `docs/domains/*.md`
5. 必要时再读取 `docs/archive/2026-04/` 原始明细

## 当前架构

```text
apps/web
  -> apps/control-plane-java
     -> OpenSandbox lifecycle / files / ports
        -> sandbox container
           -> apps/agent-bridge
              -> Codex CLI / Claude SDK
     -> apps/pi-agent (暂保留，不在新主链路)
  -> PostgreSQL / MyBatis-Plus
  -> Redis
```

## 模块

- `apps/web/`：React + Vite + shadcn 用户工作台，承载项目、任务、AI 对话、事件流、文件、预览、部署和日志。
- `apps/control-plane-java/`：Java 21 Spring Boot 多模块控制面，负责 API、项目/会话账本、SSE 转发、deployment、OpenSandbox 适配和 pi-agent client。
- `apps/agent-bridge/`：容器内 Node.js 桥接服务，负责 Codex CLI / Claude SDK 会话、事件归一化、SSE 推流、断线重放和中断。
- `apps/pi-agent/`：独立 AI planning 服务，负责 provider/fallback、session/transcript、resource/tool registry、AgentSessionRuntime 和结构化 `codeReferences`。
- `apps/runtime-agent/`：旧 Go runtime-agent，后续由 OpenSandbox execd 和 `apps/agent-bridge` 替代，暂不接新主链路。
- `deploy/k8s/`：K8s namespace、sandbox Pod 示例和部署模板。
- `deploy/opensandbox/`：OpenSandbox 容器镜像、agent-bridge 运行入口和后续 server 侧部署模板。
- `examples/`：端到端 demo 和样例任务。

## 文档入口

- `docs/AI_CONTEXT.md`：AI 快速加载上下文。
- `docs/domains/`：长期主题文档，默认从这里读项目能力。
- `docs/research/README.md`：外部参考与竞品调研索引。
- `docs/handover/2026-04-28-coze-mvp-active-context.md`：活跃接手上下文。
- `docs/handover/2026-04-30-agent-bridge-mvp-handover.md`：agent-bridge MVP 当前接手上下文。
- `docs/summaries/2026-04-30-agent-bridge-mvp-summary.md`：agent-bridge MVP 阶段总结与验证记录。
- `docs/superpowers/specs/2026-04-30-opensandbox-agent-session-no-task-design.md`：去 task 后的 OpenSandbox agent session 设计。
- `docs/superpowers/plans/2026-04-30-opensandbox-agent-bridge-providers.md`：Codex / Claude provider 和推流实施计划。
- `docs/archive/2026-04/`：历史 spec / plan / summary / research 原始归档，只在审计或追溯时读取。
- `docs/superpowers/specs/`、`docs/superpowers/plans/`、`docs/summaries/`：后续新阶段可临时落地细分文档，阶段完成后应合并回 `docs/domains/` 并归档。

## 当前能力概览

- OpenSandbox 目标链路：control-plane 创建/恢复 sandbox，容器内运行 agent-bridge，Codex/Claude 事件通过 SSE 回传页面。
- 容器内 agent-bridge MVP：支持 `POST /v1/sessions`、`POST /v1/sessions/{id}/messages`、`GET /v1/sessions/{id}/events/stream`、中断、事件重放和 Codex/Claude provider。
- Project / Agent Session 账本：后续以项目、agent session、sandbox binding、deployment snapshot 为核心，产品层删除 task。
- 用户工作台：项目创建、AI 对话、文件、输出、日志、预览、部署历史和详情。
- AI planning：`ai-plan`、`ai-run`、项目级 `ai-chat`、计划确认执行、Java fallback 和独立 pi-agent。
- 对话事件：结构化 conversation events、文件读取事件、code reference、运行面板联动和 SSE 增量推送。
- pi-agent：session/transcript、resource loader、tool registry、runtime events、AgentSessionRuntime，并持续对齐 `pi-mono` 的可验证小闭环；新 OpenSandbox 主链路阶段先保留不用。

更多细节见 `docs/domains/*.md`。

## 本地配置

复制模板并按本机环境调整：

```bash
cp .env.example .env
```

`.env` 已被 `.gitignore` 忽略，不应提交。常用脚本优先通过 `scripts/with-env.sh` 加载 `.env`。

## 常用命令

```bash
# Java control-plane
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm run start:control-plane-java

# pi-agent
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run dev:pi-agent

# agent-bridge
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build
bash ./examples/opensandbox-agent-bridge-smoke.sh

# web
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run dev:web

# demo / health
bash ./scripts/with-env.sh pnpm run demo
curl -fsS http://127.0.0.1:8337/healthz
curl -fsS http://127.0.0.1:5173/api/healthz
```

## 工作约束

- 修改前先看 `git status --short --untracked-files=all`，不要覆盖未提交现场。
- 涉及 sandbox 执行链路的变更必须做 Docker 或 K8s 级验证，无法执行时要记录原因。
- AI provider key 不进前端；OpenSandbox 主链路由 control-plane 从 `.env` / Secret 读取后注入 sandbox 环境，容器内 `apps/agent-bridge` 使用环境变量调用 Codex/Claude。
- 新文档优先沉淀到 `docs/domains/`，避免重新制造大量散碎文档。
