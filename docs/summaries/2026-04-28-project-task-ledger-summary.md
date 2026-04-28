# Project / Task 账本 API 完成总结

日期：2026-04-28

## 本轮目标

为 `control-plane` 增加内存态 Project / Task 账本 API，作为 Coze 风格项目管理和任务中心的后端基础。

## 已完成内容

- 新增 Project / Task 类型定义。
- 新增 `ProjectTaskStore`：
  - 创建 project。
  - 列出 project。
  - 查询 project。
  - 为 project 创建 task。
  - 按 project 列出 task。
  - 查询 task。
- 新增 HTTP API：
  - `POST /projects`
  - `GET /projects`
  - `GET /projects/:id`
  - `POST /projects/:id/tasks`
  - `GET /projects/:id/tasks`
  - `GET /tasks/:id`
- 新增 store 单元测试和 Fastify API 测试。
- 保持第一版内存态，不引入数据库、AI 模型调用或任务队列。

## 修改文件

- `README.md`
- `apps/control-plane/README.md`
- `apps/control-plane/src/types.ts`
- `apps/control-plane/src/project-task-store.ts`
- `apps/control-plane/src/project-task-store.test.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/control-plane/src/server.ts`
- `docs/superpowers/specs/2026-04-28-project-task-ledger-design.md`
- `docs/superpowers/plans/2026-04-28-project-task-ledger.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/2026-04-28-project-task-ledger-summary.md`
- `docs/summaries/README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`

## TDD 记录

先新增失败测试：

```bash
pnpm --filter @vibe-work/control-plane test
```

首次结果：

```text
exit code 1
project-task-store.js module not found
POST /projects returns 404
```

随后实现 `ProjectTaskStore`、类型和 API routes，再次运行测试通过。

## 验证记录

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：

```text
exit code 0
tests 11
pass 11
fail 0
```

收口执行：

```bash
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
git status --short -uall
```

结果：

```text
control-plane build 首次发现 server.ts optional 字段未被 TypeScript 收窄，已改为局部变量校验后传入。
最终 control-plane build：exit code 0
runtime-agent go test：exit code 0，ok vibe.work/runtime-agent (cached)
```

## 已知限制

- Project / Task 账本当前为内存态，control-plane 重启后丢失。
- Task 只支持创建 `pending` 状态，尚未支持状态更新。
- Task 尚未绑定 sandbox、plan、summary、verification 和 commit，这些将在任务执行编排阶段补齐。

## 下一步建议

继续推进任务执行编排阶段：让 task 绑定 sandbox，记录 plan、执行日志、验证结果、summary 和 commit hash。
