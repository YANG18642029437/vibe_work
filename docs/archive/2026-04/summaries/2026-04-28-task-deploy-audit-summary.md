# Task 部署审计快照完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

为 task 部署记录补齐审计快照，让每次 deploy 都可直接追溯到对应的 task 状态、验证状态、plan、summary 和 commit。

## 完成内容

1. control-plane 在 `POST /tasks/:id/deploy` 生成 deployment 时新增 `taskSnapshot`。
2. `GET /tasks/:id/deployments/latest` 与 `GET /tasks/:id/deployments` 均透传 `taskSnapshot`。
3. web 的部署面板新增“交付快照”区块，展示 task 状态、验证状态、commit、plan、summary。
4. web 的部署历史列表新增 commit 展示，空值统一显示“未设置”。

## 关键文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `apps/web/src/styles.css`
- `docs/superpowers/specs/2026-04-28-task-deploy-audit-design.md`
- `docs/superpowers/plans/2026-04-28-task-deploy-audit.md`

## TDD 记录

### 后端红测

新增失败断言：

- `POST /tasks/:id/deploy` 返回 deployment 时包含 `taskSnapshot`；
- `GET /tasks/:id/deployments` 在多次 deploy 时保留各次 snapshot 差异。

运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：预期失败（未实现 `taskSnapshot` 字段）。

### 前端红测

新增失败断言：

- `api.test.ts` 校验 deploy/latest/history 返回的 `taskSnapshot.commitHash`；
- `App.test.tsx` 校验部署面板显示审计 commit 文本。

运行：

```bash
pnpm --filter @vibe-work/web test
```

结果：预期失败（页面尚未渲染审计字段）。

### 绿测

实现后复跑：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/web test
```

结果：

- `control-plane`：`tests 41`、`pass 41`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 6 passed`

## 构建与基础验证

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane build`：`tsc -p tsconfig.json` 成功
- `web build`：`vite build` 成功
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## Docker/K8s smoke

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（绑定 sandbox）
4. `PATCH /tasks/:id`（写入 `planPath`、`summaryPath`、`verificationStatus`、`commitHash`）
5. `POST /tasks/:id/deploy`
6. `GET /tasks/:id/deployments/latest`
7. `GET /tasks/:id/deployments?limit=10`
8. `DELETE /sandboxes/:sandboxId`

关键结果：

```json
{
  "projectId": "project_43294b206805",
  "taskId": "task_a7e0485fd1a8",
  "sandboxId": "2330c192",
  "runExitCode": 0,
  "deploymentId": "deploy_333ab6917dbf",
  "snapshot": {
    "taskStatus": "succeeded",
    "verificationStatus": "passed",
    "planPath": "docs/superpowers/plans/2026-04-28-task-deploy-audit.md",
    "summaryPath": "docs/summaries/2026-04-28-task-deploy-audit-summary.md",
    "commitHash": "smoke-commit-001"
  },
  "historyCount": 1,
  "checks": {
    "deploySnapshotCommit": true,
    "latestSnapshotCommit": true,
    "historySnapshotCommit": true,
    "planPathMatch": true,
    "summaryPathMatch": true
  }
}
```

说明：脚本中的首次 `DELETE` 因客户端默认附带空 JSON content-type 返回 500，随后通过 `curl -X DELETE /sandboxes/2330c192` 完成清理，sandbox 最终删除成功。

## 页面可用性验证

本阶段页面行为通过 React Testing Library 覆盖：运行任务后点击“部署”，页面会展示交付快照与历史 commit。  
Browser Use IAB 本轮未单独启用，采用前端测试 + Docker/K8s smoke 作为等价可用性验证。

## 限制

1. 部署审计快照仍基于进程内存记录，control-plane 重启后历史丢失。
2. 当前 deploy 仍为占位流程，不包含真实外部发布。

## 下一步建议

1. 增加 deployment 详情 API（按 `deploymentId` 查询）并补充 artifact 摘要。
2. 将自然语言任务入口收敛到“自动计划 -> 自动 run-command -> 审计快照 deploy”链路。
