# Task 对话时间线完成总结

日期：2026-04-28

## 需求

在已有 Task AI 执行入口基础上，补齐可追溯对话链路：用户 prompt、AI plan、执行 command、执行 result，前后端都可查询和展示。

## 本阶段完成内容

### 1) control-plane：Task conversation store 与 API

新增：

- `apps/control-plane/src/task-conversation-store.ts`

主要能力：

- 新增 `TaskConversationMessage` 模型（`role` + `kind` + `content` + `createdAt`）。
- `run-command` 自动写入 `command/result` 消息。
- `ai-run` 自动写入 `prompt/plan` 消息。
- 新增 `GET /tasks/:id/conversations?limit=100`，支持 task 维度读取时间线。

### 2) web：AI 对话面板

调整：

- `apps/web/src/types.ts`、`apps/web/src/api.ts`、`apps/web/src/App.tsx`
- `apps/web/src/components/workbench/project-workbench-panel.tsx`

主要能力：

- 新增 `readTaskConversations(taskId, limit)` client。
- task 切换、`run-command`、`ai-run` 后自动刷新对话消息。
- 工作台新增“AI 对话”卡片，按时间线展示 `prompt/plan/command/result`。

### 3) 回归修复

- 修复 `apps/web/src/App.test.tsx` 断言歧义：`index.html` 从 `getByText` 调整为 `getAllByText(...).length >= 1`，避免新对话面板与旧区域重复文案触发测试误报。

## 验证记录

### 单元测试与构建

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- control-plane：`tests 48 / pass 48 / fail 0`
- web：`Test Files 2 passed / Tests 10 passed`
- control-plane build / web build / runtime-agent go test 全部通过。

### Docker/K8s 级 smoke（conversation 链路）

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/conversations?limit=10`
5. `DELETE /sandboxes/:sandboxId`

关键检查结果：

- `messageCount = 4`
- `roles = [user, assistant, assistant, system]`
- `kinds = [prompt, plan, command, result]`
- `assistantCommand = true`
- `resultHasExitCode = true`
- sandbox 删除成功

页面可用性等价验证：

- 本阶段以 React Testing Library（`App.test.tsx`）覆盖 AI 执行后“对话消息可见”路径，并配合前端构建通过作为等价可用性验证。

## 风险与后续建议

1. 当前 conversation store 为内存实现，进程重启后历史会丢失；后续可落到持久化账本。
2. 对话面板已可追溯执行链路，下一阶段可补“计划确认/命令可编辑后执行”模式，进一步贴近 Coze Code 交互体验。
