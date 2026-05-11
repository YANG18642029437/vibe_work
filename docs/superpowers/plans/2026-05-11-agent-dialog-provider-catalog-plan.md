# Agent Dialog Provider Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 `agent-dialog` 增加 provider catalog，让 Web 能稳定获取 `codex`、`claude`、`fake` 的可用状态、模型目录和运行期能力。

**Architecture:** `agent-dialog` 新增 provider catalog service 与 `/v1/providers` route，复用现有 gateway model 解析和 provider registry。Web 增加 catalog client/hook，并在项目创建和工作台控件中优先使用 catalog capability。`control-plane` 不代理 provider catalog。

**Tech Stack:** `apps/agent-dialog`（Fastify + TypeScript + Vitest）、`apps/web`（React + TanStack Query + Vitest）、协议文档 `docs/protocols/provider-capability.md`。

---

日期：2026-05-11  
状态：待实施  
关联设计：
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`

---

## 1. 当前代码事实

1. `apps/agent-dialog/src/config.ts` 已解析 `VIBE_WORK_LLM_GATEWAY_MODELS_JSON` 为 `AgentDialogGatewayModel[]`。
2. `apps/agent-dialog/src/providers/provider-registry.ts` 已有 `resolveProvider` 和 `resolveAvailableModels`。
3. `apps/agent-dialog/src/routes/session-routes.ts` 已注册 session、message、workspace、transcript、approval、interrupt 和 model/mode routes。
4. `apps/web/src/lib/api/agent-dialog-client.ts` 已封装 agent-dialog runtime API，但没有 provider catalog client。
5. `apps/web/src/pages/project-management-page.tsx` 创建项目时仍使用静态 provider 选项。
6. `apps/web/src/components/chat/agent-dialog-panel.tsx` 已消费 session snapshot 的 `availableModels` 和 capability-like 状态，但没有 catalog fallback。

---

## 2. File Structure

- Create: `apps/agent-dialog/src/providers/provider-catalog.ts`
  - 负责生成 `ProviderCatalogResponse`，集中 provider metadata、capability、模型来源和粗粒度 auth/install 状态。
- Create: `apps/agent-dialog/src/routes/provider-routes.ts`
  - 注册 `GET /v1/providers`，route 层只做调用和错误映射。
- Modify: `apps/agent-dialog/src/server.ts`
  - 注册 provider routes，并把 gateway config 传入 catalog。
- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`
  - 导出 `ProviderModel` 类型和默认模型读取辅助函数，避免 catalog 与 session snapshot 重复模型逻辑。
- Test: `apps/agent-dialog/tests/provider-catalog.test.ts`
  - 覆盖 fake/codex/claude catalog、gateway models、缺 key 状态和敏感信息不泄漏。
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - 增加 `listProviders` client、类型和 error handling。
- Create: `apps/web/src/hooks/use-agent-provider-catalog.ts`
  - 封装基于 `agentDialogBaseUrl` 的 provider catalog query。
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - 使用 catalog capability 控制 thinking、interrupt、approval、attachments 入口的展示/禁用。
- Modify: `apps/web/src/pages/project-management-page.tsx`
  - 在本地 fake 开发可用时尝试读取 catalog；失败时保留静态 provider fallback。
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`
  - 覆盖 capability 禁用控件。
- Test: `apps/web/src/pages/project-management-page.test.tsx`
  - 覆盖 provider catalog 成功和失败 fallback。
- Create: `docs/protocols/provider-capability.md`
  - 记录 `GET /v1/providers` 协议、字段语义和安全边界。
- Modify: `docs/protocols/README.md`
  - 登记 provider capability 协议。
- Modify: `docs/modules/agent-dialog/ARCHITECTURE.md`
  - 登记 provider catalog route/service。
- Modify: `docs/modules/agent-dialog/FLOWS.md`
  - 增加 provider catalog flow。
- Modify: `docs/modules/agent-dialog/TASKS.md`
  - 登记实施任务。
- Modify: `README.md`
  - 在当前内容索引里登记 provider capability protocol。

---

### Task 1: Agent-dialog catalog types and service

**Files:**
- Create: `apps/agent-dialog/src/providers/provider-catalog.ts`
- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`
- Test: `apps/agent-dialog/tests/provider-catalog.test.ts`

- [ ] **Step 1: Write failing provider catalog service tests**

Create `apps/agent-dialog/tests/provider-catalog.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildProviderCatalog } from "../src/providers/provider-catalog";

describe("provider catalog", () => {
  it("returns codex, claude, and fake providers with capabilities", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: false,
        timeoutMs: 60_000,
        models: []
      }
    });

    expect(catalog.providers.map((provider) => provider.id)).toEqual(["codex", "claude", "fake"]);
    expect(catalog.providers.find((provider) => provider.id === "codex")).toMatchObject({
      displayName: "Codex",
      defaultRunnerMode: "codex_app_server",
      capabilities: {
        approval: true,
        interrupt: true,
        thinking: true,
        dynamicModel: true,
        slashCommands: false,
        attachments: false
      }
    });
    expect(catalog.providers.find((provider) => provider.id === "fake")).toMatchObject({
      installed: true,
      authenticated: true,
      enabled: true,
      defaultModel: "default"
    });
  });

  it("uses gateway models per provider and runner mode", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [
          { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2", provider: "codex", runnerMode: "codex_app_server" },
          { id: "claude-sonnet", provider: "claude", runnerMode: "claude_sdk" }
        ],
        anthropicAuthToken: "anthropic-secret",
        anthropicBaseUrl: "http://127.0.0.1:31317"
      }
    });

    expect(catalog.providers.find((provider) => provider.id === "codex")?.models.map((model) => model.id))
      .toEqual(["gpt-5.5", "kimi-k2"]);
    expect(catalog.providers.find((provider) => provider.id === "claude")?.models.map((model) => model.id))
      .toEqual(["claude-sonnet"]);
  });

  it("does not leak gateway secrets", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [],
        anthropicAuthToken: "anthropic-secret"
      }
    });

    expect(JSON.stringify(catalog)).not.toContain("secret-value");
    expect(JSON.stringify(catalog)).not.toContain("anthropic-secret");
  });
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run:

```bash
pnpm --dir apps/agent-dialog test -- provider-catalog
```

Expected: FAIL because `../src/providers/provider-catalog` does not exist.

- [ ] **Step 3: Implement provider catalog service**

Create `apps/agent-dialog/src/providers/provider-catalog.ts`:

```ts
import type { AgentDialogGatewayConfig, AgentDialogGatewayModel } from "../config";
import type { ProviderName, RunnerMode } from "./provider-adapter";
import { resolveAvailableModels } from "./provider-registry";

export interface ProviderModel {
  id: string;
  label?: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
}

export interface ProviderCapabilities {
  approval: boolean;
  interrupt: boolean;
  thinking: boolean;
  dynamicModel: boolean;
  slashCommands: boolean;
  attachments: boolean;
}

export interface ProviderCatalogItem {
  id: ProviderName;
  displayName: string;
  defaultRunnerMode: RunnerMode;
  installed: boolean;
  authenticated: boolean;
  enabled: boolean;
  defaultModel: string;
  models: ProviderModel[];
  capabilities: ProviderCapabilities;
  statusMessage: string | null;
}

export interface ProviderCatalogResponse {
  providers: ProviderCatalogItem[];
}

export interface ProviderCatalogOptions {
  gateway?: AgentDialogGatewayConfig;
}

const PROVIDERS: Array<{ id: ProviderName; displayName: string; defaultRunnerMode: RunnerMode }> = [
  { id: "codex", displayName: "Codex", defaultRunnerMode: "codex_app_server" },
  { id: "claude", displayName: "Claude", defaultRunnerMode: "claude_sdk" },
  { id: "fake", displayName: "Fake", defaultRunnerMode: "fake" }
];

const CAPABILITIES: Record<ProviderName, ProviderCapabilities> = {
  codex: {
    approval: true,
    interrupt: true,
    thinking: true,
    dynamicModel: true,
    slashCommands: false,
    attachments: false
  },
  claude: {
    approval: true,
    interrupt: true,
    thinking: true,
    dynamicModel: true,
    slashCommands: false,
    attachments: false
  },
  fake: {
    approval: true,
    interrupt: true,
    thinking: false,
    dynamicModel: false,
    slashCommands: false,
    attachments: false
  }
};

export function buildProviderCatalog(options: ProviderCatalogOptions = {}): ProviderCatalogResponse {
  return {
    providers: PROVIDERS.map((provider) => {
      const models = modelsFor(provider.id, provider.defaultRunnerMode, options.gateway);
      const status = providerStatus(provider.id, options.gateway);
      return {
        id: provider.id,
        displayName: provider.displayName,
        defaultRunnerMode: provider.defaultRunnerMode,
        installed: status.installed,
        authenticated: status.authenticated,
        enabled: status.enabled,
        defaultModel: models[0]?.id ?? "default",
        models,
        capabilities: CAPABILITIES[provider.id],
        statusMessage: status.statusMessage
      };
    })
  };
}

function modelsFor(provider: ProviderName, runnerMode: RunnerMode, gateway?: AgentDialogGatewayConfig): ProviderModel[] {
  const gatewayModels = (gateway?.models ?? [])
    .filter((model) => matchesProvider(model, provider, runnerMode))
    .map((model) => ({
      id: model.id,
      ...(model.label ? { label: model.label } : {}),
      provider,
      runnerMode
    }));

  if (gatewayModels.length > 0) {
    return dedupeModels(gatewayModels);
  }

  return resolveAvailableModels(provider, runnerMode, { gateway }).map((id) => ({
    id,
    provider,
    runnerMode
  }));
}

function matchesProvider(model: AgentDialogGatewayModel, provider: ProviderName, runnerMode: RunnerMode): boolean {
  if (model.provider && model.provider !== provider) {
    return false;
  }
  if (model.runnerMode && model.runnerMode !== runnerMode) {
    return false;
  }
  return true;
}

function dedupeModels(models: ProviderModel[]): ProviderModel[] {
  const seen = new Set<string>();
  const result: ProviderModel[] = [];
  for (const model of models) {
    if (seen.has(model.id)) {
      continue;
    }
    seen.add(model.id);
    result.push(model);
  }
  return result;
}

function providerStatus(provider: ProviderName, gateway?: AgentDialogGatewayConfig) {
  if (provider === "fake") {
    return { installed: true, authenticated: true, enabled: true, statusMessage: null };
  }
  if (gateway?.enabled) {
    if (!gateway.baseUrl) {
      return { installed: true, authenticated: false, enabled: false, statusMessage: "LLM gateway base URL is not configured" };
    }
    if (provider === "claude") {
      const authenticated = Boolean(gateway.anthropicAuthToken ?? gateway.apiKey);
      return {
        installed: true,
        authenticated,
        enabled: authenticated,
        statusMessage: authenticated ? null : "Anthropic gateway token is not configured"
      };
    }
    const authenticated = Boolean(gateway.apiKey);
    return {
      installed: true,
      authenticated,
      enabled: authenticated,
      statusMessage: authenticated ? null : "LLM gateway API key is not configured"
    };
  }
  return { installed: true, authenticated: true, enabled: true, statusMessage: null };
}
```

- [ ] **Step 4: Run provider catalog tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- provider-catalog
```

Expected: PASS.

---

### Task 2: Agent-dialog provider route

**Files:**
- Create: `apps/agent-dialog/src/routes/provider-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Test: `apps/agent-dialog/tests/provider-routes.test.ts`

- [ ] **Step 1: Write failing route tests**

Create `apps/agent-dialog/tests/provider-routes.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("provider routes", () => {
  it("returns provider catalog", async () => {
    const app = await buildServer({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [
          { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" }
        ]
      }
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/providers"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      providers: [
        {
          id: "codex",
          models: [{ id: "gpt-5.5", label: "GPT-5.5" }]
        },
        { id: "claude" },
        { id: "fake" }
      ]
    });
    await app.close();
  });
});
```

- [ ] **Step 2: Run route tests and confirm failure**

Run:

```bash
pnpm --dir apps/agent-dialog test -- provider-routes
```

Expected: FAIL with 404 for `/v1/providers`.

- [ ] **Step 3: Implement provider route**

Create `apps/agent-dialog/src/routes/provider-routes.ts`:

```ts
import type { FastifyInstance } from "fastify";
import type { AgentDialogGatewayConfig } from "../config";
import { buildProviderCatalog } from "../providers/provider-catalog";

export interface ProviderRouteOptions {
  gateway?: AgentDialogGatewayConfig;
}

export async function registerProviderRoutes(app: FastifyInstance, options: ProviderRouteOptions = {}) {
  app.get("/v1/providers", async () => buildProviderCatalog({ gateway: options.gateway }));
}
```

Modify `apps/agent-dialog/src/server.ts`:

```ts
import type { AgentDialogGatewayConfig } from "./config";
import cors from "@fastify/cors";
import Fastify from "fastify";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerProviderRoutes } from "./routes/provider-routes";
import { registerSessionRoutes } from "./routes/session-routes";
import { SessionSupervisor } from "./sessions/session-supervisor";

export interface BuildServerOptions {
  token?: string;
  supervisor?: SessionSupervisor;
  gateway?: AgentDialogGatewayConfig;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: true
  });
  const supervisor = options.supervisor ?? new SessionSupervisor({
    gateway: options.gateway
  });

  await app.register(cors, {
    origin: true
  });
  await registerHealthRoutes(app);
  await registerProviderRoutes(app, {
    gateway: options.gateway
  });
  await registerSessionRoutes(app, {
    supervisor,
    token: options.token,
    gateway: options.gateway
  });

  return app;
}
```

- [ ] **Step 4: Run agent-dialog route tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- provider-routes
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

---

### Task 3: Web catalog client and hook

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/hooks/use-agent-provider-catalog.ts`
- Test: `apps/web/src/lib/api/agent-dialog-client.test.ts` if existing pattern supports API tests; otherwise cover through component tests in Task 4.

- [ ] **Step 1: Add web API types and client**

Modify `apps/web/src/lib/api/agent-dialog-client.ts` by adding:

```ts
export interface ProviderModel {
  id: string
  label?: string
  provider: "codex" | "claude" | "fake" | string
  runnerMode: string
}

export interface ProviderCapabilities {
  approval: boolean
  interrupt: boolean
  thinking: boolean
  dynamicModel: boolean
  slashCommands: boolean
  attachments: boolean
}

export interface ProviderCatalogItem {
  id: "codex" | "claude" | "fake" | string
  displayName: string
  defaultRunnerMode: string
  installed: boolean
  authenticated: boolean
  enabled: boolean
  defaultModel: string
  models: ProviderModel[]
  capabilities: ProviderCapabilities
  statusMessage?: string | null
}

export interface ProviderCatalog {
  providers: ProviderCatalogItem[]
}

export async function listProviders(input: {
  agentDialogBaseUrl: string
  accessToken?: string
}): Promise<ProviderCatalog> {
  const response = await fetch(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/providers`, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `provider catalog 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<ProviderCatalog>
}
```

- [ ] **Step 2: Add catalog hook**

Create `apps/web/src/hooks/use-agent-provider-catalog.ts`:

```ts
import { useQuery } from "@tanstack/react-query"
import { listProviders } from "@/lib/api/agent-dialog-client"

export function useAgentProviderCatalog(input: {
  agentDialogBaseUrl?: string
  accessToken?: string
}) {
  return useQuery({
    queryKey: ["agent-provider-catalog", input.agentDialogBaseUrl, input.accessToken ?? "none"],
    queryFn: () =>
      listProviders({
        agentDialogBaseUrl: input.agentDialogBaseUrl!,
        accessToken: input.accessToken,
      }),
    enabled: !!input.agentDialogBaseUrl,
    retry: false,
  })
}
```

- [ ] **Step 3: Run web typecheck**

Run:

```bash
pnpm --dir apps/web typecheck
```

Expected: PASS.

---

### Task 4: Web capability consumption

**Files:**
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx` if capability needs to be passed from page level.
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [ ] **Step 1: Write failing component test for disabled thinking**

Modify `apps/web/src/components/chat/agent-dialog-panel.test.tsx` with a test that renders the panel with provider capabilities where `thinking=false`, then asserts the thinking toggle is disabled or hidden according to existing component shape.

Use the existing test setup in the same file. The expected behavior for this plan is:

```ts
expect(screen.queryByLabelText("思考模式")).toBeDisabled()
```

If the component exposes only a title instead of label, use the existing accessible query pattern from current tests.

- [ ] **Step 2: Run component test and confirm failure**

Run:

```bash
pnpm --dir apps/web test -- agent-dialog-panel
```

Expected: FAIL because catalog capability is not consumed yet.

- [ ] **Step 3: Wire provider capability into chat panel**

Implementation rule:

1. `project-workspace-page.tsx` calls `useAgentProviderCatalog` after session is ready.
2. It finds the current session provider by `sessionQuery.data.session.provider`.
3. It passes `providerCapabilities` into `AgentDialogPanel`.
4. `AgentDialogPanel` uses:
   - `capabilities.thinking === false` to disable thinking toggle.
   - `capabilities.interrupt === false` to hide or disable stop.
   - `capabilities.approval === false` to hide approval controls.
   - `capabilities.attachments === false` to keep upload entry hidden.

Do not remove existing session snapshot behavior; catalog is additive.

- [ ] **Step 4: Run web tests**

Run:

```bash
pnpm --dir apps/web test -- agent-dialog-panel
pnpm --dir apps/web typecheck
```

Expected: PASS.

---

### Task 5: Project provider selection fallback

**Files:**
- Modify: `apps/web/src/pages/project-management-page.tsx`
- Test: `apps/web/src/pages/project-management-page.test.tsx`

- [ ] **Step 1: Write failing fallback test**

Add a test that simulates provider catalog unavailable and asserts the page still shows `Codex` and `Claude` static options.

Expected assertion:

```ts
expect(screen.getByText("Codex")).toBeInTheDocument()
expect(screen.getByText("Claude")).toBeInTheDocument()
```

- [ ] **Step 2: Add provider catalog optional use**

Implementation rule:

1. If an app-level agent-dialog base URL is not known before session, keep static options.
2. If catalog is available, disable providers where `enabled=false`.
3. If catalog fails, do not block project creation.

This task is intentionally conservative because provider catalog is most accurate after sandbox/session exists.

- [ ] **Step 3: Run page tests**

Run:

```bash
pnpm --dir apps/web test -- project-management-page
pnpm --dir apps/web typecheck
```

Expected: PASS.

---

### Task 6: Protocol and module docs

**Files:**
- Create: `docs/protocols/provider-capability.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/modules/agent-dialog/ARCHITECTURE.md`
- Modify: `docs/modules/agent-dialog/FLOWS.md`
- Modify: `docs/modules/agent-dialog/TASKS.md`
- Modify: `README.md`

- [ ] **Step 1: Add provider capability protocol**

Create `docs/protocols/provider-capability.md`:

```md
# Provider Capability Protocol

## 作用

`Provider Capability` 描述 `agent-dialog` 当前可用 provider 的安装状态、认证状态、模型目录和运行期能力，供 Web 控件显隐、模型选择和错误提示使用。

## Endpoint

`GET /v1/providers`

## Response

\`\`\`json
{
  "providers": [
    {
      "id": "codex",
      "displayName": "Codex",
      "defaultRunnerMode": "codex_app_server",
      "installed": true,
      "authenticated": true,
      "enabled": true,
      "defaultModel": "gpt-5.5",
      "models": [
        {
          "id": "gpt-5.5",
          "label": "GPT-5.5",
          "provider": "codex",
          "runnerMode": "codex_app_server"
        }
      ],
      "capabilities": {
        "approval": true,
        "interrupt": true,
        "thinking": true,
        "dynamicModel": true,
        "slashCommands": false,
        "attachments": false
      },
      "statusMessage": null
    }
  ]
}
\`\`\`

## 安全边界

- 响应禁止包含 API key、token、auth 文件路径中的敏感内容。
- 单个 provider 不可用时返回 `enabled=false`，接口整体仍返回 200。
- catalog 是运行期事实，不替代 control-plane 的项目和 sandbox 生命周期状态。
```

- [ ] **Step 2: Register docs**

Update:

1. `docs/protocols/README.md` 当前协议表增加 `Provider Capability`。
2. `docs/modules/agent-dialog/ARCHITECTURE.md` HTTP surface 增加 `GET /v1/providers`。
3. `docs/modules/agent-dialog/FLOWS.md` 增加 “Provider catalog 查询” 流程。
4. `docs/modules/agent-dialog/TASKS.md` 增加本任务行。
5. `README.md` 当前内容增加 `docs/protocols/provider-capability.md`。

- [ ] **Step 3: Run doc checks**

Run:

```bash
git diff --check -- README.md docs/protocols docs/modules/agent-dialog docs/superpowers/plans/2026-05-11-agent-dialog-provider-catalog-plan.md
```

Expected: no output.

---

### Task 7: Full verification

**Files:**
- All files changed by Tasks 1-6.

- [ ] **Step 1: Run agent-dialog verification**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

- [ ] **Step 2: Run web verification**

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web build
```

Expected: PASS.

- [ ] **Step 3: Run final diff checks**

Run:

```bash
git diff --check -- apps/agent-dialog apps/web README.md docs/protocols docs/modules/agent-dialog docs/superpowers/plans/2026-05-11-agent-dialog-provider-catalog-plan.md
```

Expected: no output.

---

## Self-review

- Spec coverage: covers `GET /v1/providers`, provider status, models, capabilities, Web consumption, docs, and sensitive data boundary.
- Scope: intentionally excludes provider login, new providers, tool-level detection, upload implementation, and control-plane proxying.
- Type consistency: provider ids remain `codex | claude | fake`; runner modes remain `codex_app_server | claude_sdk | fake`; model item fields match gateway model fields.
- Testing: starts with failing service and route tests, then Web behavior tests, then full module verification.

