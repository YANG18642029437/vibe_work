# agent-dialog

## Summary

容器内 Agent Dialog runtime 服务，负责与 Codex app-server、Claude Agent SDK 或 fake provider 通信，并向 Web 输出统一事件流和工作台运行期 API。

## Path

`apps/agent-dialog`

## Tech Stack

- Language: TypeScript
- Runtime: Node.js
- HTTP Framework: Fastify
- Test Runner: Vitest
- Providers: Codex app-server, Claude Agent SDK, fake provider

## Responsibilities

- 创建、恢复和查询 `agent-dialog` session。
- 管理单 session 的 `DialogProcess`、消息队列、provider turn 和中断。
- 统一 Codex/Claude/fake provider 输出为 `AgentEvent`。
- 提供 runtime 级 `model` 与 `permission mode` 切换，并通过 `mode-change` / `status` 同步给 Web。
- 维护 SSE subscribe、replay、live stream 和 browser takeover。
- 读取 sandbox workspace 文件树和文件内容。
- 提供 workspace 文件 preview/raw API，负责文件类型识别、路径安全、PDF/图片 raw 读取和 Office 轻量摘要。
- 提供 workspace terminal API，负责 sandbox shell process、WebSocket 输入输出、resize 和关闭。
- 执行 sandbox 内 Git ensure/status/diff/log，并维护 `.agent-state/git-remote.json` 的非敏感 remote 元数据。
- 管理本机内网访问 runtime capability：local-intranet allowlist、lease、connector relay 和请求日志。
- 持久化 transcript、history inputs、process state 和 pending approvals。
- 提供 approval 最小闭环 API（含 `approve_accept_edits` 联动切换）。

## Entry Points

- `apps/agent-dialog/src/index.ts`
- `apps/agent-dialog/src/server.ts`
- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/terminal/terminal-manager.ts`
- `apps/agent-dialog/src/sessions/session-supervisor.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/providers/provider-registry.ts`

## Read Next

- 架构与目录：`ARCHITECTURE.md`
- Provider 接入指南：`PROVIDER-INTEGRATION.md`
- 修改历史：`TASKS.md`
- AgentEvent 规格：`../../../openspec/specs/agent-event/spec.md`
- Provider Capability 规格：`../../../openspec/specs/provider-capability/spec.md`
- Upload Attachment 规格：`../../../openspec/specs/upload-attachment/spec.md`
- 跨模块协议：`../../protocols/workspace-file-preview.md`
- Session Runtime 规格：`../../../openspec/specs/session-runtime/spec.md`
- 版本控制协议：`../../protocols/workspace-version-control.md`
- 终端协议：`../../protocols/workspace-terminal.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run: `./deploy/local-fake/start-agent-dialog.sh`
- Test: `pnpm --dir apps/agent-dialog test`
- Typecheck: `pnpm --dir apps/agent-dialog typecheck`
- Build: `pnpm --dir apps/agent-dialog build`

## Hard Rules

- `agent-dialog` 是 Web 运行期消息、SSE、workspace 文件、transcript、approval 的浏览器 API 所在模块。
- session 状态必须落在 `stateRoot`，当前 control-plane 默认按 workspace 解析为 `<workspacePath>/.agent-state`。
- workspace 文件访问必须经过 `workspace-path` 的路径约束，不能允许逃逸 workspace root。
- provider adapter 只能输出统一 `AgentEvent`，不要让 Web 直接依赖 provider 私有事件。
- `AGENT_DIALOG_TOKEN` 只保护 control-plane 创建/恢复 session 的内部请求；fake 本地测试链路必须保持为空，因为浏览器直连 agent-dialog 且 control-plane 返回 `authMode=none`。浏览器 runtime token 仍是后置项。
