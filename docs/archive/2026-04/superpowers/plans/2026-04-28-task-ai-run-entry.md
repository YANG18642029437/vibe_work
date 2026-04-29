# Task AI 自然语言执行入口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 task 级 AI 执行入口，让自然语言可自动规划命令并在 sandbox 内执行。

**Architecture:** control-plane 新增 `POST /tasks/:id/ai-run`，先 rule-based 规划命令，再复用现有执行链路回写 task。web 新增 `AI 输入 + AI 执行` 与 planning 展示，执行后沿用现有日志/文件刷新路径。

**Tech Stack:** Fastify、TypeScript、React、Vite、Vitest、node:test、Go runtime-agent、Docker/K8s smoke。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`
- Modify: `apps/web/src/types.ts`
- Modify: `apps/web/src/api.ts`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Modify: `apps/web/src/index.css`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-ai-run-entry-summary.md`

### Task 1: control-plane AI 执行入口（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `POST /tasks/:id/ai-run plans html scaffold command from prompt`
- `POST /tasks/:id/ai-run falls back to task prompt`
- `POST /tasks/:id/ai-run returns INVALID_REQUEST when prompt missing`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因 `POST /tasks/:id/ai-run` 未实现而失败。

- [x] **Step 2: 实现后端**

在 `apps/control-plane/src/server.ts`：

1. 新增 AI run 请求类型和 planning 返回类型；
2. 新增 rule-based planner（`html_scaffold` / `ts_scaffold` / `readme_seed`）；
3. 新增 `POST /tasks/:id/ai-run`，生成 planning 后执行命令并返回 `planning + execution`；
4. 复用现有 task 状态回写与 sandbox 绑定行为。

- [x] **Step 3: 运行后端测试**

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web AI 入口与规划展示（先红后绿）

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`：

- 新增 `runTaskWithAi` mock 和断言。

更新 `apps/web/src/App.test.tsx`：

- 覆盖点击 “AI 执行” 后显示 planning 策略和命令。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因页面和 API client 未实现 AI 入口而失败。

- [x] **Step 2: 实现前端**

在 `apps/web/src/types.ts` 增加 AI run 结果类型；  
在 `apps/web/src/api.ts` 增加 `runTaskWithAi`；  
在 `apps/web/src/App.tsx` 新增 AI 输入、AI 执行按钮和 planning 展示；  
在 `apps/web/src/index.css` 与 shadcn 主题中补齐样式。

- [x] **Step 3: 运行前端测试**

```bash
pnpm --filter @vibe-work/web test
```

Expected: web 测试通过。

### Task 3: 验证、smoke、文档与提交

- [x] **Step 1: 全量验证**

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

- [x] **Step 2: Docker/K8s smoke**

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 流程：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/files/read`（验证 `index.html` 或 `README.md`）
5. `DELETE /sandboxes/:sandboxId`

- [x] **Step 3: 更新文档**

补 summary，更新 README、索引与 handover。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-ai-run-entry-design.md docs/superpowers/plans/2026-04-28-task-ai-run-entry.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-ai-run-entry-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task ai-run entry flow"
git push origin codex/coze-mvp-foundation
```
