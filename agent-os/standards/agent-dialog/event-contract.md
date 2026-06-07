# Agent-dialog Event Contract

`AgentEventEnvelope` 是 Web 运行态唯一事件协议。

```ts
{ seq, sessionId, runId, type, timestamp, payload }
```

- `seq` 由 `ReplayBuffer`/`DialogProcess` 分配，必须单调递增。
- `heartbeat` 不写入 transcript。
- 新事件类型必须同步更新：
  - `apps/agent-dialog/src/events/agent-event.ts`
  - `apps/web/src/lib/agent-events/event-types.ts`
  - `apps/web/src/lib/agent-events/event-reducer.ts`
  - `docs/protocols/agent-event.md`
- `file_changed` 至少包含 `path`，可选 `changeType/source/gitStatus`。
- `approval.requested/resolved` 必须包含稳定 `approvalId`。
- `queue_changed` 必须包含 `processState`、`activeRunId`、`queuedCount`、`queuedRunIds`、`updatedAt`。
- `browser.takeover` 表示新浏览器接管，旧浏览器必须断开 SSE。
