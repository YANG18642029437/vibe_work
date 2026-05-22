# Local Intranet Protocol

本文记录 `vibe-work-local-intranet`、agent-dialog local-intranet API、状态文件和 vibe-work CLI relay 协议。当前事实以代码类型、路由和测试为准。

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

`GET /local-intranet` 会返回由 Skill 初始化的页面指引：

```json
{
  "webSocketPath": "/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>",
  "guide": {
    "schemaVersion": 1,
    "source": "skill",
    "cliInstall": {
      "title": "CLI 安装指引",
      "description": "在当前电脑准备 vibe-work CLI。",
      "steps": ["下载当前系统对应的二进制文件"],
      "commands": ["vibe-work --help"]
    },
    "usage": {
      "title": "使用指引",
      "description": "启动 CLI 连接当前 agent-dialog。",
      "steps": ["生成 Lease", "启动 CLI"],
      "commands": ["vibe-work local-intranet connect --websocket-url \"<ws-url>\""]
    }
  }
}
```

读取优先级是 `<workspacePath>/.skills/vibe-work-local-intranet/references/cli-guide.json`，文件缺失或格式异常时返回 agent-dialog 内置 fallback。后续修改 CLI 安装指引或使用指引，应优先修改 Skill 的 `references/cli-guide.json` 并重新发布安装。

Web 在用户点击“生成连接命令”后展示 `webSocketPath` 拼出的启动命令：

```bash
vibe-work local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```

Web 的 Allowlist 区域支持直接新增、修改和删除授权目标。页面只要求用户填写域名或 IP，端口为可选项，例如 `dev-api.internal`、`dev-api.internal:8443` 或 `192.168.1.10:8080`；不要求用户配置路径、methods 或协议。保存时 Web 会自动生成底层 allowlist 规则：

1. 未填写端口：生成 `http:80` 和 `https:443`。
2. 已填写端口：生成该端口上的 `http` 和 `https` 两条规则。

底层规则固定：

```json
{
  "pathPrefix": "/",
  "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]
}
```

保存仍然整表提交到：

```text
PUT /v1/sessions/{sessionId}/local-intranet/allowlist
```

提交体与 `config.json` 中的 `allowlist` 字段一致，包含固定字段 `id`、`protocol`、`host`、`port`、`pathPrefix` 和 `methods`。agent-dialog 保存成功后会把当前 local-intranet 状态返回给 Web，Web 随后刷新页面状态。

`cliDownloads` 来自 control-plane 的 `vibe-work.cli.download-base-url` 配置。该 URL 已包含环境前缀和版本路径，Web 页面只展示两个安装入口：

```text
macOS / Linux: {downloadBaseUrl}/install.sh
Windows: {downloadBaseUrl}/install.ps1
```

control-plane 仍按固定文件名生成下载项，供安装脚本和后续兼容使用：

```text
vibe-work-darwin-arm64
vibe-work-darwin-amd64
vibe-work-linux-arm64
vibe-work-linux-amd64
vibe-work-windows-amd64.exe
vibe-work-windows-arm64.exe
```

对应环境变量：

```text
VIBE_WORK_CLI_DOWNLOAD_BASE_URL=https://vibe-work-dev.oss-cn-beijing.aliyuncs.com/dev/vibe-work-cli/0.1.0
```

CLI 发布到阿里云 OSS 时，对象路径固定为：

```text
{prefix}/vibe-work-cli/{version}/{filename}
{prefix}/vibe-work-cli/{version}/install.sh
{prefix}/vibe-work-cli/{version}/install.ps1
```

当前约定：

```text
local-fake: fake/vibe-work-cli/0.1.0/vibe-work-darwin-arm64
local-k8s/dev: dev/vibe-work-cli/0.1.0/vibe-work-darwin-arm64
local-fake installer: fake/vibe-work-cli/0.1.0/install.sh
local-k8s/dev installer: dev/vibe-work-cli/0.1.0/install.ps1
```

发布命令示例：

```bash
deploy/cli/upload-vibe-work-cli-oss.sh \
  --env-file deploy/local-k8s/.env.control-plane \
  --prefix dev
```

`install.sh` 会把默认安装目录 `~/.vibe-work/bin` 写入当前用户的 shell profile（优先 `~/.zshrc` / `~/.bashrc`，否则 `~/.profile`）。`install.ps1` 会把安装目录写入 Windows 用户级 PATH。安装脚本无法修改已经运行中的父级终端环境，用户需要新开终端，或按脚本提示在当前终端执行一次 `source <profile>`。

## AI 调用

AI 不直接访问用户电脑，也不要求 control-plane 代理。需要调用内网 API 时，AI 先读取 `vibe-work-local-intranet` Skill，再通过该 Skill 定义的可执行工具发起调用：

```text
POST /v1/sessions/{sessionId}/skills/vibe-work-local-intranet/tools/local_http_request/invoke
```

工具定义文件位于当前 workspace 已安装 Skill 目录：

```text
.skills/vibe-work-local-intranet/tools/local_http_request.json
```

agent-dialog 作为 Skill 工具宿主读取该 manifest，并映射到 local-intranet relay。请求必须命中 allowlist，否则 agent-dialog 返回 403。`POST /v1/sessions/{sessionId}/local-intranet/requests` 保留为底层受控请求通道和兼容入口。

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

当前本机侧入口是平台分发的 `vibe-work` 命令：

```bash
vibe-work local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```
