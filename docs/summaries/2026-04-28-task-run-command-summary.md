# Task 最小命令执行编排完成总结

日期：2026-04-28

## 本轮目标

把 Project / Task 账本、Task 执行元数据和 K8s sandbox 执行链路连起来，提供一个 task 级同步执行 API，让 task 能创建或复用 sandbox 执行一条命令并回写状态。

## 已完成内容

- 新增 `POST /tasks/:id/run-command`。
- 请求未传 `sandboxId` 时自动创建 sandbox，并保存到 `SandboxStore`。
- 请求传入 `sandboxId` 时复用已有 sandbox。
- 执行前回写 task：`status=running`、`verificationStatus=not_run`、`sandboxId=<resolved sandbox>`。
- 调用 runtime-agent `/exec` 执行命令。
- 根据 `exitCode` 回写 task：
  - `exitCode=0`：`status=succeeded`、`verificationStatus=passed`
  - `exitCode!=0`：`status=failed`、`verificationStatus=failed`
- sandbox 创建或 runtime 调用抛错时，将 task 回写为 `failed` / `failed` 后继续返回错误。
- `buildServer` 增加可选依赖注入，支持在 API 测试中用 fake sandbox manager 验证编排逻辑。
- 新增成功执行、非 0 exitCode、复用 sandbox、缺失 command、缺失 task、缺失 sandbox 的 API 测试。

## 修改文件

- `README.md`
- `apps/control-plane/README.md`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/control-plane/src/server.ts`
- `docs/superpowers/specs/2026-04-28-task-run-command-design.md`
- `docs/superpowers/plans/2026-04-28-task-run-command.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/2026-04-28-task-run-command-summary.md`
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
POST /tasks/:id/run-command returns 404
tests 23
pass 17
fail 6
```

实现依赖注入和 route 后再次运行测试通过。

## 验证记录

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：

```text
exit code 0
tests 23
pass 23
fail 0
```

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：

```text
exit code 0
tsc -p tsconfig.json 成功
```

```bash
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

```text
exit code 0
ok vibe.work/runtime-agent (cached)
```

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

结果：

```text
exit code 0
image: vibe-work-runtime-agent:local
```

K8s smoke test：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后创建 project、task，并调用 `POST /tasks/:id/run-command`。

payload：

```json
{
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 120,
  "timeoutMs": 5000,
  "command": "printf hello-from-task"
}
```

结果：

```json
{
  "status": "succeeded",
  "verificationStatus": "passed",
  "stdout": "hello-from-task",
  "exitCode": 0,
  "sandboxId": "27d9f39b"
}
```

最后执行 `DELETE /sandboxes/27d9f39b`，返回 `deleted=true`。

## 已知限制

- `run-command` 当前为同步执行，不适合长任务。
- 只支持单条命令，不支持多步骤 plan 自动执行。
- Task、Project、Sandbox 映射仍为内存态。
- `summaryPath`、`commitHash` 仍由后续阶段或调用方写入。

## 下一步建议

推进“任务执行日志快照 API”：让 task 级接口可以直接读取其绑定 sandbox 的日志和最近执行结果，为后续前端工作台或 AI 对话面板提供可观察数据。
