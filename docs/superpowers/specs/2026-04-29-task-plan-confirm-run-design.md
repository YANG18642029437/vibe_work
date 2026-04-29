# 2026-04-29 Task 计划确认后执行设计

## 1. 背景

当前 `apps/web` 已有 `AI 生成计划` 与 `AI 执行` 两种入口，但用户在“先规划、再确认、再执行”的链路上仍有割裂感：

1. `AI 生成计划` 后虽然会回填命令，但界面没有明确“待确认”状态。
2. 用户很难判断“下一步该点什么”，易误触发 `AI 执行` 或直接运行旧命令。
3. 与 Coze 风格的“阶段感”相比，当前流程缺少可见的状态门。

## 2. 目标

实现 Task 级“计划确认后执行”模式：

1. 用户点击 `AI 生成计划` 后，进入“计划待确认”状态。
2. 用户可编辑回填命令。
3. 用户点击 `确认并执行计划` 后，走现有 `/tasks/:id/run-command` 执行链路。
4. 执行成功或切换任务后清理“待确认”状态。

## 3. 非目标

1. 不改后端 API 协议（不新增后端接口）。
2. 不移除 `AI 执行`（仍保留一键规划+执行能力）。
3. 不做多版本计划历史（仅保留单个当前待确认计划）。

## 4. 方案概览

在 `useWorkbenchPage` 增加前端状态机字段：

1. `planPendingTaskId: string | null`：当前处于“待确认执行”的 task。
2. `planPending: boolean`：由 `planPendingTaskId === selectedTask?.taskId` 推导。

状态迁移：

1. `AI 生成计划` 成功：`planPendingTaskId = taskId`。
2. 手动运行命令成功：若命中当前 task，清理 `planPendingTaskId`。
3. `AI 执行` 成功：清理 `planPendingTaskId`（该路径已直接执行）。
4. 切换任务、切换项目、创建新任务：清理 `planPendingTaskId`。

## 5. 交互改造

`ProjectWorkbenchPanel` 在“执行”卡片增加：

1. 状态提示文案：
   - `计划待确认：可编辑命令后执行`
   - `暂无待确认计划`
2. 新按钮 `确认并执行计划`：
   - 仅在 `planPending` 时可用；
   - 点击调用 `onConfirmPlannedTaskExecution`；
   - 实际复用 `runSelectedTask` 执行链路。
3. 原有按钮语义保持：
   - `运行任务`：直接执行当前命令；
   - `AI 生成计划`：只规划不执行；
   - `AI 执行`：一键规划并执行。

## 6. 测试策略

新增/更新前端测试：

1. `AI 生成计划` 后出现 `确认并执行计划`。
2. 点击确认后触发 `/tasks/:id/run-command`。
3. 执行完成后“待确认”状态消失。

现有回归：

1. 项目创建与初始任务流程不受影响。
2. AI 执行、日志、文件、预览、部署流程不回归。

## 7. 风险与缓解

风险：

1. 任务切换时残留“待确认”状态造成误执行。
2. 命令被编辑后与计划文案不一致。

缓解：

1. 在 `selectProject/selectTask/createFollowupTask/runSelectedTaskWithAi` 显式清理状态。
2. 状态文案明确“可编辑命令后执行”，把编辑视为预期行为。
