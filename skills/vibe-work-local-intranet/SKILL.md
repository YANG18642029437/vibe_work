---
name: vibe-work-local-intranet
description: Use when a workspace needs to access HTTP or HTTPS APIs that are only reachable from the current user's computer or intranet, including configuring local connector allowlists, testing intranet API connectivity, diagnosing connector status, or guiding safe AI use of local intranet access.
---

# 本机内网访问

当当前 workspace 需要访问“当前使用人电脑或办公内网才能访问”的 HTTP/HTTPS API 时使用本 Skill。

## 硬性规则

1. 只使用 agent-dialog 暴露的本机内网能力，不要求 control-plane 代理内网访问。
2. 只访问用户明确配置在 allowlist 中的 HTTP/HTTPS 目标。
3. 禁止扫描网段、枚举端口、访问未授权 host 或绕过 allowlist。
4. 禁止读取用户电脑文件、环境变量、浏览器 cookie、系统凭证或本机证书。
5. 不在聊天、仓库、Run Profile 或 Skill 文档中保存真实 token、cookie、API key。
6. 需要业务鉴权时，引导用户使用平台后续提供的安全输入机制；没有安全输入机制时只说明缺失项。

## 配置流程

1. 询问或识别目标 API 的域名或 IP；端口可选，例如 `dev-api.internal`、`dev-api.internal:8443` 或 `192.168.1.10:8080`。
2. 生成最小 allowlist 目标建议，不要求用户配置协议、路径或 methods；端口缺省时按 HTTP 80 / HTTPS 443 处理，不使用 `*`、CIDR 或整域通配。
3. 引导用户打开“内网穿透”配置页，保存 allowlist。
4. 引导用户在当前电脑启动 `vibe-work local-intranet connect` 并完成连接。
5. 使用 `curl` 调用 agent-dialog 的 local-intranet relay API 做最小连通性测试。
6. 测试失败时报告 DNS、连接、证书、超时、状态码或 allowlist 命中失败的具体原因。

## 请求方式

需要访问内网 URL 时，AI 应使用终端里的 `curl` 调用 agent-dialog 的 local-intranet relay API，由 agent-dialog 校验 allowlist 后转发给用户端 `vibe-work` CLI。

禁止直接 `curl` 业务目标 URL，例如不要执行：

```bash
curl "https://dev-api.internal/api/health"
```

正确做法是 `curl` agent-dialog relay API：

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

执行入口：

```text
POST /v1/sessions/{sessionId}/local-intranet/requests
```

调用前必须确认：

1. 当前 session 已安装 `vibe-work-local-intranet`。
2. 配置页 Allowlist 已保存目标域名或 IP；端口可选。
3. 用户已启动 `vibe-work local-intranet connect --websocket-url "<ws-url>"`，连接状态为已连接。

请求 JSON：

```json
{
  "method": "GET",
  "url": "https://dev-api.internal/api/health",
  "headers": {},
  "bodyBase64": "",
  "timeoutMs": 10000
}
```

字段规则：

1. `method` 必填，默认优先使用 `GET`。
2. `url` 必填，必须是 `http://` 或 `https://`，且 host/IP 与端口命中 allowlist。
3. `headers` 可选，默认 `{}`；不得发送 `Cookie`、`Authorization`、`Proxy-Authorization`。
4. `bodyBase64` 仅在确实需要请求体时使用。
5. `timeoutMs` 可选，范围 100-30000，建议 10000。

详细说明见 `references/curl-relay-guide.md`。

## AI 使用流程

1. 调用内网 API 前先确认目标 URL 的 host/IP 和端口命中 allowlist。
2. 通过 `curl` 调用 agent-dialog relay API 发起请求，不让用户在终端手写复杂请求。
3. 请求体只包含完成任务必要的字段。
4. 默认不转发 `Cookie`、`Authorization`、`Proxy-Authorization` 等敏感 header。
5. 响应过大或包含敏感信息时只摘要关键字段。
6. 完成后说明访问了哪个 host、path、method、状态码和用途，不输出敏感 header 或完整 token。

## 常用提示

请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 vibe-work CLI 验证连通性。

## 页面指引维护

“内网穿透配置”页展示的 CLI 安装指引和使用指引来自本 Skill 的 `references/cli-guide.json`。需要调整页面文案、命令或步骤时，优先修改该 JSON 后重新发布并安装 Skill。
