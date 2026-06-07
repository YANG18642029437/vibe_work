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
7. `docs/protocols/`：跨模块协议，如 AgentEvent 和 session runtime。
8. `docs/runbooks/`：本地运行、smoke 验收和排查入口。
9. `docs/modules/<module-id>/TASKS.md`：模块任务历史索引。
10. `docs/superpowers/specs/` 与 `docs/superpowers/plans/`：设计和实施计划。
11. `docs/summaries/` 与 `docs/handover/`：历史任务总结和交接。

## 当前事实与历史文档边界

- `README.md` 和 `docs/modules/*` 用于快速理解当前项目形态。
- `docs/superpowers/specs/` 是设计依据，部分内容可能描述目标态或历史方案。
- `docs/superpowers/plans/` 的勾选项反映执行进度，但以代码和最新模块文档交叉校验。
- `docs/summaries/` 和 `docs/handover/` 用于解释历史任务为什么这样改。
- `docs/protocols/` 记录跨模块协议，协议变化时必须同步生产端、消费端和测试。
- `docs/runbooks/` 记录运行验收入口，命令变化时同步 README 的短入口。

## 核心模块

- `control-plane`：Java 后台控制面，管理项目、session、sandbox 生命周期和 OpenSandbox SDK 边界。
- `agent-dialog`：容器内 runtime 服务，管理 provider、session、SSE、workspace 文件、transcript 和 approval。
- `web`：React 工作台，承载项目管理、三栏工作台、agent-dialog 直连、文件树和 preview 面板。

## 支撑目录

- `deploy/local-fake/`：fake 本地调试配置、启动脚本和 smoke 脚本。
- `deploy/local-k8s/`：本地 K8s/OpenSandbox 配置、manifest、部署脚本和 smoke 脚本。
- `deploy/server01-k8s/`：server01/test Kubernetes 部署配置、manifest、部署脚本和 smoke 脚本。
- `deploy/opensandbox/`：OpenSandbox 镜像和启动脚本，不单独建立模块文档包。
- `skills/ai-project-docs/`：历史项目内 AI 文档维护 skill，当前暂停作为强制入口。

## 文档分类

| 类别 | 入口 | 作用 |
|---|---|---|
| 导航类 | `docs/INDEX.md`, `docs/MODULES.md`, `docs/.ai/*.yaml` | 让 AI 快速找到当前事实入口和模块入口 |
| 模块事实类 | `docs/modules/<module-id>/` | 描述当前模块职责、入口、结构、边界和核心流程 |
| 跨模块协议类 | `docs/protocols/` | 描述多个模块共同遵守的 API、事件、状态和运行期契约 |
| 运行验收类 | `docs/runbooks/` | 描述本地运行、smoke 验收和常见排查路径 |
| 任务历史类 | `docs/modules/<module-id>/TASKS.md`, `docs/summaries/`, `docs/handover/` | 解释关键任务为什么这样改、改了什么、如何验证 |
| 研究参考类 | `docs/research/` | 记录外部产品和参考系统调研，不作为当前事实来源 |

## 常用文档入口

- 模块清单：`docs/MODULES.md`
- 机器索引：`docs/.ai/module-index.yaml`
- 文档索引：`docs/.ai/doc-index.yaml`
- Control-plane 文档：`docs/modules/control-plane/README.md`
- Agent-dialog 文档：`docs/modules/agent-dialog/README.md`
- Agent-dialog Provider 接入指南：`docs/modules/agent-dialog/PROVIDER-INTEGRATION.md`
- Web 文档：`docs/modules/web/README.md`
- 跨模块协议：`docs/protocols/README.md`
- Skill Center 协议：`docs/protocols/skill-center.md`
- 运行验收：`docs/runbooks/README.md`
- Skill Center 验收：`docs/runbooks/skill-center-smoke.md`
- 权限模式专项验收：`docs/runbooks/permission-mode-smoke.md`
- Workspace 文件管理验收：`docs/runbooks/workspace-file-management-smoke.md`
- 最新改造设计（control-plane + web 对齐 yepanywhere）：`docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`
- 最新运行时能力设计（轻量 provider/session/process 对齐）：`docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- 最新权限模式设计（yepanywhere 对齐版）：`docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`
- 最新 Workspace 文件管理需求设计：`docs/superpowers/specs/2026-05-16-workspace-file-management-design.md`
- 最新 Workspace 文件管理执行计划：`docs/superpowers/plans/2026-05-16-workspace-file-management-plan.md`
- 最新执行计划（control-plane + web 对齐 yepanywhere）：`docs/superpowers/plans/2026-05-09-control-plane-web-yepanywhere-alignment-execution-plan.md`
- 最新运行时能力执行计划（轻量对齐版）：`docs/superpowers/plans/2026-05-10-agent-runtime-capability-awareness-plan.md`
- 最新权限模式执行计划（yepanywhere 对齐版）：`docs/superpowers/plans/2026-05-10-yepanywhere-permission-mode-alignment-plan.md`
