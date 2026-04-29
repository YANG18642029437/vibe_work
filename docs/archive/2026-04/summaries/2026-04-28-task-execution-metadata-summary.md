# Task 执行元数据 API 完成总结

日期：2026-04-28

## 本轮目标

为 `control-plane` 的 task 增加执行元数据更新能力，让 Coze 风格任务中心可以记录阶段状态、关联 sandbox、设计/计划文档、总结文档、验证状态和阶段 commit。

## 已完成内容

- 新增 `ProjectTaskStore.updateTask`，支持更新 task 执行元数据并刷新 `updatedAt`。
- 新增 `UpdateTaskInput`。
- 新增 `PATCH /tasks/:id`：
  - 支持 `status`、`planPath`、`summaryPath`、`sandboxId`、`verificationStatus`、`commitHash`。
  - 校验 `status` 枚举：`pending`、`running`、`succeeded`、`failed`。
  - 校验 `verificationStatus` 枚举：`not_run`、`passed`、`failed`。
  - 校验路径和 ID 字段只能是字符串或 `null`。
  - 空请求体返回 `INVALID_REQUEST`。
  - 不存在 task 返回 `TASK_NOT_FOUND`。
- 修复同毫秒更新时 `updatedAt` 可能不变化的问题，保证更新时间单调前进。
- 新增 store 和 Fastify API 测试。

## 修改文件

- `README.md`
- `apps/control-plane/README.md`
- `apps/control-plane/src/project-task-store.ts`
- `apps/control-plane/src/project-task-store.test.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/control-plane/src/server.ts`
- `docs/superpowers/specs/2026-04-28-task-execution-metadata-design.md`
- `docs/superpowers/plans/2026-04-28-task-execution-metadata.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/2026-04-28-task-execution-metadata-summary.md`
- `docs/summaries/README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`

## TDD 记录

先新增失败测试：

```bash
pnpm --filter @vibe-work/control-plane test
```

首次业务失败结果：

```text
exit code 1
PATCH /tasks/:id returns 404
ProjectTaskStore updateTask is not a function
```

实现 store 和 API 后再次运行，发现同毫秒更新导致 `updatedAt` 未变化；已定位为时间精度边界，并通过单调时间戳修复。

## 验证记录

阶段内测试：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：

```text
exit code 0
tests 17
pass 17
fail 0
```

最终收口验证见 handover 的“最近一次验证”。本阶段不触碰 sandbox 创建、runtime-agent 调用或 K8s 清理链路，因此不新增 Docker/K8s 级验证；沿用 control-plane 单元/API 测试、TypeScript 构建和 runtime-agent Go 测试作为本阶段验证。

## 已知限制

- Project / Task 仍为内存态，control-plane 重启后丢失。
- `PATCH /tasks/:id` 只记录元数据，不自动创建 sandbox、不执行命令、不写 plan/summary 文件。
- `commitHash` 由调用方传入，当前不自动读取 git。

## 下一步建议

进入任务执行编排阶段：创建 task 后自动绑定 sandbox，执行一组最小命令，读取日志，并把 verification、summary 和 commit 信息回写到 task。
