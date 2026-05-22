# curl relay 指引

AI 需要访问用户电脑可达的 HTTP/HTTPS 目标时，应在终端里用 `curl` 调用 agent-dialog 的 local-intranet relay API。

## 前置条件

1. 当前 session 已安装 `vibe-work-local-intranet`。
2. 配置页 Allowlist 已保存目标域名或 IP；端口为空时按 HTTP 80 / HTTPS 443 处理。
3. 用户端 CLI 已启动并显示连接成功：

```bash
vibe-work local-intranet connect --websocket-url "<ws-url>"
```

## 正确请求

```bash
curl -sS -X POST "http://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/requests" \
  -H "Content-Type: application/json" \
  -d '{
    "method": "GET",
    "url": "https://dev-api.internal/api/health",
    "headers": {},
    "timeoutMs": 10000
  }'
```

## 禁止请求

不要直接请求业务目标：

```bash
curl "https://dev-api.internal/api/health"
```

直接请求会从 sandbox 或 agent-dialog 所在环境出网，不代表用户电脑或办公内网，也绕过了 allowlist 审计。

## 输出处理

1. 优先报告状态码、content-type、耗时和关键响应字段。
2. 响应体较大时只摘要，不输出完整大文本。
3. 响应包含 token、cookie、密钥、个人敏感信息时必须脱敏。
4. 失败时区分 allowlist 未命中、connector 未连接、DNS、连接超时、TLS/证书、HTTP 状态码等原因。
