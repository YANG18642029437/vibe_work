# Task 1 Summary：agent-dialog fake provider 可运行

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 完成内容

- 新增 `apps/agent-dialog` TypeScript/Fastify 服务骨架。
- 实现 `GET /healthz`、`POST /v1/sessions`、`GET /v1/sessions/{sessionId}`、`POST /v1/sessions/{sessionId}/messages`、`GET /v1/sessions/{sessionId}/events/stream`。
- 实现 `MessageQueue`、`SessionSupervisor`、`DialogProcess`、`ReplayBuffer`、`EventBus`、`SessionSubscription`。
- 实现 `FakeProvider`，消息链路会输出 `run_started`、`user_message`、`assistant_delta`、`assistant_message`、`complete`。
- 实现浏览器接管规则：同一 session 只允许一个浏览器 SSE 订阅，新浏览器连接时旧浏览器收到 `browser_takeover` 并断开。
- 抽出 `src/events/sse-writer.ts`，统一 SSE header 和事件写入格式。
- 新增测试：
  - `tests/message-queue.test.ts`
  - `tests/session-routes.test.ts`
  - `tests/session-subscription.test.ts`

## 验证记录

已执行：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog build
```

结果：

```text
Test Files  3 passed (3)
Tests       5 passed (5)
typecheck   passed
build       passed
```

本地服务验证：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
curl -s http://127.0.0.1:8787/healthz
```

返回：

```json
{"status":"ok","service":"agent-dialog"}
```

SSE 验证已看到：

```text
event: connected
event: run_started
event: user_message
event: assistant_delta
event: assistant_message
event: complete
```

浏览器接管验证已看到旧连接收到：

```text
event: browser_takeover
```

## 修复过的问题

- `typecheck` 初始失败：`NodeNext` 要求相对导入显式 `.js` 扩展名。当前服务使用 `tsx` 和 Vitest，本阶段改为 `moduleResolution: Bundler`，避免为源码阶段引入大量 `.js` 后缀。
- `browser_takeover` 初始会被新浏览器收到。根因是接管事件通过 `appendEvent` 写入 replay 并广播到了当前 subscriber；现改为 transient envelope，只发送给旧 subscriber，不进入 replay。

## 当前限制

- 目前 provider 仍是 fake provider，真实 Codex/Claude provider 在后续阶段接入。
- 当前 session 只保存在进程内，服务重启后丢失；持久化由 control-plane 和后续 sandbox/session 恢复设计承接。
- 第一版没有启用强鉴权；`AGENT_DIALOG_TOKEN` 为空时允许本地直接调用。
