# AI Project Docs Initialization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 初始化 `vibe_work` 的 AI 友好项目文档体系，让后续 AI 可以从全局入口、模块清单、模块文档包和机器索引快速理解仓库。

**Architecture:** 文档体系分为全局入口、模块清单、3 个核心模块文档包和 `docs/.ai` 机器索引。`deploy/opensandbox` 与 `examples` 只作为支撑目录被引用，不创建独立 `docs/modules/*` 包。

**Tech Stack:** Markdown 文档、YAML 机器索引、现有 Java/TypeScript/React 项目结构。

---

## Spec

- Design: `docs/superpowers/specs/2026-05-08-ai-project-docs-initialization-design.md`
- Project skill: `skills/ai-project-docs/SKILL.md`

## File Map

Create:

- `docs/INDEX.md`：AI 友好文档总入口，说明当前主线、阅读顺序、历史文档边界和支撑目录。
- `docs/MODULES.md`：3 个核心模块的表格索引，以及 `deploy/opensandbox`、`examples`、`scripts` 支撑目录说明。
- `docs/.ai/module-index.yaml`：只登记 `control-plane`、`agent-dialog`、`web` 三个核心模块。
- `docs/modules/control-plane/README.md`：control-plane 首读入口。
- `docs/modules/control-plane/ARCHITECTURE.md`：control-plane Maven 模块、边界和约束。
- `docs/modules/control-plane/FLOWS.md`：control-plane 创建项目、创建/恢复 session、preview、smoke 流程。
- `docs/modules/agent-dialog/README.md`：agent-dialog 首读入口。
- `docs/modules/agent-dialog/ARCHITECTURE.md`：agent-dialog route/session/provider/event/workspace/security 结构。
- `docs/modules/agent-dialog/FLOWS.md`：agent-dialog session、消息、SSE、文件、transcript、approval 流程。
- `docs/modules/web/README.md`：web 首读入口。
- `docs/modules/web/ARCHITECTURE.md`：web 页面、组件、hooks、API client、event reducer 结构。
- `docs/modules/web/FLOWS.md`：web 项目创建、工作台、SSE、消息、文件、preview 流程。

Modify:

- `README.md`：在“当前内容”中登记 `docs/INDEX.md`、`docs/MODULES.md`、`docs/modules/`、`docs/.ai/module-index.yaml`。

Do not create:

- `docs/modules/deploy-opensandbox/`
- `docs/modules/examples-smoke/`

## Task 1: Global AI Docs Index

**Files:**

- Create: `docs/INDEX.md`
- Create: `docs/MODULES.md`
- Create: `docs/.ai/module-index.yaml`

- [x] **Step 1: Create directory skeleton**

Run:

```bash
mkdir -p .ai docs/modules/control-plane docs/modules/agent-dialog docs/modules/web
```

Expected: command exits with code 0.

- [x] **Step 2: Create `docs/INDEX.md`**

Create `docs/INDEX.md` with these facts:

```markdown
# 文档索引

## 当前主线

`vibe_work` 当前主线是 Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 agent-dialog + Codex/Claude coding agent。

当前事实入口以 `README.md`、本文档、`docs/MODULES.md`、`docs/modules/*` 和最新执行计划的已完成项为准。`docs/superpowers/specs/` 记录设计来源，不能直接等同于全部已实现能力。

## 推荐阅读顺序

1. `README.md`：项目目标、当前状态、本地运行和 smoke 命令。
2. `docs/INDEX.md`：文档总入口和当前事实边界。
3. `docs/MODULES.md`：核心模块职责、入口、命令和依赖。
4. `docs/modules/<module-id>/README.md`：目标模块首读入口。
5. `docs/modules/<module-id>/ARCHITECTURE.md`：目标模块结构和边界。
6. `docs/modules/<module-id>/FLOWS.md`：目标模块核心流程。
7. `docs/superpowers/specs/` 与 `docs/superpowers/plans/`：设计和实施计划。
8. `docs/summaries/` 与 `docs/handover/`：历史任务总结和交接。

## 当前事实与历史文档边界

- `README.md` 和 `docs/modules/*` 用于快速理解当前项目形态。
- `docs/superpowers/specs/` 是设计依据，部分内容可能描述目标态或历史方案。
- `docs/superpowers/plans/` 的勾选项反映执行进度，但以代码和最新模块文档交叉校验。
- `docs/summaries/` 和 `docs/handover/` 用于解释历史任务为什么这样改。

## 核心模块

- `control-plane`：Java 后台控制面，管理项目、session、sandbox 生命周期和 OpenSandbox SDK 边界。
- `agent-dialog`：容器内 runtime 服务，管理 provider、session、SSE、workspace 文件、transcript 和 approval。
- `web`：React 工作台，承载项目管理、三栏工作台、agent-dialog 直连、文件树和 preview 面板。

## 支撑目录

- `deploy/opensandbox/`：OpenSandbox 镜像和启动脚本，不单独建立模块文档包。
- `examples/`：端到端 smoke 和验收脚本，不单独建立模块文档包。
- `scripts/`：本地环境和命令包装脚本。
- `skills/ai-project-docs/`：项目内 AI 文档维护 skill。

## 常用文档入口

- 模块清单：`docs/MODULES.md`
- 机器索引：`docs/.ai/module-index.yaml`
- Control-plane 文档：`docs/modules/control-plane/README.md`
- Agent-dialog 文档：`docs/modules/agent-dialog/README.md`
- Web 文档：`docs/modules/web/README.md`
```

- [x] **Step 3: Create `docs/MODULES.md`**

Create `docs/MODULES.md` with a module table containing only `control-plane`, `agent-dialog`, and `web`. Include support directories in a separate section.

```markdown
# 模块清单

## 核心模块

| 模块 | 路径 | 语言 | 类型 | 职责 | 入口 | 常用命令 | 文档 |
|---|---|---|---|---|---|---|---|
| `control-plane` | `apps/control-plane` | Java | backend control-plane | 管理项目、session、sandbox 生命周期；通过 OpenSandbox 官方 JVM SDK 管理 sandbox；向 Web 下发 agent-dialog endpoint 和 runtime 信息 | `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java` | `bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test` | `docs/modules/control-plane/README.md` |
| `agent-dialog` | `apps/agent-dialog` | TypeScript | runtime service | 容器内 Agent Dialog；对接 Codex app-server、Claude SDK、fake provider；输出统一事件流并提供 workspace 文件、transcript、approval API | `apps/agent-dialog/src/index.ts` | `pnpm --dir apps/agent-dialog test`; `pnpm --dir apps/agent-dialog typecheck` | `docs/modules/agent-dialog/README.md` |
| `web` | `apps/web` | TypeScript / React | frontend workbench | 项目管理首页和项目工作台；直连 control-plane 与 agent-dialog；展示 chat、文件树、preview、approval | `apps/web/src/main.tsx` | `pnpm --dir apps/web test`; `pnpm --dir apps/web typecheck`; `pnpm --dir apps/web build` | `docs/modules/web/README.md` |

## 模块依赖

| 模块 | 依赖 | 说明 |
|---|---|---|
| `web` | `control-plane`, `agent-dialog` | 通过 control-plane 创建/恢复项目 session，再直接访问 agent-dialog 的浏览器 API |
| `control-plane` | OpenSandbox, `agent-dialog` endpoint | 负责 sandbox 生命周期和 agent-dialog session 创建，不代理消息、SSE、文件读取 |
| `agent-dialog` | Codex app-server, Claude SDK, fake provider | 在 sandbox 内管理 agent runtime 和统一事件流 |

## 支撑目录

| 路径 | 用途 | 说明 |
|---|---|---|
| `deploy/opensandbox/` | OpenSandbox 镜像、Dockerfile 和启动脚本 | 作为 OpenSandbox 运行支撑目录引用，不建立 `docs/modules/deploy-opensandbox/` |
| `examples/` | smoke 脚本和端到端验收 | 作为验收支撑目录引用，不建立 `docs/modules/examples-smoke/` |
| `scripts/` | 本地环境检查和命令包装 | 包含 `scripts/with-env.sh` 与 `scripts/dev/check-env.sh` |
```

- [x] **Step 4: Create `docs/.ai/module-index.yaml`**

Create `docs/.ai/module-index.yaml` with this shape and only three modules:

```yaml
modules:
  - id: control-plane
    path: apps/control-plane
    docs: docs/modules/control-plane
    language: java
    type: backend-control-plane
    entrypoints:
      - apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java
      - apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java
      - apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java
    run:
      cwd: .
      command: bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
    test:
      cwd: .
      command: bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
    build:
      cwd: .
      command: bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml package
    depends_on:
      - agent-dialog
      - opensandbox
    related_support_paths:
      - deploy/opensandbox
      - scripts/with-env.sh

  - id: agent-dialog
    path: apps/agent-dialog
    docs: docs/modules/agent-dialog
    language: typescript
    type: runtime-service
    entrypoints:
      - apps/agent-dialog/src/index.ts
      - apps/agent-dialog/src/server.ts
      - apps/agent-dialog/src/routes/session-routes.ts
      - apps/agent-dialog/src/sessions/session-supervisor.ts
    run:
      cwd: apps/agent-dialog
      command: pnpm dev
    test:
      cwd: apps/agent-dialog
      command: pnpm test
    build:
      cwd: apps/agent-dialog
      command: pnpm build
    depends_on:
      - codex-app-server
      - claude-sdk
    related_support_paths:
      - deploy/opensandbox
      - examples/smoke-session-runtime.sh
      - examples/smoke-workbench-runtime.sh

  - id: web
    path: apps/web
    docs: docs/modules/web
    language: typescript
    type: frontend-workbench
    entrypoints:
      - apps/web/src/main.tsx
      - apps/web/src/app.tsx
      - apps/web/src/pages/project-management-page.tsx
      - apps/web/src/pages/project-workspace-page.tsx
    run:
      cwd: apps/web
      command: pnpm dev --host 127.0.0.1 --port 5173
    test:
      cwd: apps/web
      command: pnpm test
    build:
      cwd: apps/web
      command: pnpm build
    depends_on:
      - control-plane
      - agent-dialog
    related_support_paths:
      - examples/smoke-session-runtime.sh
      - examples/smoke-workbench-runtime.sh
```

- [x] **Step 5: Verify global docs**

Run:

```bash
test -f docs/INDEX.md
test -f docs/MODULES.md
test -f docs/.ai/module-index.yaml
rg -n "docs/modules/deploy-opensandbox|docs/modules/examples-smoke" docs/INDEX.md docs/MODULES.md docs/.ai/module-index.yaml
```

Expected: first three commands pass; the `rg` command exits with no matches.

## Task 2: Control-plane Module Docs

**Files:**

- Create: `docs/modules/control-plane/README.md`
- Create: `docs/modules/control-plane/ARCHITECTURE.md`
- Create: `docs/modules/control-plane/FLOWS.md`

- [x] **Step 1: Create `docs/modules/control-plane/README.md`**

Include:

- Summary: Java 后台控制面。
- Path: `apps/control-plane`
- Tech stack: Java 21, Spring Boot, Maven, OpenSandbox official JVM SDK.
- Responsibilities:
  - 项目和 session 生命周期。
  - sandbox 生命周期。
  - agent-dialog session 创建/恢复请求。
  - preview descriptor 查询。
- Hard rules:
  - OpenSandbox 生命周期、端口解析、文件和命令能力必须使用官方 JVM SDK。
  - control-plane 不代理 Web 运行期消息、SSE、workspace 文件和 approval。
  - Web 运行期直接访问 sandbox 暴露的 agent-dialog 浏览器 API。

- [x] **Step 2: Create `docs/modules/control-plane/ARCHITECTURE.md`**

Record:

- Maven modules:
  - `control-plane-app`
  - `control-plane-agent-session`
  - `control-plane-common`
  - `control-plane-opensandbox`
  - `control-plane-postgres-mybatis`
  - `control-plane-sandbox-core`
- Key files:
  - `ProjectController.java`
  - `AgentSessionService.java`
  - `HttpAgentDialogClient.java`
  - `SandboxGateway.java`
  - `FakeSandboxGateway.java`
  - `OpenSandboxGateway.java`
  - `OpenSandboxProperties.java`
  - `ProjectPreviewView.java`
- Boundaries:
  - controller 层只处理 HTTP 入参和响应。
  - application 层编排 project/session/sandbox/agent-dialog。
  - sandbox-core 定义网关接口和 DTO。
  - opensandbox 模块只封装官方 SDK。
  - app 模块装配配置和 HTTP client。

- [x] **Step 3: Create `docs/modules/control-plane/FLOWS.md`**

Document these flows:

- 创建项目：`POST /projects` -> `ProjectController` -> `AgentSessionService.createProject` -> repository。
- 打开工作台：`POST /projects/{projectId}/session` -> ensure sandbox -> create/restore agent-dialog session -> return endpoint and runtime defaults.
- Preview descriptor：`GET /projects/{projectId}/preview` -> `SandboxGateway.describePreview`.
- Fake runtime smoke and OpenSandbox smoke commands from README.

- [x] **Step 4: Verify control-plane docs**

Run:

```bash
test -f docs/modules/control-plane/README.md
test -f docs/modules/control-plane/ARCHITECTURE.md
test -f docs/modules/control-plane/FLOWS.md
rg -n "OpenSandbox|AgentSessionService|ProjectController|SandboxGateway" docs/modules/control-plane
```

Expected: files exist and `rg` finds all key terms.

## Task 3: Agent-dialog Module Docs

**Files:**

- Create: `docs/modules/agent-dialog/README.md`
- Create: `docs/modules/agent-dialog/ARCHITECTURE.md`
- Create: `docs/modules/agent-dialog/FLOWS.md`

- [x] **Step 1: Create `docs/modules/agent-dialog/README.md`**

Include:

- Summary: sandbox 内 Agent Dialog runtime 服务。
- Path: `apps/agent-dialog`
- Tech stack: TypeScript, Fastify, Vitest, Codex app-server, Claude Agent SDK.
- Responsibilities:
  - provider adapter。
  - session supervisor。
  - unified AgentEvent。
  - SSE replay/live stream。
  - workspace file list/read。
  - transcript persistence。
  - approval minimal closure。
- Commands:
  - `pnpm --dir apps/agent-dialog dev`
  - `pnpm --dir apps/agent-dialog test`
  - `pnpm --dir apps/agent-dialog typecheck`
  - `pnpm --dir apps/agent-dialog build`

- [x] **Step 2: Create `docs/modules/agent-dialog/ARCHITECTURE.md`**

Record:

- Folder responsibilities:
  - `routes`
  - `sessions`
  - `providers`
  - `events`
  - `workspace`
  - `security`
- Key files:
  - `src/server.ts`
  - `src/routes/session-routes.ts`
  - `src/sessions/session-supervisor.ts`
  - `src/sessions/dialog-process.ts`
  - `src/sessions/runtime-state-store.ts`
  - `src/providers/provider-adapter.ts`
  - `src/providers/codex-app-server-provider.ts`
  - `src/providers/claude-provider.ts`
  - `src/providers/fake-provider.ts`
  - `src/workspace/workspace-files.ts`
  - `src/workspace/workspace-path.ts`
- Boundaries:
  - routes parse HTTP and call supervisor/helpers.
  - DialogProcess owns turn execution and event append.
  - provider adapters normalize Codex/Claude/fake output.
  - workspace helpers guard paths inside workspace root.
  - state store owns `.agent-state` persistence.

- [x] **Step 3: Create `docs/modules/agent-dialog/FLOWS.md`**

Document these flows:

- Create/restore session through `POST /v1/sessions`.
- Send message through `POST /v1/sessions/{sessionId}/messages`.
- SSE through `GET /v1/sessions/{sessionId}/events`.
- Workspace files through `GET /v1/sessions/{sessionId}/workspace/files` and read route.
- Transcript through transcript route.
- Approval through approval resolve route and `/approve-demo` fake trigger.

- [x] **Step 4: Verify agent-dialog docs**

Run:

```bash
test -f docs/modules/agent-dialog/README.md
test -f docs/modules/agent-dialog/ARCHITECTURE.md
test -f docs/modules/agent-dialog/FLOWS.md
rg -n "SessionSupervisor|DialogProcess|AgentEvent|workspace|approval|transcript" docs/modules/agent-dialog
```

Expected: files exist and `rg` finds all key terms.

## Task 4: Web Module Docs

**Files:**

- Create: `docs/modules/web/README.md`
- Create: `docs/modules/web/ARCHITECTURE.md`
- Create: `docs/modules/web/FLOWS.md`

- [x] **Step 1: Create `docs/modules/web/README.md`**

Include:

- Summary: React + Vite + shadcn/ui 工作台。
- Path: `apps/web`
- Tech stack: React, TypeScript, Vite, Tailwind, shadcn/ui, lucide-react, Vitest.
- Responsibilities:
  - 项目管理首页。
  - 项目工作台。
  - control-plane API client。
  - agent-dialog browser API client。
  - SSE + transcript merge。
  - file tree and runtime preview UI。
- Commands:
  - `pnpm --dir apps/web dev --host 127.0.0.1 --port 5173`
  - `pnpm --dir apps/web test`
  - `pnpm --dir apps/web typecheck`
  - `pnpm --dir apps/web lint`
  - `pnpm --dir apps/web build`

- [x] **Step 2: Create `docs/modules/web/ARCHITECTURE.md`**

Record:

- Folder responsibilities:
  - `pages`
  - `components/chat`
  - `components/files`
  - `components/preview`
  - `components/project`
  - `hooks`
  - `lib/api`
  - `lib/agent-events`
  - `components/ui`
- Key files:
  - `src/app.tsx`
  - `src/pages/project-management-page.tsx`
  - `src/pages/project-workspace-page.tsx`
  - `src/components/chat/agent-dialog-panel.tsx`
  - `src/components/files/workspace-files-panel.tsx`
  - `src/components/preview/runtime-preview-panel.tsx`
  - `src/hooks/use-project-workspace-session.ts`
  - `src/hooks/use-agent-session-stream.ts`
  - `src/lib/api/control-plane-client.ts`
  - `src/lib/api/agent-dialog-client.ts`
  - `src/lib/agent-events/event-reducer.ts`
- Boundaries:
  - API clients isolate fetch contracts.
  - hooks own remote session/stream state.
  - components render state and user actions.
  - reducer owns AgentEvent merge/dedupe.
  - shadcn/ui components remain generic.

- [x] **Step 3: Create `docs/modules/web/FLOWS.md`**

Document these flows:

- Create project from project management page.
- Open project workspace and ensure session.
- Load transcript before live SSE state.
- Send message and interrupt running turn.
- Resolve approval from chat panel.
- Load workspace files from agent-dialog.
- Load preview descriptor from control-plane.

- [x] **Step 4: Verify web docs**

Run:

```bash
test -f docs/modules/web/README.md
test -f docs/modules/web/ARCHITECTURE.md
test -f docs/modules/web/FLOWS.md
rg -n "useProjectWorkspaceSession|useAgentSessionStream|AgentEvent|preview|workspace" docs/modules/web
```

Expected: files exist and `rg` finds all key terms.

## Task 5: README Registration and Final Verification

**Files:**

- Modify: `README.md`

- [x] **Step 1: Register docs in README**

Add these bullets to the `## 当前内容` list near the existing docs entries:

```markdown
- `docs/INDEX.md`：AI 友好项目文档总入口，说明当前事实边界和推荐阅读顺序。
- `docs/MODULES.md`：核心模块清单，记录模块职责、入口、命令和文档包。
- `docs/modules/`：核心模块文档包，目前覆盖 `control-plane`、`agent-dialog`、`web`。
- `docs/.ai/module-index.yaml`：机器可读模块索引，供 AI 快速定位模块路径、入口和命令。
```

- [x] **Step 2: Verify support directories are not module packages**

Run:

```bash
test ! -e docs/modules/deploy-opensandbox
test ! -e docs/modules/examples-smoke
```

Expected: both commands pass.

- [x] **Step 3: Verify module docs structure**

Run:

```bash
find docs/modules -maxdepth 2 -type f | sort
```

Expected output contains exactly these module package files, plus no support-directory package files:

```text
docs/modules/agent-dialog/ARCHITECTURE.md
docs/modules/agent-dialog/FLOWS.md
docs/modules/agent-dialog/README.md
docs/modules/control-plane/ARCHITECTURE.md
docs/modules/control-plane/FLOWS.md
docs/modules/control-plane/README.md
docs/modules/web/ARCHITECTURE.md
docs/modules/web/FLOWS.md
docs/modules/web/README.md
```

- [x] **Step 4: Validate YAML parse**

Run:

```bash
ruby -e 'require "yaml"; data = YAML.load_file("docs/.ai/module-index.yaml"); ids = data.fetch("modules").map { |m| m.fetch("id") }; abort(ids.inspect) unless ids == ["control-plane", "agent-dialog", "web"]'
```

Expected: command exits with code 0 and prints nothing.

- [x] **Step 5: Check for placeholders and forbidden module packages**

Run:

```bash
rg -n "T[B]D|TO[D]O|真实凭证|API key:|Token:" docs/INDEX.md docs/MODULES.md docs/modules docs/.ai/module-index.yaml README.md
rg -n "docs/modules/deploy-opensandbox|docs/modules/examples-smoke" docs/INDEX.md docs/MODULES.md docs/modules docs/.ai/module-index.yaml README.md
```

Expected:

- First `rg` returns no matches.
- Second `rg` may match only text explicitly saying those directories are not created. If it matches path references inside created docs, confirm every match is a negative statement.

- [x] **Step 6: Diff and commit docs initialization**

Run:

```bash
git diff --check -- README.md docs/INDEX.md docs/MODULES.md docs/modules docs/.ai/module-index.yaml
git status --short -- README.md docs/INDEX.md docs/MODULES.md docs/modules docs/.ai/module-index.yaml
git add README.md docs/INDEX.md docs/MODULES.md docs/modules docs/.ai/module-index.yaml
git commit -m "docs: initialize ai project docs"
```

Expected:

- `git diff --check` exits 0.
- `git status --short` shows only the intended documentation and `docs/.ai` files in this task scope.
- Commit succeeds without staging unrelated user changes.

## Implementation Order

1. Task 1 global indexes.
2. Task 2 control-plane docs.
3. Task 3 agent-dialog docs.
4. Task 4 web docs.
5. Task 5 README registration and final verification.

## Self-review Notes

- Spec coverage: all design requirements map to Tasks 1-5.
- Placeholder scan: plan contains no unresolved placeholder markers.
- Type consistency: module ids are consistently `control-plane`, `agent-dialog`, and `web`.
- Scope check: `deploy/opensandbox` and `examples` are referenced as support directories only; no module packages are planned for them.
