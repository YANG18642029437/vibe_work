# Agent Dialog Local Intranet Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付 `vibe-work-local-intranet` Skill、工作台“内网穿透”配置入口、agent-dialog 本机内网 API、WebSocket relay 和 `local-connector` MVP，让 AI 能在用户授权后访问用户电脑可达的内网 HTTP/HTTPS API。

**Architecture:** 本能力完全走 Web -> agent-dialog -> local-connector，不新增 control-plane 管理链路。第一阶段先让 Skill 和 Web 配置页闭环，再实现 agent-dialog 本地状态、allowlist 校验、connector lease、WebSocket relay，最后用 Node.js CLI 做本机 connector MVP。

**Tech Stack:** Markdown Skill、React、TypeScript、Vitest、Testing Library、Fastify、@fastify/websocket、Node.js CLI、zod。

---

## File Structure

- Create: `skills/vibe-work-local-intranet/SKILL.md`  
  官方 Skill 入口，指导 AI 和用户如何安全配置本机内网访问。
- Create: `skills/vibe-work-local-intranet/agents/openai.yaml`  
  Skill Center 展示元数据和默认提示词。
- Create: `docs/protocols/local-intranet.md`  
  记录 agent-dialog API、状态文件、connector frame 和安全边界。
- Modify: `README.md`  
  登记计划、协议和新增 Skill。
- Modify: `apps/web/src/lib/workspace-tool-availability.ts`  
  增加 `local-intranet` 工具 id 和 `vibe-work-local-intranet` gating。
- Modify: `apps/web/src/components/tools/workspace-tool-hub.tsx`  
  在“集成服务”中按 Skill 状态展示“内网穿透”。
- Create: `apps/web/src/components/local-intranet/local-intranet-panel.tsx`  
  配置页 UI，展示状态、pairing、allowlist、请求日志和 AI 引导按钮。
- Create: `apps/web/src/hooks/use-local-intranet.ts`  
  封装 agent-dialog local-intranet API 查询和 mutation。
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`  
  增加 local-intranet 类型和 API client。
- Modify: `apps/web/src/components/preview/runtime-preview-tabs.ts`  
  增加 `LOCAL_INTRANET_TAB`。
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`  
  接入 local-intranet tab slot。
- Modify: `apps/web/src/pages/project-workspace-page.tsx`  
  打开、关闭和渲染“内网穿透”工具 tab。
- Modify: `apps/web/tests/components/tools/workspace-tool-hub.test.tsx`  
  覆盖 Skill gating。
- Create: `apps/web/src/components/local-intranet/local-intranet-panel.test.tsx`  
  覆盖配置页空态和按钮行为。
- Create: `apps/web/src/hooks/use-local-intranet.test.tsx`  
  覆盖 hook 调用 API 和刷新。
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-types.ts`  
  状态、allowlist、lease、request log 和 relay frame 类型。
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-policy.ts`  
  URL/method/body/header 安全校验。
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-store.ts`  
  读写 `.agent-state/local-intranet/config.json` 和 `requests.jsonl`。
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-connector-manager.ts`  
  管理 pairing code、lease token、WebSocket 连接、pending request。
- Create: `apps/agent-dialog/src/routes/local-intranet-routes.ts`  
  agent-dialog browser API 和 connector WebSocket 路由。
- Modify: `apps/agent-dialog/src/server.ts`  
  注册 local-intranet routes。
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-policy.test.ts`  
  覆盖 allowlist 和安全拦截。
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-store.test.ts`  
  覆盖状态文件读写和日志摘要。
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts`  
  覆盖 API 状态、allowlist 保存、lease 和 request error。
- Create: `apps/local-connector/package.json`  
  Node.js connector 独立 app。
- Create: `apps/local-connector/tsconfig.json`  
  connector TypeScript 配置。
- Create: `apps/local-connector/src/index.ts`  
  CLI 入口。
- Create: `apps/local-connector/src/connector-client.ts`  
  pairing、WebSocket 连接、心跳、重连。
- Create: `apps/local-connector/src/http-runner.ts`  
  执行本机 HTTP/HTTPS 请求并回传响应摘要。
- Create: `apps/local-connector/src/redaction.ts`  
  日志脱敏。
- Create: `apps/local-connector/tests/http-runner.test.ts`  
  覆盖请求执行、body 限制和错误转换。

---

### Task 1: 官方 Skill

**Files:**
- Create: `skills/vibe-work-local-intranet/SKILL.md`
- Create: `skills/vibe-work-local-intranet/agents/openai.yaml`

- [ ] **Step 1: 创建 Skill 目录**

Run:

```bash
mkdir -p skills/vibe-work-local-intranet/agents
```

Expected: `skills/vibe-work-local-intranet/` 存在。

- [ ] **Step 2: 写入 `SKILL.md`**

Create `skills/vibe-work-local-intranet/SKILL.md` with this content:

```markdown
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

1. 询问或识别目标 API 的 `protocol`、`host`、`port`、`pathPrefix`、允许的 `methods` 和用途说明。
2. 生成最小 allowlist 建议，不使用 `*`、CIDR 或整域通配。
3. 引导用户打开“内网穿透”配置页，保存 allowlist。
4. 引导用户在当前电脑启动 `local-connector` 并完成 pairing。
5. 使用配置页或 `local_http_request` 做最小连通性测试。
6. 测试失败时报告 DNS、连接、证书、超时、状态码或 allowlist 命中失败的具体原因。

## AI 使用流程

1. 调用内网 API 前先确认目标 URL 命中 allowlist。
2. 请求体只包含完成任务必要的字段。
3. 默认不转发 `Cookie`、`Authorization`、`Proxy-Authorization` 等敏感 header。
4. 响应过大或包含敏感信息时只摘要关键字段。
5. 完成后说明访问了哪个 host、path、method、状态码和用途，不输出敏感 header 或完整 token。

## 常用提示

请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 local-connector 验证连通性。
```

- [ ] **Step 3: 写入 `agents/openai.yaml`**

Create `skills/vibe-work-local-intranet/agents/openai.yaml`:

```yaml
display_name: 本机内网访问
short_description: 配置和使用用户电脑可访问的内网 HTTP API
default_prompt: 使用 vibe-work-local-intranet 检查当前项目需要访问的内网 API，生成 allowlist 建议，并引导我启动 local-connector 完成连通性验证。
```

- [ ] **Step 4: 验证 Skill frontmatter**

Run:

```bash
/Users/yangyongxiang/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/vibe-work-local-intranet
```

Expected: validation passes with no errors.

- [ ] **Step 5: Commit**

Run:

```bash
git add skills/vibe-work-local-intranet
git commit -m "Add local intranet skill"
```

Expected: commit succeeds.

---

### Task 2: 协议文档

**Files:**
- Create: `docs/protocols/local-intranet.md`
- Modify: `README.md`

- [ ] **Step 1: 创建协议文档**

Create `docs/protocols/local-intranet.md`:

```markdown
# Local Intranet Protocol

本文记录 `vibe-work-local-intranet`、agent-dialog local-intranet API、状态文件和 local-connector relay 协议。当前事实以源码类型、路由和测试为准。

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

local-connector returns:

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
4. local-connector 只主动出站连接 agent-dialog，不要求用户电脑开放入站端口。
```

- [ ] **Step 2: 更新 README 文档索引**

Modify `README.md` in the protocol section by adding:

```markdown
- `docs/protocols/local-intranet.md`：Local Intranet 当前协议，记录 `vibe-work-local-intranet` Skill gating、agent-dialog API、状态文件和 local-connector relay frame。
```

Modify `README.md` in the plan section by adding:

```markdown
- `docs/superpowers/plans/2026-05-21-agent-dialog-local-intranet-skill-plan.md`：Agent Dialog 本机内网 Skill 实施计划，覆盖 Skill、Web 配置页、agent-dialog API、WebSocket relay 和 local-connector MVP。
```

- [ ] **Step 3: 文档检查**

Run:

```bash
rg -n "T[B]D|T[O]DO|待[定]|占[位]" docs/protocols/local-intranet.md README.md
git diff --check -- docs/protocols/local-intranet.md README.md
```

Expected: `rg` finds no placeholder text; `git diff --check` exits 0.

- [ ] **Step 4: Commit**

Run:

```bash
git add docs/protocols/local-intranet.md README.md
git commit -m "Document local intranet protocol"
```

Expected: commit succeeds.

---

### Task 3: Web Tool Gating 与配置页空态

**Files:**
- Modify: `apps/web/src/lib/workspace-tool-availability.ts`
- Modify: `apps/web/src/components/tools/workspace-tool-hub.tsx`
- Modify: `apps/web/tests/components/tools/workspace-tool-hub.test.tsx`
- Create: `apps/web/src/components/local-intranet/local-intranet-panel.tsx`
- Create: `apps/web/src/components/local-intranet/local-intranet-panel.test.tsx`
- Modify: `apps/web/src/components/preview/runtime-preview-tabs.ts`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

- [ ] **Step 1: 写失败测试，未安装 Skill 隐藏入口**

Add to `apps/web/tests/components/tools/workspace-tool-hub.test.tsx`:

```tsx
it("hides local intranet until vibe-work-local-intranet skill is installed", () => {
  render(<WorkspaceToolHub onOpenTool={() => {}} toolAvailability={buildWorkspaceToolAvailability([])} />)

  expect(screen.queryByRole("button", { name: "内网穿透" })).not.toBeInTheDocument()
})
```

Run:

```bash
pnpm --dir apps/web test src/components/tools/workspace-tool-hub.test.tsx
```

Expected: FAIL because the new test references behavior that is not implemented yet.

- [ ] **Step 2: 写失败测试，已安装 Skill 显示并打开入口**

Add to the same test file:

```tsx
it("shows local intranet when vibe-work-local-intranet skill is installed", () => {
  const onOpenTool = vi.fn()

  render(
    <WorkspaceToolHub
      onOpenTool={onOpenTool}
      toolAvailability={buildWorkspaceToolAvailability([
        { skillCode: "vibe-work-local-intranet", installed: true },
      ])}
    />,
  )

  fireEvent.click(screen.getByRole("button", { name: "内网穿透" }))
  expect(onOpenTool).toHaveBeenCalledWith("local-intranet")
})
```

Run:

```bash
pnpm --dir apps/web test src/components/tools/workspace-tool-hub.test.tsx
```

Expected: FAIL because `local-intranet` is not in `WorkspaceToolId`.

- [ ] **Step 3: 实现 WorkspaceToolId 和 Skill requirement**

Modify `apps/web/src/lib/workspace-tool-availability.ts`:

```ts
export type WorkspaceToolId =
  | "preview"
  | "editor"
  | "terminal"
  | "version-control"
  | "local-intranet"
  | "integration-management"
  | "agent-dialog-settings"

export const WORKSPACE_TOOL_SKILL_REQUIREMENTS: Partial<Record<WorkspaceToolId, string>> = {
  preview: "vibe-work-workspace-preview",
  "version-control": "vibe-work-git-governance",
  "local-intranet": "vibe-work-local-intranet",
}

export const DEFAULT_WORKSPACE_TOOL_AVAILABILITY: WorkspaceToolAvailability = {
  preview: false,
  editor: true,
  terminal: true,
  "version-control": false,
  "local-intranet": false,
  "integration-management": true,
  "agent-dialog-settings": true,
}
```

- [ ] **Step 4: 在工具中心增加入口**

Modify `apps/web/src/components/tools/workspace-tool-hub.tsx`:

```tsx
import { Code2, Eye, GitBranch, Network, Plug, Settings2, SquareTerminal } from "lucide-react"

const integrationTools = [
  { id: "local-intranet", title: "内网穿透", description: "配置当前电脑可访问的内网 HTTP API", icon: Network, status: "available" },
  { id: "integration-management", title: "集成管理", description: "管理环境变量、API key 和外部服务", icon: Plug, status: "coming_soon" },
] as const
```

Update visible tools:

```tsx
const visibleIntegrationTools = integrationTools.filter((tool) =>
  isWorkspaceToolAvailable(resolvedAvailability, tool.id),
)
```

Render `visibleIntegrationTools` instead of `integrationTools`.

- [ ] **Step 5: 创建配置页空态组件**

Create `apps/web/src/components/local-intranet/local-intranet-panel.tsx`:

```tsx
import { Button } from "@/components/ui/button"

export interface LocalIntranetAllowlistEntry {
  id: string
  protocol: "http" | "https"
  host: string
  port: number
  pathPrefix: string
  methods: string[]
  description?: string
}

export interface LocalIntranetRequestLogItem {
  requestId: string
  time: string
  method: string
  url: string
  status?: number
  durationMs?: number
  source: "ai" | "web-test"
  errorType?: string
}

export interface LocalIntranetPanelProps {
  status?: "disabled" | "waiting" | "connected" | "expired" | "error"
  pairingCode?: string | null
  connectorName?: string | null
  leaseExpiresAt?: string | null
  allowlist?: LocalIntranetAllowlistEntry[]
  requests?: LocalIntranetRequestLogItem[]
  loading?: boolean
  error?: string | null
  onCreateLease?: () => void
  onRevokeLease?: () => void
  onAskAiConfigure?: () => void
}

export function LocalIntranetPanel({
  status = "disabled",
  pairingCode,
  connectorName,
  leaseExpiresAt,
  allowlist = [],
  requests = [],
  loading = false,
  error,
  onCreateLease,
  onRevokeLease,
  onAskAiConfigure,
}: LocalIntranetPanelProps) {
  return (
    <div className="h-full overflow-auto bg-muted/20 p-6">
      <section className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">内网穿透配置</h2>
            <p className="mt-1 text-sm text-muted-foreground">通过 local-connector 访问当前电脑可达的内网 HTTP API。</p>
          </div>
          <Button type="button" variant="outline" onClick={onAskAiConfigure}>让 AI 帮我配置</Button>
        </div>

        {error ? <div className="rounded-md border border-destructive/40 bg-card px-3 py-2 text-xs text-destructive">{error}</div> : null}

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">连接状态</div>
          <div className="mt-3 grid gap-2 text-sm text-muted-foreground md:grid-cols-3">
            <span>状态：{loading ? "加载中" : statusLabel(status)}</span>
            <span>Connector：{connectorName || "未连接"}</span>
            <span>Lease：{leaseExpiresAt || "未创建"}</span>
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="button" onClick={onCreateLease}>生成 Pairing Code</Button>
            <Button type="button" variant="outline" onClick={onRevokeLease}>撤销 Lease</Button>
          </div>
          {pairingCode ? <pre className="mt-4 rounded-lg border bg-background p-3 text-xs">pairing code: {pairingCode}</pre> : null}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">Allowlist</div>
          {allowlist.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">尚未配置允许访问的内网 API。</p>
          ) : (
            <div className="mt-3 space-y-2">
              {allowlist.map((entry) => (
                <div key={entry.id} className="rounded-lg border bg-background p-3 text-sm">
                  {entry.methods.join(",")} {entry.protocol}://{entry.host}:{entry.port}{entry.pathPrefix}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">最近请求</div>
          {requests.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">还没有通过本机内网能力发起请求。</p>
          ) : (
            <div className="mt-3 space-y-2">
              {requests.map((item) => (
                <div key={item.requestId} className="rounded-lg border bg-background p-3 text-xs text-muted-foreground">
                  {item.time} {item.method} {item.url} {item.status ?? item.errorType ?? "pending"}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function statusLabel(status: NonNullable<LocalIntranetPanelProps["status"]>) {
  return {
    disabled: "未启用",
    waiting: "等待连接",
    connected: "已连接",
    expired: "已过期",
    error: "错误",
  }[status]
}
```

- [ ] **Step 6: 测试配置页空态**

Create `apps/web/src/components/local-intranet/local-intranet-panel.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { LocalIntranetPanel } from "./local-intranet-panel"

describe("LocalIntranetPanel", () => {
  it("renders disabled empty state and action buttons", () => {
    const onCreateLease = vi.fn()
    const onAskAiConfigure = vi.fn()

    render(<LocalIntranetPanel onCreateLease={onCreateLease} onAskAiConfigure={onAskAiConfigure} />)

    expect(screen.getByText("内网穿透配置")).toBeInTheDocument()
    expect(screen.getByText("状态：未启用")).toBeInTheDocument()
    expect(screen.getByText("尚未配置允许访问的内网 API。")).toBeInTheDocument()
    expect(screen.getByText("还没有通过本机内网能力发起请求。")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "生成 Pairing Code" }))
    expect(onCreateLease).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "让 AI 帮我配置" }))
    expect(onAskAiConfigure).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 7: 接入 RuntimePreviewPanel tab**

Modify `apps/web/src/components/preview/runtime-preview-tabs.ts`:

```ts
export const LOCAL_INTRANET_TAB = "local-intranet"
```

Modify `ProjectWorkspacePage` with state and routing:

```ts
type WorkspaceToolTab =
  | "tool-hub"
  | "editor"
  | "version-control"
  | "agent-dialog-settings"
  | "workspace-preview-settings"
  | "terminal"
  | "local-intranet"
  | null

const [localIntranetTabOpen, setLocalIntranetTabOpen] = useState(false)
```

In `openTool`:

```ts
if (toolId === "local-intranet") {
  setEditorTabOpen(false)
  setLocalIntranetTabOpen(true)
  setActiveToolTab("local-intranet")
  return
}
```

Map active tab:

```ts
: activeToolTab === "local-intranet"
  ? LOCAL_INTRANET_TAB
```

Pass `localIntranetOpen`, `onCloseLocalIntranet`, and `localIntranet={<LocalIntranetPanel />}` into `RuntimePreviewPanel`.

- [ ] **Step 8: Run Web tests**

Run:

```bash
pnpm --dir apps/web test src/components/tools/workspace-tool-hub.test.tsx src/components/local-intranet/local-intranet-panel.test.tsx
pnpm --dir apps/web typecheck
```

Expected: both commands pass.

- [ ] **Step 9: Commit**

Run:

```bash
git add apps/web/src/lib/workspace-tool-availability.ts apps/web/src/components/tools/workspace-tool-hub.tsx apps/web/tests/components/tools/workspace-tool-hub.test.tsx apps/web/src/components/local-intranet apps/web/src/components/preview/runtime-preview-tabs.ts apps/web/src/components/preview/runtime-preview-panel.tsx apps/web/src/pages/project-workspace-page.tsx
git commit -m "Add local intranet workspace tool shell"
```

Expected: commit succeeds.

---

### Task 4: Web API Client 与 Hook

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/hooks/use-local-intranet.ts`
- Create: `apps/web/src/hooks/use-local-intranet.test.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

- [ ] **Step 1: 添加 API types**

Add to `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export type LocalIntranetStatus = "disabled" | "waiting" | "connected" | "expired" | "error"

export interface LocalIntranetAllowlistEntry {
  id: string
  protocol: "http" | "https"
  host: string
  port: number
  pathPrefix: string
  methods: string[]
  description?: string
}

export interface LocalIntranetRequestLogItem {
  requestId: string
  time: string
  method: string
  url: string
  status?: number
  durationMs?: number
  source: "ai" | "web-test"
  errorType?: string
}

export interface LocalIntranetState {
  sessionId: string
  status: LocalIntranetStatus
  pairingCode?: string | null
  connectorName?: string | null
  leaseExpiresAt?: string | null
  allowlist: LocalIntranetAllowlistEntry[]
  requests: LocalIntranetRequestLogItem[]
}
```

- [ ] **Step 2: 添加 API functions**

Add to `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export async function getLocalIntranet(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `内网穿透状态读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function createLocalIntranetLease(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet/leases`,
    { method: "POST", ...authInit(input.accessToken) },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Pairing Code 创建失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function revokeLocalIntranetLease(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet/leases/current`,
    { method: "DELETE", ...authInit(input.accessToken) },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Pairing Code 撤销失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}
```

- [ ] **Step 3: 创建 hook**

Create `apps/web/src/hooks/use-local-intranet.ts`:

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createLocalIntranetLease,
  getLocalIntranet,
  revokeLocalIntranetLease,
} from "@/lib/api/agent-dialog-client"

export function useLocalIntranet(input: {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  accessToken?: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ["local-intranet", input.agentDialogBaseUrl, input.agentDialogSessionId, input.accessToken ?? "none"]
  const request = {
    agentDialogBaseUrl: input.agentDialogBaseUrl!,
    agentDialogSessionId: input.agentDialogSessionId!,
    accessToken: input.accessToken,
  }
  const enabled = Boolean(input.agentDialogBaseUrl && input.agentDialogSessionId)
  const query = useQuery({
    queryKey,
    queryFn: () => getLocalIntranet(request),
    enabled,
    retry: false,
  })
  const createLease = useMutation({
    mutationFn: () => createLocalIntranetLease(request),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey }),
  })
  const revokeLease = useMutation({
    mutationFn: () => revokeLocalIntranetLease(request),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey }),
  })

  return {
    state: query.data,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    createLease: createLease.mutateAsync,
    revokeLease: revokeLease.mutateAsync,
    isCreatingLease: createLease.isPending,
    isRevokingLease: revokeLease.isPending,
  }
}
```

- [ ] **Step 4: Hook test**

Create `apps/web/src/hooks/use-local-intranet.test.tsx` using the same QueryClient wrapper pattern as `use-run-profiles.test.tsx`. Test that `createLease` sends:

```text
POST http://agent-dialog.test/v1/sessions/adlg_1/local-intranet/leases
```

Expected assertion:

```ts
expect(fetchMock).toHaveBeenCalledWith(
  "http://agent-dialog.test/v1/sessions/adlg_1/local-intranet/leases",
  expect.objectContaining({ method: "POST" }),
)
```

- [ ] **Step 5: Wire page to hook**

Modify `ProjectWorkspacePage`:

```ts
const localIntranet = useLocalIntranet({
  agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
  agentDialogSessionId: sessionQuery.data?.session.agentDialogSessionId,
  accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
})
```

Pass state into `LocalIntranetPanel`:

```tsx
<LocalIntranetPanel
  status={localIntranet.state?.status}
  pairingCode={localIntranet.state?.pairingCode}
  connectorName={localIntranet.state?.connectorName}
  leaseExpiresAt={localIntranet.state?.leaseExpiresAt}
  allowlist={localIntranet.state?.allowlist}
  requests={localIntranet.state?.requests}
  loading={localIntranet.isFetching}
  error={localIntranet.error instanceof Error ? localIntranet.error.message : null}
  onCreateLease={() => void localIntranet.createLease()}
  onRevokeLease={() => void localIntranet.revokeLease()}
  onAskAiConfigure={() => setDraftAppend("请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 local-connector 验证连通性。")}
/>
```

- [ ] **Step 6: Run Web tests**

Run:

```bash
pnpm --dir apps/web test src/hooks/use-local-intranet.test.tsx src/components/local-intranet/local-intranet-panel.test.tsx src/components/tools/workspace-tool-hub.test.tsx
pnpm --dir apps/web typecheck
```

Expected: all pass.

- [ ] **Step 7: Commit**

Run:

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/hooks/use-local-intranet.ts apps/web/src/hooks/use-local-intranet.test.tsx apps/web/src/pages/project-workspace-page.tsx apps/web/src/components/local-intranet/local-intranet-panel.tsx
git commit -m "Connect local intranet panel to agent dialog API"
```

Expected: commit succeeds.

---

### Task 5: agent-dialog 状态存储与 allowlist 策略

**Files:**
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-types.ts`
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-policy.ts`
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-store.ts`
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-policy.test.ts`
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-store.test.ts`

- [ ] **Step 1: 写 allowlist 策略失败测试**

Create `apps/agent-dialog/tests/local-intranet/local-intranet-policy.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { assertLocalIntranetRequestAllowed } from "../../src/local-intranet/local-intranet-policy";

const allowlist = [{
  id: "orders",
  protocol: "https" as const,
  host: "dev-api.internal",
  port: 443,
  pathPrefix: "/api/orders",
  methods: ["GET", "POST"],
  description: "orders"
}];

describe("local intranet policy", () => {
  it("allows a request that matches protocol host port path and method", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "GET",
      url: "https://dev-api.internal/api/orders/123"
    })).toMatchObject({ allowed: true, entryId: "orders" });
  });

  it("rejects unlisted hosts and methods", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "DELETE",
      url: "https://dev-api.internal/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "METHOD_NOT_ALLOWED" });

    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "GET",
      url: "https://other.internal/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "URL_NOT_ALLOWED" });
  });

  it("rejects loopback and metadata hosts by default", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist: [{ ...allowlist[0], host: "127.0.0.1" }],
      method: "GET",
      url: "https://127.0.0.1/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "SENSITIVE_HOST_BLOCKED" });
  });
});
```

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-policy.test.ts
```

Expected: FAIL because files do not exist.

- [ ] **Step 2: 定义类型**

Create `apps/agent-dialog/src/local-intranet/local-intranet-types.ts`:

```ts
export type LocalIntranetStatus = "disabled" | "waiting" | "connected" | "expired" | "error";

export interface LocalIntranetAllowlistEntry {
  id: string;
  protocol: "http" | "https";
  host: string;
  port: number;
  pathPrefix: string;
  methods: string[];
  description?: string;
}

export interface LocalIntranetConfig {
  schemaVersion: 1;
  enabled: boolean;
  allowlist: LocalIntranetAllowlistEntry[];
}

export interface LocalIntranetRequestLogItem {
  requestId: string;
  time: string;
  method: string;
  url: string;
  status?: number;
  durationMs?: number;
  source: "ai" | "web-test";
  errorType?: string;
}
```

- [ ] **Step 3: 实现策略**

Create `apps/agent-dialog/src/local-intranet/local-intranet-policy.ts`:

```ts
import type { LocalIntranetAllowlistEntry } from "./local-intranet-types";

const BLOCKED_HOSTS = new Set(["127.0.0.1", "localhost", "0.0.0.0", "169.254.169.254"]);

export type LocalIntranetPolicyResult =
  | { allowed: true; entryId: string }
  | { allowed: false; reason: "INVALID_URL" | "SENSITIVE_HOST_BLOCKED" | "METHOD_NOT_ALLOWED" | "URL_NOT_ALLOWED" };

export function assertLocalIntranetRequestAllowed(input: {
  allowlist: LocalIntranetAllowlistEntry[];
  method: string;
  url: string;
}): LocalIntranetPolicyResult {
  let parsed: URL;
  try {
    parsed = new URL(input.url);
  } catch {
    return { allowed: false, reason: "INVALID_URL" };
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host)) {
    return { allowed: false, reason: "SENSITIVE_HOST_BLOCKED" };
  }
  const method = input.method.toUpperCase();
  const urlPort = Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80));
  for (const entry of input.allowlist) {
    if (entry.protocol !== parsed.protocol.replace(":", "")) continue;
    if (entry.host.toLowerCase() !== host) continue;
    if (entry.port !== urlPort) continue;
    if (!parsed.pathname.startsWith(entry.pathPrefix)) continue;
    if (!entry.methods.map((item) => item.toUpperCase()).includes(method)) {
      return { allowed: false, reason: "METHOD_NOT_ALLOWED" };
    }
    return { allowed: true, entryId: entry.id };
  }
  return { allowed: false, reason: "URL_NOT_ALLOWED" };
}
```

- [ ] **Step 4: 写 store 测试**

Create `apps/agent-dialog/tests/local-intranet/local-intranet-store.test.ts`:

```ts
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LocalIntranetStore } from "../../src/local-intranet/local-intranet-store";

describe("LocalIntranetStore", () => {
  it("persists config and appends request summaries", async () => {
    const stateRoot = await mkdtemp(join(tmpdir(), "local-intranet-store-"));
    const store = new LocalIntranetStore(stateRoot);

    await store.saveConfig({
      schemaVersion: 1,
      enabled: true,
      allowlist: [{
        id: "orders",
        protocol: "https",
        host: "dev-api.internal",
        port: 443,
        pathPrefix: "/api/orders",
        methods: ["GET"]
      }]
    });
    await store.appendRequestLog({
      requestId: "req_1",
      time: "2026-05-21T00:00:00.000Z",
      method: "GET",
      url: "https://dev-api.internal/api/orders/1",
      status: 200,
      durationMs: 12,
      source: "web-test"
    });

    await expect(store.readConfig()).resolves.toMatchObject({ enabled: true, allowlist: [{ id: "orders" }] });
    await expect(store.listRequestLogs()).resolves.toHaveLength(1);
    await expect(readFile(join(stateRoot, "local-intranet", "requests.jsonl"), "utf8")).resolves.toContain("req_1");
  });
});
```

- [ ] **Step 5: 实现 store**

Create `apps/agent-dialog/src/local-intranet/local-intranet-store.ts`:

```ts
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { LocalIntranetConfig, LocalIntranetRequestLogItem } from "./local-intranet-types";

const DEFAULT_CONFIG: LocalIntranetConfig = { schemaVersion: 1, enabled: false, allowlist: [] };

export class LocalIntranetStore {
  constructor(private readonly stateRoot: string) {}

  async readConfig(): Promise<LocalIntranetConfig> {
    try {
      const parsed = JSON.parse(await readFile(this.configPath(), "utf8")) as Partial<LocalIntranetConfig>;
      return {
        schemaVersion: 1,
        enabled: Boolean(parsed.enabled),
        allowlist: Array.isArray(parsed.allowlist) ? parsed.allowlist as LocalIntranetConfig["allowlist"] : []
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  }

  async saveConfig(config: LocalIntranetConfig): Promise<LocalIntranetConfig> {
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.configPath(), `${JSON.stringify(config, null, 2)}\n`);
    return config;
  }

  async appendRequestLog(item: LocalIntranetRequestLogItem): Promise<void> {
    await mkdir(this.baseDir(), { recursive: true });
    await writeFile(this.requestsPath(), `${JSON.stringify(item)}\n`, { encoding: "utf8", flag: "a" });
  }

  async listRequestLogs(limit = 50): Promise<LocalIntranetRequestLogItem[]> {
    try {
      const lines = (await readFile(this.requestsPath(), "utf8")).trim().split("\n").filter(Boolean);
      return lines.slice(-limit).map((line) => JSON.parse(line) as LocalIntranetRequestLogItem);
    } catch {
      return [];
    }
  }

  private baseDir() {
    return join(this.stateRoot, "local-intranet");
  }

  private configPath() {
    return join(this.baseDir(), "config.json");
  }

  private requestsPath() {
    return join(this.baseDir(), "requests.jsonl");
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}
```

- [ ] **Step 6: Run agent-dialog unit tests**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-policy.test.ts tests/local-intranet/local-intranet-store.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: all pass.

- [ ] **Step 7: Commit**

Run:

```bash
git add apps/agent-dialog/src/local-intranet apps/agent-dialog/tests/local-intranet
git commit -m "Add local intranet policy and store"
```

Expected: commit succeeds.

---

### Task 6: agent-dialog API 与无 connector 状态

**Files:**
- Create: `apps/agent-dialog/src/routes/local-intranet-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Create: `apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts`

- [ ] **Step 1: 写 API 失败测试**

Create `apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts`:

```ts
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildServer } from "../../src/server";

describe("local intranet routes", () => {
  it("returns disabled state for a session without config", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const response = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/local-intranet` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        sessionId,
        status: "disabled",
        allowlist: [],
        requests: []
      });
    } finally {
      await app.close();
    }
  });

  it("saves allowlist and creates a waiting lease", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-lease-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const allowlist = [{
        id: "orders",
        protocol: "https",
        host: "dev-api.internal",
        port: 443,
        pathPrefix: "/api/orders",
        methods: ["GET"]
      }];

      const put = await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
        payload: { allowlist }
      });
      expect(put.statusCode).toBe(200);
      expect(put.json()).toMatchObject({ status: "waiting", allowlist });

      const lease = await app.inject({ method: "POST", url: `/v1/sessions/${sessionId}/local-intranet/leases` });
      expect(lease.statusCode).toBe(200);
      expect(lease.json().pairingCode).toMatch(/^[0-9]{6}$/);
      expect(lease.json().status).toBe("waiting");
    } finally {
      await app.close();
    }
  });

  it("rejects test requests when connector is not connected", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-test-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/local-intranet/test`,
        payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "CONNECTOR_NOT_CONNECTED" } });
    } finally {
      await app.close();
    }
  });
});

async function createFakeSession(
  app: Awaited<ReturnType<typeof buildServer>>,
  workspacePath: string,
  stateRoot: string
): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: "project_local_intranet",
      agentSessionId: "as_local_intranet",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      defaults: { model: "default", permissionMode: "acceptEdits", thinkingEnabled: true }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId;
}
```

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-routes.test.ts
```

Expected: FAIL because route is not registered.

- [ ] **Step 2: 实现 routes**

Create `apps/agent-dialog/src/routes/local-intranet-routes.ts`:

```ts
import type { FastifyInstance } from "fastify";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { assertLocalIntranetRequestAllowed } from "../local-intranet/local-intranet-policy";
import { LocalIntranetStore } from "../local-intranet/local-intranet-store";
import type { LocalIntranetAllowlistEntry } from "../local-intranet/local-intranet-types";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const paramsSchema = z.object({ sessionId: z.string().min(1) });
const allowlistSchema = z.object({
  allowlist: z.array(z.object({
    id: z.string().min(1),
    protocol: z.enum(["http", "https"]),
    host: z.string().min(1),
    port: z.number().int().min(1).max(65535),
    pathPrefix: z.string().min(1),
    methods: z.array(z.string().min(1)).min(1),
    description: z.string().optional()
  }))
});
const testSchema = z.object({
  method: z.string().min(1),
  url: z.string().min(1)
});

const leases = new Map<string, { pairingCode: string; leaseToken: string; expiresAt: string }>();

export async function registerLocalIntranetRoutes(app: FastifyInstance, options: { supervisor: SessionSupervisor }) {
  app.get("/v1/sessions/:sessionId/local-intranet", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), leases.get(params.sessionId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet state failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/local-intranet/allowlist", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = allowlistSchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      const config = await store.saveConfig({ schemaVersion: 1, enabled: true, allowlist: body.allowlist });
      return stateResponse(params.sessionId, config, await store.listRequestLogs(), leases.get(params.sessionId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet allowlist update failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/local-intranet/leases", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const lease = {
        pairingCode: String(Math.floor(100000 + Math.random() * 900000)),
        leaseToken: randomBytes(24).toString("base64url"),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
      };
      leases.set(params.sessionId, lease);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), lease);
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet lease create failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.delete("/v1/sessions/:sessionId/local-intranet/leases/current", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    leases.delete(params.sessionId);
    const process = options.supervisor.requireProcess(params.sessionId);
    const store = new LocalIntranetStore(process.view.stateRoot);
    return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), undefined);
  });

  app.post("/v1/sessions/:sessionId/local-intranet/test", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    const body = testSchema.parse(request.body);
    const process = options.supervisor.requireProcess(params.sessionId);
    const store = new LocalIntranetStore(process.view.stateRoot);
    const config = await store.readConfig();
    const policy = assertLocalIntranetRequestAllowed({ allowlist: config.allowlist, method: body.method, url: body.url });
    if (!policy.allowed) {
      return reply.code(403).send({ error: { code: policy.reason, message: policy.reason } });
    }
    await store.appendRequestLog({
      requestId: `req_${randomUUID()}`,
      time: new Date().toISOString(),
      method: body.method.toUpperCase(),
      url: body.url,
      source: "web-test",
      errorType: "CONNECTOR_NOT_CONNECTED"
    });
    return reply.code(409).send({ error: { code: "CONNECTOR_NOT_CONNECTED", message: "local connector is not connected" } });
  });
}

function stateResponse(
  sessionId: string,
  config: { enabled: boolean; allowlist: LocalIntranetAllowlistEntry[] },
  requests: unknown[],
  lease?: { pairingCode: string; expiresAt: string }
) {
  return {
    sessionId,
    status: lease ? "waiting" : config.enabled ? "waiting" : "disabled",
    pairingCode: lease?.pairingCode ?? null,
    connectorName: null,
    leaseExpiresAt: lease?.expiresAt ?? null,
    allowlist: config.allowlist,
    requests
  };
}
```

- [ ] **Step 3: 注册 route**

Modify `apps/agent-dialog/src/server.ts`:

```ts
import { registerLocalIntranetRoutes } from "./routes/local-intranet-routes";
```

Register after skill routes or before return:

```ts
await registerLocalIntranetRoutes(app, { supervisor });
```

- [ ] **Step 4: Run agent-dialog tests**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: all pass.

- [ ] **Step 5: Commit**

Run:

```bash
git add apps/agent-dialog/src/routes/local-intranet-routes.ts apps/agent-dialog/src/server.ts apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts
git commit -m "Add local intranet agent dialog routes"
```

Expected: commit succeeds.

---

### Task 7: WebSocket Relay 与请求执行 API

**Files:**
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-connector-manager.ts`
- Modify: `apps/agent-dialog/src/routes/local-intranet-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Modify: `apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts`

- [ ] **Step 1: 写 relay 行为测试**

Add a route-level test for `POST /v1/sessions/:sessionId/local-intranet/requests` without a connected connector:

```ts
it("returns connector missing for AI request relay when no connector is connected", async () => {
  const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-request-"));
  const workspaceDir = join(sandboxDir, "workspace");
  mkdirSync(workspaceDir, { recursive: true });
  const app = await buildServer();
  try {
    const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
    await app.inject({
      method: "PUT",
      url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
      payload: {
        allowlist: [{
          id: "orders",
          protocol: "https",
          host: "dev-api.internal",
          port: 443,
          pathPrefix: "/api/orders",
          methods: ["GET"]
        }]
      }
    });

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/local-intranet/requests`,
      payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: { code: "CONNECTOR_NOT_CONNECTED" } });
  } finally {
    await app.close();
  }
});
```

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-routes.test.ts
```

Expected: FAIL because requests route does not exist.

- [ ] **Step 2: 实现 connector manager**

Create `apps/agent-dialog/src/local-intranet/local-intranet-connector-manager.ts`:

```ts
import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";

export interface LocalIntranetRelayRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  bodyBase64?: string;
  timeoutMs?: number;
}

export interface LocalIntranetRelayResponse {
  requestId: string;
  status: number;
  headers: Record<string, string>;
  bodyBase64?: string;
  durationMs: number;
}

export class LocalIntranetConnectorManager {
  private readonly sockets = new Map<string, WebSocket>();
  private readonly pending = new Map<string, {
    resolve: (response: LocalIntranetRelayResponse) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }>();

  connected(sessionId: string): boolean {
    const socket = this.sockets.get(sessionId);
    return Boolean(socket && socket.readyState === socket.OPEN);
  }

  attach(sessionId: string, socket: WebSocket): void {
    this.sockets.set(sessionId, socket);
    socket.on("message", (data) => this.handleMessage(data.toString()));
    socket.on("close", () => {
      if (this.sockets.get(sessionId) === socket) {
        this.sockets.delete(sessionId);
      }
    });
  }

  async relay(sessionId: string, request: LocalIntranetRelayRequest): Promise<LocalIntranetRelayResponse> {
    const socket = this.sockets.get(sessionId);
    if (!socket || socket.readyState !== socket.OPEN) {
      throw new Error("CONNECTOR_NOT_CONNECTED");
    }
    const requestId = `req_${randomUUID()}`;
    const timeoutMs = request.timeoutMs ?? 10_000;
    const responsePromise = new Promise<LocalIntranetRelayResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error("CONNECTOR_REQUEST_TIMEOUT"));
      }, timeoutMs);
      this.pending.set(requestId, { resolve, reject, timeout });
    });
    socket.send(JSON.stringify({ type: "http_request", requestId, ...request, timeoutMs }));
    return responsePromise;
  }

  private handleMessage(raw: string): void {
    const frame = JSON.parse(raw) as Partial<LocalIntranetRelayResponse> & { type?: string; errorType?: string };
    if (frame.type !== "http_response" || !frame.requestId) {
      return;
    }
    const pending = this.pending.get(frame.requestId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pending.delete(frame.requestId);
    pending.resolve({
      requestId: frame.requestId,
      status: Number(frame.status ?? 0),
      headers: frame.headers ?? {},
      bodyBase64: frame.bodyBase64,
      durationMs: Number(frame.durationMs ?? 0)
    });
  }
}
```

- [ ] **Step 3: Register manager in server options**

Modify `apps/agent-dialog/src/server.ts`:

```ts
import { LocalIntranetConnectorManager } from "./local-intranet/local-intranet-connector-manager";
```

Add to options:

```ts
localIntranetConnectorManager?: LocalIntranetConnectorManager;
```

Instantiate:

```ts
const localIntranetConnectorManager = options.localIntranetConnectorManager ?? new LocalIntranetConnectorManager();
```

Pass to routes:

```ts
await registerLocalIntranetRoutes(app, { supervisor, connectorManager: localIntranetConnectorManager });
```

- [ ] **Step 4: Add WebSocket and request route**

Extend route options in `local-intranet-routes.ts`:

```ts
connectorManager: LocalIntranetConnectorManager
```

Add:

```ts
app.get("/v1/sessions/:sessionId/local-intranet/connect", { websocket: true }, (socket, request) => {
  const params = paramsSchema.parse(request.params);
  options.connectorManager.attach(params.sessionId, socket);
  socket.send(JSON.stringify({ type: "connected", sessionId: params.sessionId }));
});
```

Add request route:

```ts
app.post("/v1/sessions/:sessionId/local-intranet/requests", async (request, reply) => {
  const params = paramsSchema.parse(request.params);
  const body = testSchema.extend({
    headers: z.record(z.string(), z.string()).optional(),
    bodyBase64: z.string().optional(),
    timeoutMs: z.number().int().min(100).max(30_000).optional()
  }).parse(request.body);
  const process = options.supervisor.requireProcess(params.sessionId);
  const store = new LocalIntranetStore(process.view.stateRoot);
  const config = await store.readConfig();
  const policy = assertLocalIntranetRequestAllowed({ allowlist: config.allowlist, method: body.method, url: body.url });
  if (!policy.allowed) {
    return reply.code(403).send({ error: { code: policy.reason, message: policy.reason } });
  }
  try {
    const response = await options.connectorManager.relay(params.sessionId, body);
    await store.appendRequestLog({
      requestId: response.requestId,
      time: new Date().toISOString(),
      method: body.method.toUpperCase(),
      url: body.url,
      status: response.status,
      durationMs: response.durationMs,
      source: "ai"
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "LOCAL_INTRANT_RELAY_FAILED";
    return reply.code(message === "CONNECTOR_NOT_CONNECTED" ? 409 : 504).send({ error: { code: message, message } });
  }
});
```

- [ ] **Step 5: Run tests**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/local-intranet/local-intranet-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: all pass.

- [ ] **Step 6: Commit**

Run:

```bash
git add apps/agent-dialog/src/local-intranet/local-intranet-connector-manager.ts apps/agent-dialog/src/routes/local-intranet-routes.ts apps/agent-dialog/src/server.ts apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts
git commit -m "Add local intranet relay manager"
```

Expected: commit succeeds.

---

### Task 8: local-connector Node.js MVP

**Files:**
- Create: `apps/local-connector/package.json`
- Create: `apps/local-connector/tsconfig.json`
- Create: `apps/local-connector/src/index.ts`
- Create: `apps/local-connector/src/connector-client.ts`
- Create: `apps/local-connector/src/http-runner.ts`
- Create: `apps/local-connector/src/redaction.ts`
- Create: `apps/local-connector/tests/http-runner.test.ts`
- Modify: `README.md`

- [ ] **Step 1: 创建 package**

Create `apps/local-connector/package.json`:

```json
{
  "name": "@vibework/local-connector",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx src/index.ts",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "ws": "^8.18.0",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@types/node": "^22.10.2",
    "@types/ws": "^8.5.13",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

Create `apps/local-connector/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": ".",
    "types": ["node", "vitest"]
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

- [ ] **Step 2: 写 http-runner 测试**

Create `apps/local-connector/tests/http-runner.test.ts`:

```ts
import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { runHttpRequest } from "../src/http-runner";

let server: ReturnType<typeof createServer> | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

describe("runHttpRequest", () => {
  it("executes local HTTP requests and returns base64 body", async () => {
    server = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ path: req.url }));
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing test port");

    const response = await runHttpRequest({
      requestId: "req_1",
      method: "GET",
      url: `http://127.0.0.1:${address.port}/health`,
      timeoutMs: 1000
    });

    expect(response.status).toBe(200);
    expect(Buffer.from(response.bodyBase64 ?? "", "base64").toString("utf8")).toContain("/health");
    expect(response.durationMs).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 3: 实现 HTTP runner**

Create `apps/local-connector/src/http-runner.ts`:

```ts
export interface ConnectorHttpRequest {
  requestId: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  bodyBase64?: string;
  timeoutMs?: number;
}

export interface ConnectorHttpResponse {
  type: "http_response";
  requestId: string;
  status: number;
  headers: Record<string, string>;
  bodyBase64?: string;
  durationMs: number;
}

const MAX_RESPONSE_BYTES = 1024 * 1024;

export async function runHttpRequest(input: ConnectorHttpRequest): Promise<ConnectorHttpResponse> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const response = await fetch(input.url, {
      method: input.method,
      headers: input.headers,
      body: input.bodyBase64 ? Buffer.from(input.bodyBase64, "base64") : undefined,
      signal: controller.signal
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const limited = bytes.subarray(0, MAX_RESPONSE_BYTES);
    return {
      type: "http_response",
      requestId: input.requestId,
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      bodyBase64: limited.toString("base64"),
      durationMs: Date.now() - startedAt
    };
  } finally {
    clearTimeout(timeout);
  }
}
```

- [ ] **Step 4: 实现 connector client**

Create `apps/local-connector/src/connector-client.ts`:

```ts
import WebSocket from "ws";
import { z } from "zod";
import { runHttpRequest } from "./http-runner";

const requestFrameSchema = z.object({
  type: z.literal("http_request"),
  requestId: z.string(),
  method: z.string(),
  url: z.string(),
  headers: z.record(z.string(), z.string()).optional(),
  bodyBase64: z.string().optional(),
  timeoutMs: z.number().optional()
});

export function connectLocalConnector(input: { websocketUrl: string }) {
  const socket = new WebSocket(input.websocketUrl);
  socket.on("open", () => {
    console.log("status: connected");
  });
  socket.on("message", async (data) => {
    const frame = requestFrameSchema.safeParse(JSON.parse(data.toString()));
    if (!frame.success) {
      return;
    }
    try {
      const response = await runHttpRequest(frame.data);
      socket.send(JSON.stringify(response));
      console.log(`${frame.data.method} ${new URL(frame.data.url).pathname} -> ${response.status} ${response.durationMs}ms`);
    } catch (error) {
      socket.send(JSON.stringify({
        type: "http_response",
        requestId: frame.data.requestId,
        status: 0,
        headers: {},
        durationMs: 0,
        errorType: error instanceof Error ? error.message : "REQUEST_FAILED"
      }));
    }
  });
  socket.on("close", () => {
    console.log("status: disconnected");
  });
  return socket;
}
```

- [ ] **Step 5: 实现 CLI**

Create `apps/local-connector/src/index.ts`:

```ts
import { connectLocalConnector } from "./connector-client";

const args = new Map<string, string>();
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index]?.replace(/^--/, "");
  const value = process.argv[index + 1];
  if (key && value) args.set(key, value);
}

const websocketUrl = args.get("websocket-url");
if (!websocketUrl) {
  console.error("Usage: pnpm --dir apps/local-connector dev -- --websocket-url ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>");
  process.exit(1);
}

console.log("Vibe Work Local Connector");
connectLocalConnector({ websocketUrl });
```

- [ ] **Step 6: Run connector tests**

Run:

```bash
pnpm --dir apps/local-connector install
pnpm --dir apps/local-connector test
pnpm --dir apps/local-connector typecheck
```

Expected: all pass.

- [ ] **Step 7: README 登记 local-connector**

Add to `README.md` current content section:

```markdown
- `apps/local-connector/`：用户电脑本地 connector MVP，通过 WebSocket 主动连接 agent-dialog，并在用户电脑内网执行 allowlist 内 HTTP/HTTPS 请求。
```

- [ ] **Step 8: Commit**

Run:

```bash
git add apps/local-connector README.md
git commit -m "Add local connector MVP"
```

Expected: commit succeeds.

---

### Task 9: AI 使用入口与最终验证

**Files:**
- Modify: `apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts`
- Modify: `docs/protocols/local-intranet.md`
- Modify: `docs/modules/agent-dialog/README.md`
- Modify: `docs/modules/web/README.md`

- [ ] **Step 1: 更新 workspace system prompt**

Modify `apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts` so generated instructions include:

```markdown
## 本机内网访问

如果当前 session 安装了 `vibe-work-local-intranet`，访问用户电脑内网 HTTP API 前必须读取该 Skill，并只通过 agent-dialog local-intranet API 发起请求。不得扫描网段、不得访问未在 allowlist 中的 host、不得输出 token/cookie。
```

- [ ] **Step 2: 更新协议文档 AI 调用说明**

Append to `docs/protocols/local-intranet.md`:

```markdown
## AI 调用

AI 不直接访问用户电脑，也不要求 control-plane 代理。需要调用内网 API 时，AI 先读取 `vibe-work-local-intranet` Skill，再通过 agent-dialog 的受控请求入口发起调用：

```text
POST /v1/sessions/{sessionId}/local-intranet/requests
```

请求必须命中 allowlist，否则 agent-dialog 返回 403。
```

- [ ] **Step 3: 模块文档登记**

Add to `docs/modules/agent-dialog/README.md` capability list:

```markdown
- 管理本机内网访问 runtime capability：local-intranet allowlist、lease、connector relay 和请求日志。
```

Add to `docs/modules/web/README.md` capability list:

```markdown
- 在安装 `vibe-work-local-intranet` 后展示“内网穿透”配置页，直连 agent-dialog 管理 allowlist、lease 和请求日志。
```

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/agent-instructions/workspace-system-prompt.test.ts tests/local-intranet/local-intranet-policy.test.ts tests/local-intranet/local-intranet-store.test.ts tests/local-intranet/local-intranet-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test src/components/tools/workspace-tool-hub.test.tsx src/components/local-intranet/local-intranet-panel.test.tsx src/hooks/use-local-intranet.test.tsx
pnpm --dir apps/web typecheck
pnpm --dir apps/local-connector test
pnpm --dir apps/local-connector typecheck
git diff --check
```

Expected: all commands pass.

- [ ] **Step 5: Commit**

Run:

```bash
git add apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts docs/protocols/local-intranet.md docs/modules/agent-dialog/README.md docs/modules/web/README.md
git commit -m "Document local intranet AI usage"
```

Expected: commit succeeds.

---

## Self-Review

Spec coverage:

1. `vibe-work-local-intranet` Skill: Task 1.
2. Web 新标签页 gating 和配置页：Tasks 3-4.
3. 不走 control-plane：Tasks 2、6、7 的路径只接 agent-dialog。
4. HTTP/HTTPS allowlist：Task 5.
5. agent-dialog API：Tasks 6-7.
6. local-connector MVP：Task 8.
7. AI 使用引导：Tasks 1、9.

Placeholder scan:

1. 本计划不包含未决标记或空内容标记。
2. 后续实现任务均给出目标文件、测试命令和预期结果。

Type consistency:

1. Web `LocalIntranetState`、agent-dialog `LocalIntranetConfig` 和 protocol 文档字段保持一致：`status`、`pairingCode`、`connectorName`、`leaseExpiresAt`、`allowlist`、`requests`。
2. `WorkspaceToolId` 使用 `"local-intranet"`，Skill code 使用 `"vibe-work-local-intranet"`。
3. request log 字段统一为 `requestId`、`time`、`method`、`url`、`status`、`durationMs`、`source`、`errorType`。
