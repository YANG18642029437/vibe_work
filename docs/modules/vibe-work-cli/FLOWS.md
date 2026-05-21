# vibe-work-cli Flows

## Local Intranet Connect

```text
用户启动 vibe-work local-intranet connect --websocket-url ...
  -> CLI 连接 agent-dialog WebSocket
  -> agent-dialog 发送 http_request frame
  -> CLI 调用 http_runner 执行 HTTP/HTTPS 请求
  -> CLI 发送 http_response frame
  -> agent-dialog 记录请求日志并返回给 Web/AI
```

## Failure Handling

- WebSocket 连接失败：CLI 退出并输出错误。
- 请求失败：CLI 返回 `status=0` 和 `errorType`，不 panic。
- 非 `http_request` frame：CLI 忽略，保持连接。
