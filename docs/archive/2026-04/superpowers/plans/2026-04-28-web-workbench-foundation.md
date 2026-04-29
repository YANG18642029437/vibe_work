# 用户前端工作台基础壳 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `apps/web` 用户前端工作台，让用户能通过页面创建项目和初始任务，并看到任务运行、日志、预览和部署入口。

**Architecture:** 使用 React + Vite 建立单页工作台，API client 通过 `/api` 相对路径访问 control-plane。Vite dev server 代理 `/api` 到 `http://127.0.0.1:8337`，页面状态由 `App.tsx` 管理，测试覆盖 API client 和页面主路径。

**Tech Stack:** React、Vite、TypeScript、Vitest、Testing Library、lucide-react、现有 Fastify control-plane API。

---

## File Structure

- Create: `apps/web/package.json`，定义 web package、脚本和依赖。
- Create: `apps/web/index.html`，Vite HTML 入口。
- Create: `apps/web/tsconfig.json`，前端 TypeScript 配置。
- Create: `apps/web/vite.config.ts`，Vite、Vitest 和 `/api` proxy 配置。
- Create: `apps/web/src/types.ts`，Project、Task、日志和执行结果类型。
- Create: `apps/web/src/api.ts`，control-plane API client。
- Create: `apps/web/src/api.test.ts`，API client TDD 测试。
- Create: `apps/web/src/App.tsx`，工作台页面。
- Create: `apps/web/src/App.test.tsx`，页面主路径 TDD 测试。
- Create: `apps/web/src/main.tsx`，React 挂载入口。
- Create: `apps/web/src/styles.css`，工作台样式。
- Modify: `package.json`，增加 web dev/build/test 脚本。
- Modify: `README.md`，登记 `apps/web` 当前能力。
- Modify: `docs/superpowers/plans/README.md`，登记本计划。
- Modify: `docs/summaries/README.md`，登记本总结。
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`，更新进度、验证和下一步。
- Create: `docs/summaries/2026-04-28-web-workbench-foundation-summary.md`，记录结果和验证。

### Task 1: 创建前端 package 与测试骨架

- [x] **Step 1: 写 API client 失败测试**

创建 `apps/web/src/api.test.ts`，测试 `createProjectWithInitialTask` 会依次调用 `POST /api/projects` 和 `POST /api/projects/:id/tasks`。

Expected failing reason: `Cannot find module './api'` 或导出函数不存在。

- [x] **Step 2: 写页面失败测试**

创建 `apps/web/src/App.test.tsx`，测试页面提交项目后出现项目名称和初始任务标题。

Expected failing reason: `Cannot find module './App'` 或页面元素不存在。

- [x] **Step 3: 创建 package/config**

创建 `apps/web/package.json`、`index.html`、`tsconfig.json`、`vite.config.ts`，并在根 `package.json` 增加：

```json
"dev:web": "pnpm --filter @vibe-work/web dev",
"build:web": "pnpm --filter @vibe-work/web build",
"test:web": "pnpm --filter @vibe-work/web test"
```

- [x] **Step 4: 安装依赖并运行失败测试**

Run:

```bash
pnpm install
pnpm --filter @vibe-work/web test
```

Expected: 测试运行但因实现缺失失败。

### Task 2: 实现 API client

- [x] **Step 1: 创建类型**

在 `apps/web/src/types.ts` 定义 `ProjectRecord`、`TaskRecord`、`ProjectType`、`RunCommandResult`、`TaskLogsResult`。

- [x] **Step 2: 实现 `api.ts`**

实现以下函数：

```ts
export const listProjects = async (): Promise<ProjectRecord[]>;
export const listProjectTasks = async (projectId: string): Promise<TaskRecord[]>;
export const createProjectWithInitialTask = async (input: CreateProjectInput): Promise<CreateProjectResult>;
export const runTaskCommand = async (taskId: string, command: string): Promise<RunCommandResult>;
export const readTaskLogs = async (taskId: string): Promise<TaskLogsResult>;
```

- [x] **Step 3: 运行 API 测试**

Run:

```bash
pnpm --filter @vibe-work/web test -- src/api.test.ts
```

Expected: API client 测试通过。

### Task 3: 实现工作台页面

- [x] **Step 1: 实现 `App.tsx`**

页面包含项目列表、项目创建表单、任务列表、命令运行入口、执行输出、日志区域、预览入口和部署入口。

- [x] **Step 2: 实现样式**

在 `styles.css` 中实现工作台布局、按钮、状态徽标、日志面板和响应式布局。

- [x] **Step 3: 运行页面测试**

Run:

```bash
pnpm --filter @vibe-work/web test -- src/App.test.tsx
```

Expected: 页面主路径测试通过。

### Task 4: 全量验证和浏览器检查

- [x] **Step 1: 前端测试**

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: exit code 0。

- [x] **Step 2: 前端构建**

Run:

```bash
pnpm --filter @vibe-work/web build
```

Expected: exit code 0。

- [x] **Step 3: 后端回归验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected: 全部 exit code 0。

- [x] **Step 4: 本地页面验证**

Run:

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
pnpm --filter @vibe-work/web dev --host 127.0.0.1 --port 5173
```

打开 `http://127.0.0.1:5173`，创建一个网页应用项目，确认项目列表和初始任务出现。

### Task 5: 文档、提交和推送

- [x] **Step 1: 更新 README、summary 和 handover**

记录 `apps/web` 能力、验证命令、浏览器检查结果和下一步。

- [x] **Step 2: 提交并 push**

Run:

```bash
git add package.json pnpm-lock.yaml README.md apps/web docs/superpowers/specs/2026-04-28-web-workbench-foundation-design.md docs/superpowers/plans/2026-04-28-web-workbench-foundation.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-web-workbench-foundation-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add web workbench foundation"
git push origin codex/coze-mvp-foundation
```
