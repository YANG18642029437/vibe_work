# Agent Dialog 本机内网 Skill 与配置页设计

日期：2026-05-20  
状态：设计草案，待用户审阅  
关联模块：`skills/`、`apps/web`、`apps/agent-dialog`、`docs/protocols`

## 背景

`vibe_work` 部署在服务器上，但部分业务只存在于当前使用人电脑可访问的内网环境中，例如办公 VPN、公司测试网段、只绑定本机网络出口的开发 API。服务器上的 OpenSandbox sandbox 默认无法直接访问这些地址。

本能力需要让容器内 Codex / Claude 在用户授权后访问少量内网 HTTP API，但不能把 control-plane 变成本机内网代理，也不能给 sandbox 打开整段办公网。现有项目边界已经明确：Web 进入工作台后直连 sandbox 内 `agent-dialog`，control-plane 只负责创建和恢复 sandbox runtime。因此本设计将本机内网能力收敛为 `agent-dialog` runtime capability，并用官方 Skill 引导 AI 和用户正确使用。

## 目标

1. 新增官方 Skill：`vibe-work-local-intranet`，名称必须以 `vibe-work` 开头。
2. Skill 用于引导 AI 和用户启用、配置、诊断本机内网访问能力。
3. Web 新建标签页工具中心在当前 session 已安装该 Skill 时展示“内网穿透”入口。
4. “内网穿透”配置页只调用 `agent-dialog`，不新增 control-plane 管理 API。
5. 第一阶段只支持 HTTP/HTTPS allowlist，不支持通用 TCP、任意代理或内网扫描。
6. 为后续 `local-connector` 与 agent-dialog relay API 预留清晰协议边界。

## 非目标

1. 不让 control-plane 管理 connector、lease、allowlist、请求转发或审计。
2. 不让服务器、OpenSandbox 或 sandbox 直接接入用户公司 VPN。
3. 不实现通用 TCP 隧道、SOCKS 代理、透明代理或整网段转发。
4. 不从用户电脑读取本地文件、环境变量、浏览器 cookie 或系统凭证。
5. 不在本设计阶段实现完整 `local-connector` 二进制、安装器或后台自启动。
6. 不把真实 token、API key、cookie、Authorization header 写入仓库或 Skill 文档。

## 架构边界

运行期链路：

```text
Web 工作台
  -> agent-dialog browser API
    -> local-intranet lease / allowlist / status / request log
    -> connector WebSocket relay
      -> 用户电脑 local-connector
        -> 用户电脑可访问的内网 HTTP/HTTPS API
```

control-plane 仍只负责：

1. 项目基础信息。
2. OpenSandbox sandbox 创建、查询、续期、删除。
3. 返回 `agentDialogPublicBaseUrl` 和 `runtimeAccess`。
4. preview descriptor 查询。

agent-dialog 负责：

1. 当前 session 的本机内网能力开关。
2. connector lease、pairing code 和连接状态。
3. allowlist 保存、校验和展示。
4. AI tool / provider 能力到 connector 请求的 relay。
5. 请求日志、错误摘要和最小审计。
6. 注入给 AI 的 workspace instructions，让 AI 知道必须按 Skill 和 allowlist 使用。

Web 负责：

1. 按 Skill 安装状态展示“内网穿透”工具入口。
2. 调用 agent-dialog 读取状态、创建 lease、编辑 allowlist 和查看请求日志。
3. 向用户展示 local-connector 启动命令或 pairing code。
4. 在配置页提供“让 AI 帮我配置 / 诊断”的入口，发送标准提示词到当前对话 session。

## Skill 设计

目录：

```text
skills/vibe-work-local-intranet/
  SKILL.md
  agents/openai.yaml
```

`SKILL.md` frontmatter：

```yaml
---
name: vibe-work-local-intranet
description: Use when a workspace needs to access HTTP or HTTPS APIs that are only reachable from the current user's computer or intranet, including configuring local connector allowlists, testing intranet API connectivity, diagnosing connector status, or guiding safe AI use of local intranet access.
---
```

Skill 正文使用中文，核心内容包括：

1. 使用场景：当前 workspace 需要访问用户电脑内网 HTTP/HTTPS API。
2. 硬性规则：先确认 Skill 已安装；只使用 agent-dialog 暴露的本机内网能力；不得要求 control-plane 代理；不得扫描网段；不得读取本机文件或凭证。
3. 配置流程：确认目标 API、生成 allowlist、提示用户启动 local-connector、执行最小连通性测试。
4. AI 使用流程：调用 `local_http_request` 前检查 method、host、port、path 是否命中 allowlist；失败时报告状态码、错误类型和下一步。
5. 用户提示：如果需要 Authorization、Cookie 或业务 token，让用户通过后续安全输入机制配置，不在聊天或仓库中明文保存。
6. 诊断流程：检查 connector lease、连接状态、allowlist、最近请求日志和目标 API 健康检查。

`agents/openai.yaml` 建议：

```yaml
display_name: 本机内网访问
short_description: 配置和使用用户电脑可访问的内网 HTTP API
default_prompt: 使用 vibe-work-local-intranet 检查当前项目需要访问的内网 API，生成 allowlist 建议，并引导我启动 local-connector 完成连通性验证。
```

## Web 新标签页设计

新增 Workspace tool id：

```ts
type WorkspaceToolId =
  | "preview"
  | "editor"
  | "terminal"
  | "version-control"
  | "local-intranet"
  | "integration-management"
  | "agent-dialog-settings"
```

Skill gating：

```ts
WORKSPACE_TOOL_SKILL_REQUIREMENTS = {
  preview: "vibe-work-workspace-preview",
  "version-control": "vibe-work-git-governance",
  "local-intranet": "vibe-work-local-intranet",
}
```

工具中心展示位置：

```text
集成服务
  内网穿透
```

展示规则：

1. 未安装 `vibe-work-local-intranet` 时不展示“内网穿透”入口。
2. Skill 列表加载中或读取失败时按未安装处理，保持入口隐藏。
3. 已安装后点击“内网穿透”打开独立工具 tab。
4. 工具 tab 标题为“内网穿透”，内容为当前 session 的本机内网配置面板。

## 配置页 MVP

页面标题：

```text
内网穿透配置
```

第一阶段展示四块信息。

连接状态：

```text
状态：未启用 / 等待连接 / 已连接 / 已过期 / 错误
Connector：local-connector 名称或 client id
Lease：过期时间
```

Pairing：

```text
Pairing code
local-connector 启动命令
刷新 lease
撤销 lease
```

Allowlist：

```text
protocol: http | https
host: dev-api.internal
port: 8080
pathPrefix: /api/
methods: GET, POST
description: 用途说明
```

最近请求：

```text
time
method
url
status
durationMs
source: ai | web-test
errorType
```

页面只做配置和诊断，不在浏览器里直接访问用户内网 API。浏览器不能作为代理，因为 CORS、Private Network Access、证书和混合内容限制会让行为不稳定。

## agent-dialog API 草案

第一阶段 Web 调用：

```text
GET  /v1/sessions/{sessionId}/local-intranet
POST /v1/sessions/{sessionId}/local-intranet/leases
DELETE /v1/sessions/{sessionId}/local-intranet/leases/current
PUT  /v1/sessions/{sessionId}/local-intranet/allowlist
GET  /v1/sessions/{sessionId}/local-intranet/requests
POST /v1/sessions/{sessionId}/local-intranet/test
```

后续 connector relay：

```text
WS /v1/sessions/{sessionId}/local-intranet/connect?leaseToken=...
```

后续 AI tool capability：

```text
local_http_request({
  method,
  url,
  headers,
  body,
  timeoutMs
})
```

agent-dialog 必须在 relay 前校验：

1. session 是否安装 `vibe-work-local-intranet`。
2. connector lease 是否有效。
3. URL 是否命中 allowlist。
4. method 是否被允许。
5. request / response body 是否超过大小限制。
6. headers 是否包含禁止转发或需要脱敏的字段。

## 本地状态文件

agent-dialog 将配置保存到 `.agent-state/local-intranet/`：

```text
.agent-state/local-intranet/
  config.json
  requests.jsonl
```

`config.json` 示例：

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

`requests.jsonl` 只保存摘要，不保存完整敏感请求体和响应体：

```json
{"time":"2026-05-20T10:00:00.000Z","method":"GET","url":"https://dev-api.internal/api/orders/1","status":200,"durationMs":84,"source":"ai"}
```

## 安全规则

1. 默认关闭，必须安装 Skill 并由用户在配置页启用。
2. 只允许 HTTP/HTTPS allowlist，禁止 CIDR、通配整域和任意网段扫描。
3. 禁止访问 loopback、本机 metadata 地址或敏感系统地址，除非用户显式配置且后续实现有专门风险提示。
4. 默认不转发 `Cookie`、`Authorization`、`Proxy-Authorization` 等敏感 header。
5. 响应体默认限制大小，超限时截断并提示。
6. 错误信息不得回显 token、cookie、证书、私钥或完整敏感响应。
7. connector 只主动出站连接 agent-dialog，不要求用户电脑开放入站端口。
8. Web 和 AI 都不能绕过 agent-dialog 的 allowlist 校验直接访问 connector。

## 测试与验收

Skill：

1. `skills/vibe-work-local-intranet/SKILL.md` frontmatter 通过 Skill 校验。
2. `agents/openai.yaml` 与 Skill 内容一致，默认提示词能引导 AI 配置 allowlist。

Web：

1. 未安装 `vibe-work-local-intranet` 时，新标签页不展示“内网穿透”。
2. 已安装 `vibe-work-local-intranet` 时，新标签页展示“内网穿透”。
3. 点击“内网穿透”会打开配置 tab。
4. 配置 tab 能展示未连接空态、allowlist 空态和最近请求空态。
5. Web typecheck 和相关组件测试通过。

agent-dialog 后续实现：

1. 未安装 Skill 时 API 返回禁用状态或拒绝执行 relay。
2. allowlist 校验覆盖 protocol、host、port、pathPrefix 和 method。
3. connector 未连接时 AI tool 返回可诊断错误。
4. relay 请求日志只保存摘要。

## 实施顺序建议

1. 新增 `vibe-work-local-intranet` Skill 和 `agents/openai.yaml`。
2. 新增 Web tool gating、工具卡片和配置 tab 空态。
3. 新增 `docs/protocols/local-intranet.md`，记录 agent-dialog API 和状态文件格式。
4. 实现 agent-dialog local-intranet 配置读写 API。
5. 实现 connector lease 和 WebSocket relay。
6. 实现 `local-connector` MVP。
7. 给 Codex / Claude provider 注入 `local_http_request` capability。

本次设计确认后，先进入 1-3 步，保持 MVP 小而闭环。
