# local_http_request 工具契约

`local_http_request` 是 `vibe-work-local-intranet` Skill 提供给 AI 的请求工具契约。它用于让 AI 通过 agent-dialog 的本机内网能力访问用户电脑可达的 HTTP/HTTPS 目标。

## 边界

- 工具定义归属：`skills/vibe-work-local-intranet`
- 执行入口：agent-dialog local-intranet 请求通道
- 用户端执行器：`vibe-work local-intranet connect`
- 访问范围：只允许命中配置页 Allowlist 的 host/IP 与端口

不要把该工具实现到用户端 `vibe-work` CLI；CLI 只负责连接和代发请求。

## 前置条件

1. 当前 session 已安装 `vibe-work-local-intranet`。
2. 配置页 Allowlist 已保存目标域名或 IP；端口为空时按 HTTP 80 / HTTPS 443 处理。
3. 用户端 CLI 连接状态为已连接。

## 输入

```json
{
  "method": "GET",
  "url": "https://dev-api.internal/api/health",
  "headers": {},
  "bodyBase64": "",
  "timeoutMs": 10000
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `method` | 是 | HTTP 方法，优先使用 `GET`。 |
| `url` | 是 | 完整 HTTP/HTTPS URL，必须命中 allowlist。 |
| `headers` | 否 | 默认 `{}`，不得包含敏感认证 header。 |
| `bodyBase64` | 否 | 请求体的 base64，仅在业务确实需要时使用。 |
| `timeoutMs` | 否 | 100-30000，建议 10000。 |

## 输出处理

1. 优先报告状态码、content-type、耗时和关键响应字段。
2. 响应体较大时只摘要，不输出完整大文本。
3. 响应包含 token、cookie、密钥、个人敏感信息时必须脱敏。
4. 失败时区分 allowlist 未命中、connector 未连接、DNS、连接超时、TLS/证书、HTTP 状态码等原因。

## 禁止事项

1. 禁止扫描网段、枚举端口、扩大 allowlist。
2. 禁止访问未授权 host/IP 或绕过 allowlist。
3. 禁止转发 `Cookie`、`Authorization`、`Proxy-Authorization`。
4. 禁止读取用户本机文件、环境变量、浏览器 cookie、系统凭证或证书。
