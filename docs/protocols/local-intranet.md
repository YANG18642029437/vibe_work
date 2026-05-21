# Local Intranet Protocol

本文记录 `vibe-work-local-intranet`、agent-dialog local-intranet API、状态文件和 vibe-work CLI relay 协议。当前事实以源码类型、路由和测试为准。

## Skill 依赖

新标签页只有在当前 session 已安装 `vibe-work-local-intranet` Skill 时展示“内网穿透”入口。未安装、Skill 列表加载中或 Skill Center 读取失败时，Web 不展示该入口。

## 状态文件

agent-dialog 将本机内网配置保存到：

```text
.agent-state/local-intranet/config.json
.agent-state/local-intranet/requests.jsonl
```

`config.json`:

```json
{
  "schemaVersion": 1,
  "enabled": true,
  "allowlist": [
    {
      "id": "api_dev_orders",
      "protocol": "https",
      "host": "dev-api.internal",
      "port": 443,
      "pathPrefix": "/api/orders",
      "methods": ["GET", "POST"],
      "description": "订单测试 API"
    }
  ]
}
```

## Web API

```text
GET    /v1/sessions/{sessionId}/local-intranet
POST   /v1/sessions/{sessionId}/local-intranet/leases
DELETE /v1/sessions/{sessionId}/local-intranet/leases/current
PUT    /v1/sessions/{sessionId}/local-intranet/allowlist
GET    /v1/sessions/{sessionId}/local-intranet/requests
POST   /v1/sessions/{sessionId}/local-intranet/test
POST   /v1/sessions/{sessionId}/local-intranet/requests
```

## AI 调用

AI 不直接访问用户电脑，也不要求 control-plane 代理。需要调用内网 API 时，AI 先读取 `vibe-work-local-intranet` Skill，再通过 agent-dialog 的受控请求入口发起调用：

```text
POST /v1/sessions/{sessionId}/local-intranet/requests
```

请求必须命中 allowlist，否则 agent-dialog 返回 403。

## Connector WebSocket

```text
WS /v1/sessions/{sessionId}/local-intranet/connect?leaseToken=...
```

agent-dialog sends:

```json
{
  "type": "http_request",
  "requestId": "req_123",
  "method": "GET",
  "url": "https://dev-api.internal/api/orders/123",
  "headers": { "accept": "application/json" },
  "timeoutMs": 10000
}
```

vibe-work CLI returns:

```json
{
  "type": "http_response",
  "requestId": "req_123",
  "status": 200,
  "headers": { "content-type": "application/json" },
  "bodyBase64": "eyJvcmRlcklkIjoiMTIzIn0=",
  "durationMs": 87
}
```

## 安全边界

1. control-plane 不管理 connector、lease、allowlist、relay 或请求日志。
2. agent-dialog relay 前必须校验 Skill 安装、lease、allowlist、method、body size 和敏感 header。
3. request log 只保存摘要，不保存完整请求体、响应体、cookie、token 或 API key。
4. vibe-work CLI 只主动出站连接 agent-dialog，不要求用户电脑开放入站端口。

## CLI 启动

当前本机侧入口是 `apps/vibe-work-cli` 编译出的 `vibe-work` 命令：

```bash
vibe-work local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```

本地开发时可直接运行：

```bash
cargo run --manifest-path apps/vibe-work-cli/Cargo.toml -- \
  local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```
