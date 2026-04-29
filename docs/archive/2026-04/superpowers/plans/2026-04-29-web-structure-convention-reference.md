# Web 文件拆分规范对齐（参考 skill-hub-admin）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `apps/web` 按参考项目 `skill-hub-admin` 的方式完成分层拆分，形成稳定可维护的前端开发规范。

**Architecture:** 采用页面层（pages）+ 编排层（hooks）+ 领域逻辑层（lib/workbench）+ 类型层（types）+ 组件层（components）的分层结构。

**Tech Stack:** React、TypeScript、Vite、shadcn、Vitest。

---

## File Structure

- Create: `apps/web/src/pages/WorkbenchPage.tsx`
- Create: `apps/web/src/hooks/use-workbench-page.ts`
- Create: `apps/web/src/lib/workbench/api.ts`
- Create: `apps/web/src/lib/workbench/constants.ts`
- Create: `apps/web/src/lib/workbench/formatters.ts`
- Create: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/components/workbench/project-list-panel.tsx`
- Modify: `apps/web/src/components/workbench/project-create-panel.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/api.test.ts`
- Delete: `apps/web/src/api.ts`
- Delete: `apps/web/src/types.ts`
- Delete: `apps/web/src/workbench-constants.ts`
- Delete: `apps/web/src/workbench-formatters.ts`
- Create: `apps/web/README.md`
- Create: `docs/summaries/2026-04-29-web-structure-convention-reference-summary.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Modify: `README.md`

### Task 1: 目录与职责拆分

- [x] 抽离 `types/workbench.ts` 统一定义领域类型。
- [x] 抽离 `lib/workbench/api.ts` 管理 API 调用。
- [x] 抽离 `lib/workbench/constants.ts` 与 `lib/workbench/formatters.ts`。

### Task 2: 页面编排改造

- [x] 新增 `use-workbench-page` 接管原 `App.tsx` 状态与副作用。
- [x] 新增 `WorkbenchPage` 仅做页面布局与组件拼接。
- [x] 将 `App.tsx` 收敛为入口壳。

### Task 3: 组件与测试对齐

- [x] 更新 workbench 面板组件导入路径到新分层目录。
- [x] 更新 `api.test.ts` 到新 API 模块路径。
- [x] 清理已废弃旧文件，避免双轨结构并存。

### Task 4: 文档与验证

- [x] 新增 `apps/web/README.md` 说明拆分规范与开发约束。
- [x] 运行验证命令：

```bash
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
```

- [x] 更新总结、索引与 handover 留痕。
- [ ] 提交并 push 当前分支。
