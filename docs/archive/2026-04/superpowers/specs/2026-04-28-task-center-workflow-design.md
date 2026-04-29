# Task 中心工作流设计

日期：2026-04-28

## 背景

当前 `apps/web` 已支持项目创建、任务展示、AI 执行、文件/日志、预览和部署，但任务中心仍有两个可用性缺口：

1. 仅能使用项目首个 task，无法在同一项目内切换“当前任务”。
2. 无法在前端继续创建后续 task（如第二轮需求迭代）。

这会导致真实 Coze 风格“连续迭代”链路不完整。

## 目标

1. 在前端任务中心新增“创建后续任务”入口（title + prompt）。
2. 任务列表支持显式选中某条 task 作为当前任务。
3. `运行任务` / `AI 执行` / `预览` / `部署` / `文件` / `日志`均以当前选中 task 为准。
4. 保持现有 control-plane API 兼容，不引入额外后端路由改造。
5. 完成设计/plan/summary 文档闭环与测试验证。

## 非目标

1. 不引入多用户协作、任务评论或复杂权限模型。
2. 不改动 runtime-agent 行为。
3. 不做任务 DAG/依赖编排，仅实现单项目下线性 task 管理。

## 交互设计

### 任务中心

1. 在任务卡片顶部新增“新任务”表单：
   - `任务标题`
   - `任务需求`
   - `创建任务`按钮
2. 创建成功后：
   - 新 task 插入列表头部
   - 自动选中该 task
   - 清空执行输出、日志、文件视图、预览、部署视图，避免跨 task 污染

### 任务列表

1. 每条 task 改为可点击选择。
2. 当前 task 视觉高亮（`Button` 选中态）。
3. 命令面板显示“当前任务：<title>”。

## 数据与状态设计

在 `App.tsx` 增加：

1. `selectedTaskId`：当前选中 task。
2. `newTaskTitle` / `newTaskPrompt` / `taskCreateBusy`：任务创建表单状态。

派生逻辑：

1. `selectedTask = tasks.find(taskId === selectedTaskId) ?? tasks[0] ?? null`
2. 项目切换时重置 `selectedTaskId` 与 task 相关视图状态。

## API 使用

复用已有 control-plane 路由：

- `POST /projects/:id/tasks`
- `GET /projects/:id/tasks`

前端新增 API client：

- `createProjectTask(projectId, { title, prompt })`

## 测试策略（TDD）

1. `api.test.ts`：
   - 新增 `createProjectTask` 请求路径与 payload 验证。
2. `App.test.tsx`：
   - 新增“创建后续任务并按选中任务执行 AI”测试：
     - 创建 task 成功后出现新 task
     - 当前任务切换为新 task
     - `AI 执行` 命中 `/tasks/<newTaskId>/ai-run`

## 验证要求

1. `pnpm --filter @vibe-work/web test`
2. `pnpm --filter @vibe-work/web build`
3. 回归：
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
4. 前端可用性：优先 Browser Use；若 IAB 不可用，采用前端测试 + HTTP smoke 等价验证并留痕。

## 成功标准

1. 前端可在同项目中创建多个 task 并切换当前 task。
2. 执行动作明确绑定当前选中 task。
3. 文档、测试、构建、阶段提交与 push 完整闭环。
