# Task 6 Codex/Claude provider 最小真实链路阶段总结

## 完成内容

- 新增 `CodexExecProvider`：
  - 使用本机或容器内 `codex exec --json`。
  - 将 Codex JSONL 输出归一为 `run_started`、`user_message`、`assistant_delta`、`assistant_message`、`complete`。
  - `CODEX_BINARY` 可指定二进制路径。
  - `CODEX_SANDBOX_MODE` 可覆盖 sandbox mode；本地 smoke 使用 `read-only`，真实写文件链路默认 `workspace-write`。
- 新增 `ClaudeProvider`：
  - 使用官方 `@anthropic-ai/claude-agent-sdk@0.2.132`。
  - 固定 `cwd=workspacePath`。
  - 将 partial `stream_event` 转为 `assistant_delta`。
  - 将最终 `assistant` message 转为 `assistant_message`。
  - 将 SDK `session_id` 作为 `externalSessionId` 输出，给后续 resume 使用。
  - 默认 `CLAUDE_PERMISSION_MODE=dontAsk`，避免本地 smoke 阶段卡在交互式权限确认。
- `provider-registry` 已按 `provider/runnerMode` 选择真实 provider：
  - `codex + codex_exec -> CodexExecProvider`
  - `claude + claude_sdk -> ClaudeProvider`
  - 其他组合仍回落 fake provider。
- 新增 provider contract tests：
  - `apps/agent-dialog/tests/providers/codex-exec-provider-contract.test.ts`
  - `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`
- 升级 `apps/agent-dialog` 的 `zod` 到 `4.4.3`，满足 Claude SDK peer dependency。
- 保留 Docker 集成准备项：
  - `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile` 安装 `@openai/codex@0.128.0`。
  - `deploy/opensandbox/start-agent-dialog-code-interpreter.sh` 启动前加载 OpenSandbox Node 环境，确保容器内 `node/pnpm/codex` PATH 可见。
  - 本阶段未重建镜像，遵循“本地 provider 调试通过后再做 Docker/OpenSandbox smoke”的约束。

## 验证命令

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog build
```

结果：

- 6 个 test file 通过。
- 10 个 test case 通过。
- `tsc --noEmit` 通过。
- `tsc -p tsconfig.json` 构建通过。

## 本地真实 provider smoke

本阶段遵循本地优先调试约束：先用宿主机本地 Codex/Claude 跑通，不因为每次 provider 代码修改而重建 Docker 镜像。

本机二进制：

```text
codex-cli 0.128.0
claude 2.1.132
```

本地 agent-dialog：

```bash
CODEX_BINARY=/opt/homebrew/bin/codex \
CODEX_SANDBOX_MODE=read-only \
CLAUDE_PERMISSION_MODE=dontAsk \
AGENT_DIALOG_HOST=127.0.0.1 \
AGENT_DIALOG_PORT=8789 \
pnpm --dir apps/agent-dialog dev
```

Codex smoke 观察：

- provider: `codex`
- runnerMode: `codex_exec`
- workspace path: `/tmp/vibe-work-codex-local-debug`
- observed events: `run_started`、`user_message`、`assistant_delta=OK`、`assistant_message=OK`、`complete`

Claude smoke 观察：

- provider: `claude`
- runnerMode: `claude_sdk`
- SDK: `@anthropic-ai/claude-agent-sdk@0.2.132`
- workspace path: `/tmp/vibe-work-claude-local-debug`
- observed events: `run_started`、`user_message`、`assistant_delta=OK`、`assistant_message=OK`、`complete`
- observed externalSessionId: `58f4434e-807a-45d8-b1ac-bbf76097a055`

## 当前边界

- 当前 Codex/Claude provider 是最小单 turn 链路，尚未实现真正的 interrupt 控制命令。
- Claude approval 尚未接 SDK `canUseTool`，当前本地 smoke 使用 `dontAsk`。
- Codex approval、resume、透明 diff 留给后续 `codex_app_server` 或更完整的 CLI 事件解析阶段。
- Docker/OpenSandbox 镜像集成尚未在本阶段重建验证；按调试约束，下一步在本地 provider 稳定后再做镜像和 OpenSandbox smoke。
