# 文档索引

## 当前主线

`vibe_work` 当前主线是 Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 agent-dialog + Codex/Claude coding agent。

当前事实入口以 `README.md`、本文档、`docs/MODULES.md`、`docs/modules/*`、`docs/openspec/specs/*` 和 `docs/runbooks/*` 为准。`docs/superpowers/specs/` 与 `docs/superpowers/plans/` 已冻结为历史背景，不能直接等同于全部已实现能力。

## 推荐阅读顺序

1. `README.md`：项目目标、当前状态、本地运行和 smoke 命令。
2. `docs/INDEX.md`：文档总入口和当前事实边界。
3. `docs/MODULES.md`：核心模块职责、入口、命令和依赖。
4. `docs/modules/<module-id>/README.md`：目标模块首读入口。
5. `docs/modules/<module-id>/ARCHITECTURE.md`：目标模块结构和边界。
6. `docs/modules/<module-id>/FLOWS.md`：目标模块核心流程。
7. `docs/openspec/specs/`：稳定能力事实和跨模块协议，后续逐步替代 `docs/protocols/`。
8. `docs/runbooks/`：本地运行、smoke 验收和排查入口。
9. `docs/openspec/changes/`：正在进行或刚完成的单次变更设计、方案和任务。
10. `docs/modules/<module-id>/TASKS.md`：模块任务历史索引。
11. `docs/superpowers/INDEX.md`：历史 spec/plan 的能力索引。
12. `docs/summaries/` 与 `docs/handover/`：历史任务总结和交接。

## 当前事实与历史文档边界

- `README.md` 和 `docs/modules/*` 用于快速理解当前项目形态。
- `docs/openspec/specs/` 逐步承接稳定能力事实和跨模块协议。
- `docs/openspec/changes/` 记录单次变更过程，完成后应沉淀到 `docs/openspec/specs/`、模块文档和必要 runbook。
- `docs/protocols/` 是迁移前的存量协议入口，后续按能力迁入 `docs/openspec/specs/`。
- `docs/superpowers/specs/` 是历史设计依据，部分内容可能描述目标态或历史方案。
- `docs/superpowers/plans/` 是历史实施计划，其勾选项反映当时执行进度，但以代码和最新模块文档交叉校验。
- `docs/summaries/` 和 `docs/handover/` 用于解释历史任务为什么这样改。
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
- `skills/ai-project-docs/`：项目内 AI 文档维护 skill。

## 文档分类

| 类别 | 入口 | 作用 |
|---|---|---|
| 导航类 | `docs/INDEX.md`, `docs/MODULES.md`, `docs/.ai/*.yaml` | 让 AI 快速找到当前事实入口和模块入口 |
| 模块事实类 | `docs/modules/<module-id>/` | 描述当前模块职责、入口、结构、边界和核心流程 |
| 能力规格类 | `docs/openspec/specs/` | 描述稳定能力事实、API、事件、状态和验收场景 |
| 变更过程类 | `docs/openspec/changes/` | 描述单次需求、改造或协议变化的 proposal、design 和 tasks |
| 存量协议类 | `docs/protocols/` | 迁移前的跨模块协议入口，后续逐步迁入 `docs/openspec/specs/` |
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
- OpenSpec 治理入口：`docs/openspec/README.md`
- OpenSpec 变更入口：`docs/openspec/changes/README.md`
- OpenSpec 能力规格入口：`docs/openspec/specs/README.md`
- 存量跨模块协议：`docs/protocols/README.md`
- 运行验收：`docs/runbooks/README.md`
- Skill Center 验收：`docs/runbooks/skill-center-smoke.md`
- 权限模式专项验收：`docs/runbooks/permission-mode-smoke.md`
- Workspace 文件管理验收：`docs/runbooks/workspace-file-management-smoke.md`
- 历史设计索引：`docs/superpowers/INDEX.md`
