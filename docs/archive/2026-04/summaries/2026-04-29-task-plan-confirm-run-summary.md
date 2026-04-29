# Task 计划确认后执行完成总结

日期：2026-04-29
分支：`codex/coze-mvp-foundation`

## 目标

落地 “AI 先规划 -> 用户确认 -> 执行命令” 的 Task 执行闭环，减少误触发执行并增强步骤可见性。

## 完成内容

1. `use-workbench-page.ts`
   - 新增 `planPendingTaskId` 状态。
   - 新增 `planPending` 推导字段。
   - `AI 生成计划` 成功后进入待确认状态。
   - 在任务/项目切换、AI 执行、手动执行成功后清理待确认状态。
   - 新增 `confirmPlannedTaskExecution` 动作，复用 `runSelectedTask` 执行链路。

2. `project-workbench-panel.tsx`
   - 新增状态提示：`计划待确认：可编辑命令后执行` / `暂无待确认计划`。
   - 新增按钮：`确认并执行计划`（仅待确认状态可用）。
   - 保留原有 `运行任务`、`AI 生成计划`、`AI 执行` 三条路径。

3. `WorkbenchPage.tsx`
   - 接入 `planPending` 与 `onConfirmPlannedTaskExecution` 新 props。

4. `App.test.tsx`
   - 强化 `AI 生成计划` 用例：
     - 计划生成后不会立即调用 `/run-command`；
     - 点击 `确认并执行计划` 后才调用 `/run-command`；
     - 执行后待确认状态清理。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

结果：

1. `web test`：`Test Files 2 passed`、`Tests 12 passed`。
2. `web build`：通过。

## 影响说明

1. 不改后端 API 与数据模型。
2. `AI 执行` 仍可一键规划+执行；新增的是“计划确认后执行”可选路径。
3. 用户可在确认前编辑命令，执行入口更清晰。
