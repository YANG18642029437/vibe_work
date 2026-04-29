# Project / Task API 与部署生命周期

## 定位

本主题合并 Project / Task 账本、执行元数据、任务中心和部署生命周期文档。它定义用户工作流如何从“一个项目里的多个任务”推进到可审计的部署记录。

## Project / Task 账本

- `Project` 是用户工作台入口。
- `Task` 是一次需求、执行或迭代的账本对象。
- Task 记录状态、plan、summary、sandbox 绑定、验证状态和 commit hash。
- 前端可创建后续 task、切换当前 task，并按选中 task 执行 AI 或命令链路。

## 执行元数据

Task 元数据用于把 AI 计划、执行结果、验证状态和阶段交付关联起来：

- `status`
- `planPath`
- `summaryPath`
- `sandboxId`
- `verificationStatus`
- `commitHash`

这些字段是部署审计和 handover 的基础。

## 部署生命周期

当前部署是 MVP 占位记录，不是真实外部发布系统，但已经形成审计链路：

- `POST /tasks/{id}/deploy`：生成部署占位记录。
- `GET /tasks/{id}/deployments/latest`：读取最新部署。
- `GET /tasks/{id}/deployments`：读取部署历史。
- `GET /tasks/{id}/deployments/{deploymentId}`：读取部署详情。
- deployment 记录包含 task snapshot，用于固化 task 状态、验证状态、plan、summary 和 commit。

## 已验证能力

- task deploy smoke：任务执行后可创建 deploy 记录并读取 latest。
- deploy history smoke：同一 task 多次部署后历史顺序正确。
- deploy audit smoke：deployment snapshot 固化 commit、plan、summary、verification。
- deploy detail smoke：可按 deploymentId 读取目标记录详情。

## 当前边界

- 部署 URL、外部平台回执、灰度发布和回滚不在当前 MVP 范围。
- Task 和 Deployment 仍是本地实验账本，不承担多租户或权限隔离。
- 后续真实部署能力应继续复用 deployment audit snapshot，而不是丢弃当前记录模型。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-28-project-task-ledger-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-project-task-ledger.md`
- `docs/archive/2026-04/summaries/2026-04-28-project-task-ledger-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-execution-metadata-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-execution-metadata.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-execution-metadata-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-center-workflow-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-center-workflow.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-center-workflow-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-placeholder-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-placeholder.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-placeholder-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-history-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-history.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-history-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-deploy-audit-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-deploy-audit.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deploy-audit-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-deployment-detail-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-deployment-detail.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-deployment-detail-summary.md`
