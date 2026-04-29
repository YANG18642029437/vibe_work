# 前后端模块拆分完成总结

日期：2026-04-28

## 需求

用户要求：前端后端做好模块拆分，不要把核心逻辑堆在单一文件。

## 本阶段完成内容

### 1) control-plane 后端拆分

新增模块：

- `apps/control-plane/src/server-context.ts`
- `apps/control-plane/src/parsers.ts`
- `apps/control-plane/src/ai-planning.ts`
- `apps/control-plane/src/deployments.ts`
- `apps/control-plane/src/task-execution.ts`
- `apps/control-plane/src/routes/task-routes.ts`
- `apps/control-plane/src/routes/sandbox-routes.ts`

调整：

- `apps/control-plane/src/server.ts` 从“单文件承载全部路由与逻辑”改为“装配入口”。

### 2) web 前端拆分（React + shadcn）

新增模块：

- `apps/web/src/workbench-constants.ts`
- `apps/web/src/workbench-formatters.ts`
- `apps/web/src/components/workbench/project-list-panel.tsx`
- `apps/web/src/components/workbench/project-create-panel.tsx`
- `apps/web/src/components/workbench/project-workbench-panel.tsx`

调整：

- `apps/web/src/App.tsx` 收敛为状态和业务流程编排层。

### 3) 拆分效果（行数）

- `apps/control-plane/src/server.ts`：`782 -> 66`
- `apps/web/src/App.tsx`：`784 -> 477`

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

- control-plane：`tests 46 / pass 46 / fail 0`
- web：`Test Files 2 passed / Tests 9 passed`
- control-plane build / web build / runtime-agent go test 全部通过。

### Docker/K8s 级 smoke（sandbox 执行链路）

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 task 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（写入 `README.md`）
4. `GET /tasks/:id/files/read?path=README.md`
5. `GET /tasks/:id/logs?limit=10`
6. `DELETE /sandboxes/:sandboxId`

关键检查结果：

- `taskStatus = succeeded`
- `verificationStatus = passed`
- `fileContent = module-split-smoke-2`
- sandbox 删除成功

## 风险与后续建议

1. `project-workbench-panel.tsx` 仍然较长，下一阶段可继续按任务中心/部署面板/文件面板再细分子组件。
2. 当前拆分已完成主目标，后续新增能力应优先进入对应模块，避免回流到 `server.ts` 或 `App.tsx`。
