# Task 6 Codex/Claude provider 最小真实链路阶段总结

> 2026-05-08 更新：Codex 链路已切换到 `codex_app_server`，`codex_exec` 已下线。

## 完成内容

- 新增 `CodexAppServerProvider`：
  - 使用本机或容器内 `codex app-server --listen stdio://`。
  - 将 app-server JSON-RPC 事件归一为 `turn.started`、`message.user`、`assistant.delta`、`assistant.message`、`turn.completed`。
  - `CODEX_BINARY` 可指定二进制路径。
  - `CODEX_SANDBOX_MODE` 可覆盖 sandbox mode；本地 smoke 使用 `read-only`，真实写文件链路默认 `workspace-write`。
- 新增 `ClaudeProvider`：
  - 使用官方 `@anthropic-ai/claude-agent-sdk@0.2.132`。
  - 固定 `cwd=workspacePath`。
  - 将 partial `stream_event` 转为 `assistant.delta`。
  - 将最终 `assistant` message 转为 `assistant.message`。
  - 将 SDK `session_id` 作为 `externalSessionId` 输出，给后续 resume 使用。
  - 默认 `CLAUDE_PERMISSION_MODE=dontAsk`，避免本地 smoke 阶段卡在交互式权限确认。
- `provider-registry` 已按 `provider/runnerMode` 选择真实 provider：
  - `codex + codex_app_server -> CodexAppServerProvider`
  - `claude + claude_sdk -> ClaudeProvider`
  - 其他组合仍回落 fake provider。
- 新增 provider contract tests：
  - `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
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
- runnerMode: `codex_app_server`
- workspace path: `/tmp/vibe-work-codex-local-debug`
- observed events: `turn.started`、`message.user`、`assistant.delta=OK`、`assistant.message=OK`、`turn.completed`

Claude smoke 观察：

- provider: `claude`
- runnerMode: `claude_sdk`
- SDK: `@anthropic-ai/claude-agent-sdk@0.2.132`
- workspace path: `/tmp/vibe-work-claude-local-debug`
- observed events: `turn.started`、`message.user`、`assistant.delta=OK`、`assistant.message=OK`、`turn.completed`
- observed externalSessionId: `58f4434e-807a-45d8-b1ac-bbf76097a055`

## 当前边界

- 当前 Codex/Claude provider 是最小单 turn 链路，尚未实现真正的 interrupt 控制命令。
- Claude approval 尚未接 SDK `canUseTool`，当前本地 smoke 使用 `dontAsk`。
- Codex approval、透明 diff 细化仍有待补强，当前已走 `codex_app_server` resume 链路。
- Docker/OpenSandbox 镜像集成尚未在本阶段重建验证；按调试约束，下一步在本地 provider 稳定后再做镜像和 OpenSandbox smoke。

## 后续 Web 控制台要求

用户确认 Web 左侧 `AgentDialogPanel` 需要参考 yepanywhere 的监督体验继续增强，已记录到 Web 设计文档和 MVP 执行计划 Task 7。

后续实现范围：

- 等待提示：`turn.started` 后展示 Agent 正在思考/执行，收到输出或 `turn.completed` 后收起。
- 错误可见：`error` 事件展示真实失败原因，不再只显示“重连中”。
- 上下文空间：展示 provider 返回的上下文 token 使用和剩余空间；缺失时显示 unknown，不伪造数据。
- 模型选择：项目 provider 固定，但当前消息可以选择对应 provider 的 model。
- 技能选择：当前消息可以选择技能标签，第一版作为 metadata/prompt context 传给 agent-dialog。
- 用户确认：`approval_requested` 展示确认卡片；后端 API 未接入前按钮明确显示待接入。
- 事件卡片：工具调用、文件变更、deferred queue 和 replay gap 都应有可读 UI。

本地 Web 联调注意：

- 容器正式路径仍是 `/workspace/projects/<projectId>`。
- 宿主机本地 agent-dialog 调试需要 Web 使用 `VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects` 覆盖 workspace root。
