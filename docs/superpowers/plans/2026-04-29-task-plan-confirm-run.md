# Task 计划确认后执行 - 执行计划

## 目标

在 `apps/web` 落地 “AI 先规划 -> 用户确认 -> 执行命令” 的可见状态闭环，提升操作确定性并贴近 Coze 风格。

## 步骤

- [x] 1. Hook 状态改造
  - 在 `use-workbench-page.ts` 增加 `planPendingTaskId` 状态与推导字段。
  - 在 `planSelectedTaskWithAi` 成功时置为当前 task。
  - 在执行成功/任务切换/项目切换/AI 执行成功时清理。

- [x] 2. 组件交互改造
  - 在 `project-workbench-panel.tsx` 增加“计划待确认”状态展示。
  - 增加按钮 `确认并执行计划` 并接入 `onConfirmPlannedTaskExecution`。
  - 保持现有按钮不变，避免破坏既有用户路径。

- [x] 3. 测试补齐
  - 更新 `App.test.tsx`：覆盖 `AI 生成计划 -> 确认并执行计划 -> run-command -> 状态清理`。

- [x] 4. 文档登记
  - 更新 `README.md`、`docs/superpowers/plans/README.md`、`docs/summaries/README.md`。
  - 更新 handover 当前进展。

- [x] 5. 验证
  - `pnpm --filter @vibe-work/web test`
  - `pnpm --filter @vibe-work/web build`

- [x] 6. 总结
  - 新增 `docs/summaries/2026-04-29-task-plan-confirm-run-summary.md`。
