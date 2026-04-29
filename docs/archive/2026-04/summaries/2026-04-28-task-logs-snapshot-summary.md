# Task 执行日志快照 API 完成总结

日期：2026-04-28

## 本轮目标

为 task 增加只读日志快照 API，让调用方可以从任务视角读取其绑定 sandbox 的 runtime-agent 日志，为后续 Coze 风格工作台日志面板和 AI 对话上下文提供可观察数据。

## 已完成内容

- 新增 `GET /tasks/:id/logs`。
- 根据 task 的 `sandboxId` 解析 `SandboxStore` 中的 sandbox。
- 调用 runtime-agent `/logs?limit=<n>` 读取日志。
- 支持 `limit` query，并复用 `config.maxLogsLimit` 截断。
- task 不存在返回 `TASK_NOT_FOUND`。
- task 未绑定 sandbox 返回 `TASK_SANDBOX_NOT_BOUND`。
- task 绑定的 sandbox 不存在返回 `SANDBOX_NOT_FOUND`。
- 新增 API 测试覆盖成功、未绑定、缺失 task、缺失 sandbox。

## 修改文件

- `README.md`
- `apps/control-plane/README.md`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/control-plane/src/server.ts`
- `docs/superpowers/specs/2026-04-28-task-logs-snapshot-design.md`
- `docs/superpowers/plans/2026-04-28-task-logs-snapshot.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/2026-04-28-task-logs-snapshot-summary.md`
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
GET /tasks/:id/logs returns 404
tests 27
pass 23
fail 4
```

实现 route 后再次运行测试通过。

## 验证记录

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：

```text
exit code 0
tests 27
pass 27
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

随后创建 project、task，调用 `POST /tasks/:id/run-command`：

```json
{
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 120,
  "timeoutMs": 5000,
  "command": "printf hello-log-snapshot"
}
```

再调用：

```http
GET /tasks/:id/logs?limit=5
```

结果：

```json
{
  "status": "succeeded",
  "verificationStatus": "passed",
  "stdout": "hello-log-snapshot",
  "logsTotal": 1,
  "hasExecLog": true,
  "sandboxId": "9fabc5d8"
}
```

最后执行 `DELETE /sandboxes/9fabc5d8`，返回 `deleted=true`。

## 已知限制

- 当前为日志快照读取，不支持流式日志。
- 日志仍存放在 runtime-agent 内存中，sandbox 删除或 runtime-agent 重启后不可读。
- Task 仍为内存态，control-plane 重启后任务记录丢失。

## 下一步建议

推进“Task 工作区文件快照 API”：按 task 读取绑定 sandbox 的文件列表和指定文件内容，为 Coze 风格项目工作区预览继续补后端能力。
