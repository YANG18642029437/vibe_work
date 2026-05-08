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
- 维护 SSE subscribe、replay、live stream 和 browser takeover。
- 读取 sandbox workspace 文件树和文件内容。
- 持久化 transcript、history inputs、process state 和 pending approvals。
- 提供 approval 最小闭环 API。

## Entry Points

- `apps/agent-dialog/src/index.ts`
- `apps/agent-dialog/src/server.ts`
- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/session-supervisor.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`
- `apps/agent-dialog/src/providers/provider-registry.ts`

## Read Next

- 架构与目录：`ARCHITECTURE.md`
- 核心流程：`FLOWS.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run: `pnpm --dir apps/agent-dialog dev`
- Test: `pnpm --dir apps/agent-dialog test`
- Typecheck: `pnpm --dir apps/agent-dialog typecheck`
- Build: `pnpm --dir apps/agent-dialog build`

## Hard Rules

- `agent-dialog` 是 Web 运行期消息、SSE、workspace 文件、transcript、approval 的浏览器 API 所在模块。
- session 状态必须落在 `stateRoot`，默认由 control-plane 下发为 `/workspace/.agent-state/<projectId>`。
- workspace 文件访问必须经过 `workspace-path` 的路径约束，不能允许逃逸 workspace root。
- provider adapter 只能输出统一 `AgentEvent`，不要让 Web 直接依赖 provider 私有事件。
- runtime access token 是后置项时，本地开发可以 `authMode=none`，但不要在代码或文档中记录敏感凭证。
