# Agent Event Stream

Web 进入会话后先加载 transcript 最新页，再连接 SSE。

```text
GET /v1/sessions/:sessionId/transcript?direction=backward&limit=80
GET /v1/sessions/:sessionId/events/stream?browserClientId=...
```

- 事件必须按 `seq` 合并去重，忽略不属于当前 `sessionId` 的事件。
- 初始 transcript 加载失败不能阻塞 SSE 实时连接。
- 收到 `replay_gap` 后，用 `direction=forward&afterSeq=<latestSeq>` 补洞。
- 收到 `browser.takeover` 后关闭当前 SSE，避免多个浏览器同时消费同一会话。
- EventSource `error` payload 事件不能误判为 transport 断线；只有真实连接重连才把状态标为 reconnecting。
- 向上加载历史使用 `beforeSeq`，不要一次性加载完整 transcript。
