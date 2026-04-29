# Web 前端结构优化（React + shadcn）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `apps/web` 从自定义样式主导结构升级为 React + shadcn 组件体系，同时保持现有业务能力可用。

**Architecture:** 在 Vite + React 单页应用内引入 Tailwind v4 与 shadcn 组件，重构 `App.tsx` UI 结构；API 调用层保持不变。

**Tech Stack:** React、TypeScript、Vite、Tailwind CSS v4、shadcn、Vitest、Fastify control-plane。

---

## File Structure

- Modify: `apps/web/package.json`
- Modify: `apps/web/tsconfig.json`
- Modify: `apps/web/vite.config.ts`
- Modify: `apps/web/src/main.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Create: `apps/web/components.json`
- Create: `apps/web/src/index.css`
- Create: `apps/web/src/components/ui/button.tsx`
- Create: `apps/web/src/components/ui/card.tsx`
- Create: `apps/web/src/components/ui/input.tsx`
- Create: `apps/web/src/components/ui/textarea.tsx`
- Create: `apps/web/src/components/ui/badge.tsx`
- Create: `apps/web/src/components/ui/separator.tsx`
- Create: `apps/web/src/lib/utils.ts`
- Delete: `apps/web/src/styles.css`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-web-shadcn-optimization-summary.md`

### Task 1: 接入 shadcn 基础设施

- [x] 安装 Tailwind v4 与 shadcn 所需依赖。
- [x] 配置 `@/*` 别名（`tsconfig` + `vite.config`）。
- [x] 初始化 `components.json` 与基础主题（`src/index.css`）。
- [x] 通过 shadcn CLI 添加基础 UI 组件（button/card/input/textarea/badge/separator）。

### Task 2: 页面结构迁移

- [x] 使用 shadcn 组件重构 `App.tsx` 的三栏工作台布局。
- [x] 保留项目创建、AI 执行、命令执行、文件/日志、预览、部署交互链路。
- [x] 将样式入口切换到 `src/index.css` 并删除旧 `styles.css`。

### Task 3: 回归修复与验证

- [x] 修复重构引入的可访问语义回归（heading 查询失败）。
- [x] 运行 `pnpm --filter @vibe-work/web test`。
- [x] 运行 `pnpm --filter @vibe-work/web build`。
- [x] 运行后端/运行时回归：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

### Task 4: 文档与提交流程

- [x] 补齐设计/计划/总结文档与索引登记。
- [x] 阶段完成后提交并 push 当前分支。

提交命令（阶段收尾）：

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web docs/superpowers/specs/2026-04-28-task-ai-run-entry-design.md docs/superpowers/specs/2026-04-28-web-shadcn-optimization-design.md docs/superpowers/plans/2026-04-28-task-ai-run-entry.md docs/superpowers/plans/2026-04-28-web-shadcn-optimization.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-ai-run-entry-summary.md docs/summaries/2026-04-28-web-shadcn-optimization-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md pnpm-lock.yaml
git commit -m "feat: add task ai-run entry and migrate web ui to shadcn"
git push origin codex/coze-mvp-foundation
```
