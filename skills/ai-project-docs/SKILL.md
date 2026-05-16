---
name: ai-project-docs
description: Use when 需要为单仓库多模块项目创建或维护 AI 友好文档，尤其是 Java、Python、Go、TypeScript、JavaScript 等多语言项目，需要让 AI 快速理解模块边界、架构、核心流程、任务历史、运行测试命令和修改约束。
---

# AI 项目文档

## 目标

为单仓库多模块项目建立 AI 友好的文档体系，让后续 AI 接手项目时能快速知道：

- 项目整体做什么，当前主线是什么。
- 有哪些模块，每个模块负责什么。
- 代码入口、运行命令、测试命令在哪里。
- 模块之间如何依赖，哪些边界不能跨。
- 核心业务流程如何从入口流到关键组件。
- 历史任务为什么这样改、改了哪些文件、如何验证。

优先服务 AI 理解、定位和小步修改代码，同时保持人类可维护。

## 工作原则

1. 先读项目上下文，再写文档。
2. 不把源码整段复制进文档，只记录关键入口、关键流程、关键约束和少量关键代码片段。
3. 文档分层：全局索引负责导航，模块文档负责边界和细节，任务文档负责历史原因。
4. 每个模块文档包保持核心结构一致，但允许按语言和模块类型扩展专属文档。
5. 不确定的内容标记为 `Needs verification`，不要编造依赖、命令、API 或行为。
6. 涉及密钥、Token、API key、真实凭证时只记录环境变量名和安全边界，不记录实际值。

## 自进化目标

`ai-project-docs` 不是一次性生成文档，而是项目的 AI 开发记忆层。每次重要开发完成后，都要把“当前事实、跨模块协议、运行验收、任务原因”压缩回文档，辅助下一次 AI 更快进入正确上下文。

自进化循环：

```text
读取源码/构建文件/测试结果/任务文档
  -> 判断影响范围
  -> 更新模块事实、协议、runbook、任务历史、机器索引
  -> 校验路径和命令
  -> 下次 AI 先读压缩后的事实入口
```

注意：源码和验证结果永远是最终事实；文档是导航层和事实压缩层。

## 事实校验硬规则

文档只有在能帮助 AI 做正确下一步时才算改善项目。生成或更新文档后，必须做事实校验：

1. 文档中列出的当前入口文件必须真实存在。
2. 模块名、包名、构建模块名必须来自当前代码或构建文件。
3. 当文档与代码不一致时，以当前代码为准，并同步修正文档；历史 spec/plan 只能作为背景。
4. 如果代码刚完成重构，优先相信源码和构建文件，不把历史 spec/plan 当作当前事实。
5. `docs/superpowers/specs/`、`docs/superpowers/plans/`、`docs/summaries/`、`docs/handover/` 可以保留历史路径；`docs/INDEX.md`、`docs/MODULES.md`、`docs/modules/*` 和 `docs/.ai/*.yaml` 必须描述当前事实。
6. 发现文档引用不存在路径时，立即修正或标记 `Needs verification`，不要留下会误导 AI 的路径。

## 读取顺序

维护文档前，按顺序检查：

1. `AGENTS.md`
2. `README.md`
3. `docs/`
4. `docs/superpowers/specs/`
5. `docs/superpowers/plans/`
6. `docs/summaries/`
7. `docs/handover/`
8. 模块源码目录，例如 `apps/`、`services/`、`packages/`、`libs/`、`scripts/`、`deploy/`

如果项目没有某些目录，跳过即可。优先使用 `rg --files`、`find -maxdepth`、构建文件和已有文档判断结构。

## 推荐文档结构

```text
docs/
├── INDEX.md
├── MODULES.md
├── ARCHITECTURE.md
├── DEVELOPMENT.md
├── TESTING.md
├── GLOSSARY.md
├── modules/
│   ├── <module-id>/
│   │   ├── README.md
│   │   ├── ARCHITECTURE.md
│   │   ├── FLOWS.md
│   │   ├── TASKS.md
│   │   ├── tasks/
│   │   └── <type-specific-docs>.md
│   └── ...
├── protocols/
│   ├── README.md
│   └── <protocol>.md
├── runbooks/
│   ├── README.md
│   └── <runbook>.md
├── summaries/
├── handover/
├── superpowers/
│   ├── specs/
│   └── plans/
└── .ai/
    ├── module-index.yaml
    ├── doc-index.yaml
    ├── task-recipes.yaml
    └── ...
```

不要一次性强行创建所有文件。根据项目成熟度分批落地，先保证 `INDEX.md`、`MODULES.md`、关键模块 `README.md` 和 `docs/.ai/module-index.yaml` 有用。

## 文档分类

| 类别 | 入口 | 作用 |
|---|---|---|
| 导航类 | `docs/INDEX.md`, `docs/MODULES.md`, `docs/.ai/*.yaml` | 帮 AI 找到当前事实入口 |
| 模块事实类 | `docs/modules/<module-id>/` | 描述模块职责、入口、结构、边界、流程 |
| 跨模块协议类 | `docs/protocols/` | 记录多个模块共同遵守的 API、事件、状态和运行期契约 |
| 运行验收类 | `docs/runbooks/` | 记录本地运行、smoke 验收和排查路径 |
| 任务历史类 | `docs/modules/<module-id>/TASKS.md`, `docs/summaries/`, `docs/handover/` | 解释为什么这样改 |
| 研究参考类 | `docs/research/` | 外部产品和参考系统调研，不作为当前事实 |

优先顺序：先维护导航和模块事实，再维护跨模块协议和 runbook，最后补充任务历史细节。

## 全局文档

### `docs/INDEX.md`

作为文档总入口，记录：

- 项目当前主线和有效文档范围。
- 文档阅读顺序。
- 架构、模块、开发、测试、任务历史分别看哪里。
- 哪些文档是当前事实，哪些只是历史设计或归档。

### `docs/MODULES.md`

用表格记录所有模块：

```md
| 模块 | 路径 | 语言 | 类型 | 职责 | 入口 | 测试命令 | 文档 |
|---|---|---|---|---|---|---|---|
| control-plane | apps/control-plane | Java | backend | 项目、session、sandbox 生命周期 | control-plane-app | mvn test | docs/modules/control-plane/README.md |
```

### `docs/ARCHITECTURE.md`

只记录全局架构，不展开每个模块内部细节：

- 系统分层和主链路。
- 模块依赖关系。
- 外部系统和运行时边界。
- 关键设计约束。
- 明确非目标。

### `docs/.ai/module-index.yaml`

机器可读模块索引，用于 AI 快速定位路径、命令和依赖：

```yaml
modules:
  - id: agent-dialog
    path: apps/agent-dialog
    docs: docs/modules/agent-dialog
    language: typescript
    type: runtime-service
    entrypoints:
      - apps/agent-dialog/src/index.ts
      - apps/agent-dialog/src/server.ts
    test:
      cwd: apps/agent-dialog
      command: pnpm test
    build:
      cwd: apps/agent-dialog
      command: pnpm build
    depends_on:
      - control-plane
```

### `docs/.ai/doc-index.yaml`

机器可读文档索引，用于 AI 快速定位文档分类：

```yaml
categories:
  - id: protocols
    name: 跨模块协议类
    purpose: 记录多个模块共同遵守的 API、事件、状态和运行期契约。
    docs:
      - docs/protocols/agent-event.md
      - docs/protocols/session-runtime.md
```

## 模块文档包

每个模块在 `docs/modules/<module-id>/` 下建立独立文档包：

```text
docs/modules/<module-id>/
├── README.md
├── ARCHITECTURE.md
├── FLOWS.md
├── TASKS.md
├── tasks/
└── 可选专属文档
```

### `README.md`

模块入口文档必须短，适合 AI 首读：

```md
# <module-id>

## Summary
一句话说明模块负责什么。

## Path
`apps/<module-id>`

## Tech Stack
- Language:
- Runtime:
- Framework:
- Build Tool:

## Responsibilities
- 职责 1
- 职责 2

## Entry Points
- `...`

## Read Next
- 架构与目录：`ARCHITECTURE.md`
- 核心流程：`FLOWS.md`
- 修改历史：`TASKS.md`

## Commands
- Run: `...`
- Test: `...`
- Build: `...`

## Hard Rules
- 修改该模块必须遵守的约束。
- 不允许跨越的边界。
- 必须同步更新的文件或测试。
```

### `ARCHITECTURE.md`

记录模块内部结构、文件夹职责和边界：

````md
# Architecture

## Module Role
说明该模块在整个系统里的位置。

## Folder Tree
```text
src/
├── routes/       # HTTP API
├── sessions/     # session 生命周期
├── providers/    # provider 适配
└── events/       # 事件模型
```

## Key Components
| Component | Responsibility | Notes |
|---|---|---|
| SessionSupervisor | 管理 session 和 runtime 状态 | 不直接处理 HTTP |

## Boundaries
- route 层只处理 HTTP 参数和响应。
- 核心状态逻辑放在 domain/application 层。

## Constraints
- 重要约束 1。
- 重要约束 2。
````

### `FLOWS.md`

记录核心功能流程，不复制完整源码：

```md
# Core Flows

## <Flow Name>

### Goal
这个流程解决什么问题。

### Trigger
从哪个 API、事件、命令或用户操作开始。

### Steps
1. `A` 接收输入。
2. `B` 校验状态。
3. `C` 调用核心服务。
4. `D` 返回结果或发出事件。

### Key Files
- `...`

### Important Logic
只贴最关键的判断、协议片段或状态转换。

### Change Points
- 修改 API：看哪些文件。
- 修改状态机：同步哪些测试。

### Tests
- `...`
```

### `TASKS.md` 和 `tasks/`

`TASKS.md` 只做索引，不写长篇流水账：

```md
# Task History

| Date | Task | Summary | Related Files | Validation |
|---|---|---|---|---|
| 2026-05-08 | runtime preview | 增加 preview descriptor 和 Web 预览面板 | control-plane, web | pnpm test / mvn test |
```

每个重要任务单独建文件：

```text
docs/modules/<module-id>/tasks/YYYY-MM-DD-<task>.md
```

任务文档模板：

```md
# <Task Name>

## Goal
这次修改要解决什么问题。

## Context
为什么要改，来自哪个 spec、plan、handover 或 bug。

## Changed Files
- `...`

## Behavior Change
用户或系统行为发生了什么变化。

## Design Notes
关键取舍和原因。

## Validation
- `...`

## Follow-ups
- 后续可以做但本次没有做的事项。
```

## 按模块类型扩展

Java 后端模块可增加：

- `API.md`：controller、路径、请求响应、错误码。
- `DATABASE.md`：实体、migration、表关系、事务边界。
- `CONFIG.md`：配置项、环境变量、默认值、安全要求。
- `EVENTS.md`：事件、消息、异步边界。
- `INTEGRATION.md`：外部服务和 SDK 使用边界。

TypeScript runtime 服务可增加：

- `ROUTES.md`：HTTP API。
- `EVENTS.md`：SSE、事件 envelope、重连和 replay 语义。
- `PROVIDERS.md`：provider adapter、真实 provider、fake provider。
- `STATE.md`：运行期状态、持久化文件、恢复规则。
- `CONFIG.md`：环境变量、端口、token、默认值。

React 前端模块可增加：

- `PAGES.md`：页面结构和路由。
- `COMPONENTS.md`：组件职责和组合方式。
- `STATE.md`：前端状态流。
- `API_CLIENT.md`：后端 API client。
- `UX_RULES.md`：交互约束和视觉规则。

Deploy、examples、scripts 模块可增加：

- `COMMANDS.md`：常用命令。
- `ENVIRONMENT.md`：环境变量和本地依赖。
- `SMOKE_TESTS.md`：端到端验收脚本。
- `TROUBLESHOOTING.md`：高频问题排查。

## 跨模块协议文档

当一个能力同时影响 2 个以上模块时，优先放入 `docs/protocols/`：

- `agent-event.md`：`agent-dialog` 生产、`web` 消费的事件 envelope、事件类型、payload 和 reducer 约束。
- `session-runtime.md`：`control-plane` 创建/恢复 session、Web 获取 `ProjectSessionView`、Web 直连 `agent-dialog` 的运行期协议。
- `workspace-files.md`：workspace 文件 API、路径安全、大小限制、Web 文件面板契约。
- `approval.md`：approval request/resolve 事件和 API。
- `preview.md`：preview descriptor、端口解析、Web 预览面板契约。

协议文档必须列出：

1. 当前事实来源文件。
2. 生产端和消费端。
3. 字段或事件含义。
4. 修改规则。
5. 相关测试。

## 运行验收文档

`docs/runbooks/` 用于沉淀可执行验收路径：

- `smoke-tests.md`：fake runtime、workbench runtime、OpenSandbox runtime smoke。
- `local-fake-runtime.md`：本地 fake runtime 启动。
- `opensandbox-runtime.md`：OpenSandbox runtime 启动和常见失败点。
- `troubleshooting.md`：高频问题排查。

README 只保留短入口，长命令逐步迁入 runbook。

## 生成流程

为项目生成文档时：

1. 扫描仓库根目录，识别 `README.md`、`AGENTS.md`、`docs/`。
2. 识别模块目录，例如 `apps/*`、`services/*`、`packages/*`、`libs/*`。
3. 读取构建文件：`pom.xml`、`build.gradle`、`pyproject.toml`、`requirements.txt`、`go.mod`、`package.json`、`tsconfig.json`。
4. 读取已有设计、计划、总结、交接文档。
5. 生成或更新 `docs/INDEX.md`。
6. 生成或更新 `docs/MODULES.md`。
7. 为每个模块生成 `docs/modules/<module-id>/README.md`。
8. 对重要模块补充 `ARCHITECTURE.md` 和 `FLOWS.md`。
9. 生成或更新 `docs/.ai/module-index.yaml`。
10. 生成或更新 `docs/.ai/doc-index.yaml`。
11. 识别跨模块协议，必要时生成或更新 `docs/protocols/*`。
12. 识别运行验收路径，必要时生成或更新 `docs/runbooks/*`。
13. 校验 `docs/INDEX.md`、`docs/MODULES.md`、`docs/modules/*`、`docs/protocols/*`、`docs/runbooks/*`、`docs/.ai/*.yaml` 中的当前路径是否存在。
14. 把新增长期文档登记到 `README.md` 或上级索引中。

## 维护流程

每次完成重要任务后，更新：

1. 对应模块的 `TASKS.md`。
2. 对应模块的 `tasks/YYYY-MM-DD-<task>.md`。
3. 如果改变架构，更新模块 `ARCHITECTURE.md`。
4. 如果改变核心流程，更新模块 `FLOWS.md`。
5. 如果改变 API、事件、配置、数据库，更新对应专属文档。
6. 如果改变跨模块协议，更新 `docs/protocols/*`。
7. 如果改变运行或验收命令，更新 `docs/runbooks/*` 和 README 短入口。
8. 如果新增或删除模块，更新 `docs/MODULES.md` 和 `docs/.ai/module-index.yaml`。
9. 如果新增或删除长期文档分类，更新 `docs/.ai/doc-index.yaml`。
10. 如果改变全局主线，更新 `README.md` 或 `docs/INDEX.md`。

## 质量检查

完成文档修改前检查：

- AI 不读全仓库源码，也能知道从哪里开始。
- 每个模块的职责、边界、入口、命令清楚。
- 核心流程能从入口追到关键组件。
- 修改约束明确，测试命令可执行。
- 历史任务能解释“为什么这样写”。
- 文档中没有大段过期源码。
- 不确定内容已标记为 `Needs verification`。
- 当前事实文档没有引用已经不存在的源码路径。
- `docs/.ai/doc-index.yaml` 能指向当前文档分类入口。
- 跨模块协议变化已同步生产端、消费端和测试说明。
- runbook 命令能对应到当前脚本或 README 短入口。
- 新增长期文档已登记到 `README.md` 或上级索引。

## 避免事项

不要：

- 把文档写成源码复制品。
- 每个模块强行生成相同的无用文档。
- 在 `README.md` 堆所有细节。
- 把 task 历史全写进一个巨大文件。
- 为了完整性编造依赖、命令、API。
- 在文档中记录密钥、token、真实凭证。
- 把已经归档的旧设计当作当前事实。

## vibe_work 默认映射

如果项目结构类似 `vibe_work`：

```text
apps/
├── control-plane/
├── agent-dialog/
└── web/
deploy/
examples/
scripts/
docs/
```

默认模块划分为：

- `control-plane`：Java 后台控制面。
- `agent-dialog`：容器内 runtime、provider、SSE、session 服务。
- `web`：React 工作台。

对应文档目录：

```text
docs/modules/control-plane/
docs/modules/agent-dialog/
docs/modules/web/
```

`deploy/opensandbox` 和 `examples` 默认作为支撑目录引用，不建立独立模块包。OpenSandbox 和 smoke 相关内容进入 `docs/runbooks/` 或对应模块流程文档。
