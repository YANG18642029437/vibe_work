# Task 部署入口占位执行记录完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

补齐 Coze 风格工作台的部署入口最小闭环：让用户可以在任务执行后点击“部署”，并看到 task 级部署结果与可审计日志。

## 完成内容

1. control-plane 新增 `POST /tasks/:id/deploy`，生成 task 的 latest 部署占位记录。
2. control-plane 新增 `GET /tasks/:id/deployments/latest`，返回该 task 最新部署记录。
3. 部署记录包含 `deploymentId`、`taskId`、`sandboxId`、`target`、`status`、`message`、`logs`、`previewPath`、时间戳。
4. 前端 `apps/web` 启用“部署”按钮（task 已绑定 sandbox 时可点击）。
5. 页面新增“部署”面板，展示部署状态、target、message 与 logs。
6. 项目切换、创建项目和重新运行任务时会清空旧部署结果，避免跨 task 污染。

## 关键文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `apps/web/src/styles.css`
- `docs/superpowers/specs/2026-04-28-task-deploy-placeholder-design.md`
- `docs/superpowers/plans/2026-04-28-task-deploy-placeholder.md`

## TDD 记录

### 后端红测

新增失败测试：

- `POST /tasks/:id/deploy creates deployment record for bound sandbox`
- `GET /tasks/:id/deployments/latest returns latest deployment`
- `GET /tasks/:id/deployments/latest returns DEPLOYMENT_NOT_FOUND without record`
- `POST /tasks/:id/deploy rejects task without sandbox`

运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：4 条 deploy 测试失败，均为预期（路由未实现时返回 404）。

### 前端红测

新增失败测试：

- `api.test.ts`：`deployTask` / `readLatestTaskDeployment`
- `App.test.tsx`：点击“部署”后出现部署结果面板

运行：

```bash
pnpm --filter @vibe-work/web test
```

结果：预期失败（`deployTask` 未实现、页面无部署展示）。

### 绿测

实现后重新运行：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/web test
```

结果：

- `control-plane`：`tests 37`、`pass 37`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 6 passed`

## 构建与基础验证

```bash
git diff --check
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane build` / `web build`：exit code 0
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## Docker/K8s smoke

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

然后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `index.html` 并绑定 sandbox）
4. `POST /tasks/:id/deploy`
5. `GET /tasks/:id/deployments/latest`
6. `DELETE /sandboxes/:sandboxId`

关键结果：

```json
{
  "projectId": "project_ebddf9a94bc0",
  "taskId": "task_4fdb67a0e6df",
  "sandboxId": "0c852444",
  "runExitCode": 0,
  "deploymentId": "deploy_333b5117ea25",
  "deploymentStatus": "ready",
  "deploymentTarget": "k8s-sandbox",
  "latestMatched": true,
  "logsCount": 3
}
```

sandbox 删除成功：`DELETE /sandboxes/0c852444` 返回 200。

## 页面可用性验证

本阶段页面行为通过 React Testing Library 覆盖（运行任务后点击“部署”，部署面板出现 `deployment placeholder completed` 与日志内容）。  
Browser Use IAB 后端在本地环境仍未暴露可连接实例，采用测试驱动与 HTTP smoke 作为等价验证路径。

## 限制

1. 部署记录为 control-plane 进程内存存储，服务重启后会丢失。
2. 当前 deploy 为占位执行，不触发真实云发布或外部资源创建。

## 下一步建议

1. 增加 deployment 历史列表（而非仅 latest）。
2. 把自然语言任务入口逐步接到“自动执行 + 自动部署占位”链路。
3. 在 deploy 记录中补充 artifact 元信息（文件摘要、入口路径、任务快照）。
