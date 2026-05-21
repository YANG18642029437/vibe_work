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
5. 使用配置页或 `local_http_request` 做最小连通性测试。
6. 测试失败时报告 DNS、连接、证书、超时、状态码或 allowlist 命中失败的具体原因。

## AI 使用流程

1. 调用内网 API 前先确认目标 URL 的 host/IP 和端口命中 allowlist。
2. 请求体只包含完成任务必要的字段。
3. 默认不转发 `Cookie`、`Authorization`、`Proxy-Authorization` 等敏感 header。
4. 响应过大或包含敏感信息时只摘要关键字段。
5. 完成后说明访问了哪个 host、path、method、状态码和用途，不输出敏感 header 或完整 token。

## 常用提示

请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 vibe-work CLI 验证连通性。

## 页面指引维护

“内网穿透配置”页展示的 CLI 安装指引和使用指引来自本 Skill 的 `references/cli-guide.json`。需要调整页面文案、命令或步骤时，优先修改该 JSON 后重新发布并安装 Skill。
