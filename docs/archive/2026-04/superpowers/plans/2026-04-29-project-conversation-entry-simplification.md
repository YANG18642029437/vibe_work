# 项目对话入口收敛与实时刷新执行计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## 目标

收敛项目对话区主入口为单发送按钮，并在执行期间增加实时事件刷新，降低“调试台”感，提升 Coze 式连续对话体验。

## 步骤

- [x] Step 1：重构对话面板按钮布局
- [x] Step 2：增加高级调试折叠区
- [x] Step 3：新增统一发送动作
- [x] Step 4：增加执行期间实时轮询刷新
- [x] Step 5：更新并通过前端测试
- [x] Step 6：更新总结与接手记录、提交推送

## 变更文件

1. `apps/web/src/components/workbench/project-conversation-panel.tsx`
2. `apps/web/src/components/workbench/project-workbench-panel.tsx`
3. `apps/web/src/pages/WorkbenchPage.tsx`
4. `apps/web/src/hooks/use-workbench-page.ts`
5. `apps/web/src/App.test.tsx`

## 验证命令

```bash
pnpm --filter @vibe-work/web test -- App.test.tsx
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
git diff --check
```
