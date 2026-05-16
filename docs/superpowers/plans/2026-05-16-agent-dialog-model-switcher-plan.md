# Agent Dialog Model Switcher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 Coze Code 风格的底部模型切换器，让 `agent-dialog` session 始终有明确当前模型，并让 Web 以结构化模型选项展示和切换网关模型。

**Architecture:** `agent-dialog` 继续作为 sandbox 内运行时事实来源，负责从 gateway/provider registry 产出 `availableModelOptions`、持久化到 session record，并校验 `PUT /model`。Web 优先消费结构化模型选项，底部 composer toolbar 负责展示和切换；旧的 `availableModels: string[]` 保留兼容历史 transcript 与 reducer。

**Tech Stack:** TypeScript, Fastify, Vitest, React 19, Vite, shadcn/ui primitives, lucide-react, Sonner toast。

---

## File Structure

- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`
  - 新增可复用 `ProviderModelOption` 类型和 `resolveAvailableModelOptions()`，保留 `resolveAvailableModels()` 作为兼容 wrapper。
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
  - `DialogProcessView` 增加 `availableModelOptions`。
  - `setModel()` 校验模型是否在目录内，并在 status payload 带回结构化选项。
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
  - `SessionRecordInput` / `SessionRecord` 增加可选 `availableModelOptions`，兼容旧 session。
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
  - 创建/恢复 session 时同时写入 `availableModels` 和 `availableModelOptions`。
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
  - `toSessionResponse()` 输出 `availableModelOptions`。
- Modify: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
  - 覆盖模型目录内切换、目录外拒绝、status payload。
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`
  - 覆盖 create session 返回结构化模型、`PUT /model` 拒绝目录外模型。
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - `AgentDialogSessionView` 增加 `availableModelOptions`，复用现有 `ProviderModel`。
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
  - `StatusPayload` 增加 `availableModelOptions`。
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
  - `SessionRuntimeState` 增加 `availableModelOptions`，connected/status 合并新字段。
- Create: `apps/web/src/components/chat/model-options.ts`
  - 归一化 session、runtime、fallback 模型为统一 `ModelOptionView[]`。
- Create: `apps/web/src/components/chat/model-selector-button.tsx`
  - Coze Code 风格底部模型按钮和紧凑弹出列表。
- Modify: `apps/web/src/components/chat/message-input-toolbar.tsx`
  - 接收 `modelSelector` slot，放在 `技能` 按钮之后。
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - 移除 slash 菜单里的模型 selector，接入 `ModelSelectorButton`。
- Modify: `apps/web/tests/lib/agent-events/event-reducer.test.ts`
  - 覆盖 `availableModelOptions` 恢复和 status 更新。
- Modify: `apps/web/tests/components/chat/agent-dialog-panel.test.tsx`
  - 覆盖底部模型按钮、无 `自动`、成功/失败切换。
- Modify: `docs/protocols/session-runtime.md`
  - 记录 `availableModelOptions` 与“下一条消息生效”语义。
- Modify: `docs/modules/agent-dialog/FLOWS.md`
  - 更新模型切换流程。
- Modify: `docs/modules/web/FLOWS.md`
  - 更新 Web 模型切换流程。
- Modify: `README.md`
  - 登记本实施计划。

---

## Task 1: Agent Dialog 模型选项来源

**Files:**
- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`
- Test: `apps/agent-dialog/tests/provider-catalog.test.ts`

- [ ] **Step 1: Write failing tests for structured model options**

Add this test to `apps/agent-dialog/tests/provider-catalog.test.ts`:

```ts
it("deduplicates structured gateway model options while preserving labels", () => {
  const catalog = buildProviderCatalog({
    gateway: {
      enabled: true,
      baseUrl: "http://gateway.local",
      apiKey: "secret",
      timeoutMs: 60000,
      anthropicAuthToken: undefined,
      defaultModel: undefined,
      models: [
        { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
        { id: "glm-5.1", label: "GLM 5.1 Duplicate", provider: "codex", runnerMode: "codex_app_server" },
        { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
        { id: "sonnet", label: "Claude Sonnet", provider: "claude", runnerMode: "claude_sdk" }
      ]
    }
  });

  expect(catalog.providers.find((provider) => provider.id === "codex")?.models).toEqual([
    { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
    { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" }
  ]);
});
```

- [ ] **Step 2: Run the test to verify it currently passes or exposes current behavior**

Run:

```bash
cd apps/agent-dialog
pnpm test tests/provider-catalog.test.ts
```

Expected: the existing catalog behavior should already satisfy this test. If it fails, fix only `provider-catalog.ts` dedupe behavior before continuing.

- [ ] **Step 3: Add shared structured resolver**

Modify `apps/agent-dialog/src/providers/provider-registry.ts` to add:

```ts
export interface ProviderModelOption {
  id: string;
  label?: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
}

export function resolveAvailableModelOptions(
  provider: ProviderName,
  runnerMode: RunnerMode,
  options: ProviderRegistryOptions = {}
): ProviderModelOption[] {
  const configured = resolveConfiguredModelOptions(provider, runnerMode, options.gateway);
  if (configured.length > 0) {
    return configured;
  }
  return (DEFAULT_MODELS[provider] ?? ["default"]).map((id) => ({
    id,
    provider,
    runnerMode
  }));
}
```

Then change `resolveAvailableModels()` to:

```ts
export function resolveAvailableModels(
  provider: ProviderName,
  runnerMode: RunnerMode,
  options: ProviderRegistryOptions = {}
): string[] {
  return resolveAvailableModelOptions(provider, runnerMode, options).map((model) => model.id);
}
```

Add this helper below `resolveAvailableModels()`:

```ts
function resolveConfiguredModelOptions(
  provider: ProviderName,
  runnerMode: RunnerMode,
  gateway?: AgentDialogGatewayConfig
): ProviderModelOption[] {
  if (!gateway || gateway.models.length === 0) {
    return [];
  }

  const result: ProviderModelOption[] = [];
  const seen = new Set<string>();
  for (const model of gateway.models) {
    if (model.provider && model.provider !== provider) {
      continue;
    }
    if (model.runnerMode && model.runnerMode !== runnerMode) {
      continue;
    }
    const id = model.id.trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push({
      id,
      ...(model.label ? { label: model.label } : {}),
      provider,
      runnerMode
    });
  }
  return result;
}
```

Delete the old `resolveConfiguredModels()` helper after `resolveAvailableModels()` delegates to `resolveAvailableModelOptions()`.

- [ ] **Step 4: Run provider tests**

Run:

```bash
cd apps/agent-dialog
pnpm test tests/provider-catalog.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add apps/agent-dialog/src/providers/provider-registry.ts apps/agent-dialog/tests/provider-catalog.test.ts
git commit -m "feat(agent-dialog): resolve structured model options"
```

---

## Task 2: Agent Dialog session snapshot and model validation

**Files:**
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Write failing DialogProcess tests**

Add this test after `"persists model updates and emits status with latest model"` in `apps/agent-dialog/tests/sessions/dialog-process.test.ts`:

```ts
it("rejects models outside the session model catalog", () => {
  const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-model-catalog-"));
  const stateRoot = join(sandboxDir, ".agent-state");
  const workspacePath = join(sandboxDir, "project");
  const provider: ProviderAdapter = {
    name: "fake",
    runnerMode: "fake",
    async *run() {
      return;
    }
  };

  const process = new DialogProcess(
    {
      agentDialogSessionId: "adlg_model_catalog",
      projectId: "project_model_catalog",
      agentSessionId: "as_model_catalog",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      availableModels: ["glm-5.1", "kimi-k2.6"],
      availableModelOptions: [
        { id: "glm-5.1", label: "GLM 5.1", provider: "fake", runnerMode: "fake" },
        { id: "kimi-k2.6", label: "Kimi K2.6", provider: "fake", runnerMode: "fake" }
      ],
      gateway: { enabled: false, source: "none" }
    },
    provider,
    {
      model: "glm-5.1",
      permissionMode: "acceptEdits",
      thinkingEnabled: true
    }
  );

  expect(() => process.setModel("unknown-model")).toThrow("MODEL_NOT_AVAILABLE");
  expect(process.snapshot().defaults.model).toBe("glm-5.1");

  rmSync(sandboxDir, { recursive: true, force: true });
});
```

Update the existing `"persists model updates and emits status with latest model"` process constructor to include:

```ts
availableModelOptions: [{ id: "default", provider: "fake", runnerMode: "fake" }],
```

Then extend its status assertion:

```ts
expect(statusEvents[0]?.payload).toMatchObject({
  model: "gpt-5.4",
  processState: "idle",
  availableModels: ["default"],
  availableModelOptions: [{ id: "default", provider: "fake", runnerMode: "fake" }]
});
```

- [ ] **Step 2: Write failing session route tests**

In `apps/agent-dialog/tests/session-routes.test.ts`, update `"creates a session and accepts a message"` after `availableModels` assertion:

```ts
expect(created.availableModelOptions).toEqual(
  expect.arrayContaining([
    expect.objectContaining({
      id: "default",
      provider: "fake",
      runnerMode: "fake"
    })
  ])
);
```

Add this after the successful model update assertion:

```ts
const invalidModelResponse = await app.inject({
  method: "PUT",
  url: `/v1/sessions/${created.agentDialogSessionId}/model`,
  payload: {
    model: "missing-model"
  }
});
expect(invalidModelResponse.statusCode).toBe(400);
expect(invalidModelResponse.json()).toMatchObject({
  error: {
    code: "MODEL_NOT_AVAILABLE",
    message: "MODEL_NOT_AVAILABLE"
  }
});
```

- [ ] **Step 3: Run failing tests**

Run:

```bash
cd apps/agent-dialog
pnpm test tests/sessions/dialog-process.test.ts tests/session-routes.test.ts
```

Expected: FAIL because `availableModelOptions` is not part of session records and `setModel()` does not validate catalog membership yet.

- [ ] **Step 4: Extend runtime state types**

Modify `apps/agent-dialog/src/sessions/runtime-state-store.ts`:

```ts
import type { ProviderModelOption } from "../providers/provider-registry";
```

Extend `SessionRecordInput`:

```ts
  availableModels: string[];
  availableModelOptions?: ProviderModelOption[];
```

No migration file is needed because session JSON is read defensively and this field is optional.

- [ ] **Step 5: Extend DialogProcess view and status payload**

Modify `apps/agent-dialog/src/sessions/dialog-process.ts` import section:

```ts
import type { ProviderModelOption } from "../providers/provider-registry";
```

Extend `DialogProcessView`:

```ts
  availableModels: string[];
  availableModelOptions: ProviderModelOption[];
```

Update `setModel()`:

```ts
  setModel(model: string): { model: string } {
    const nextModel = model.trim();
    if (nextModel.length === 0) {
      throw new Error("MODEL_REQUIRED");
    }
    if (this.view.availableModels.length > 0 && !this.view.availableModels.includes(nextModel)) {
      throw new Error("MODEL_NOT_AVAILABLE");
    }
    if (this.defaults.model !== nextModel) {
      this.defaults.model = nextModel;
      this.stateStore.persistRuntimeDefaults(this.defaults);
      this.stateStore.persistSession(this.toSessionRecord());
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "status",
          payload: {
            model: this.defaults.model,
            processState: this.processState,
            availableModels: this.view.availableModels,
            availableModelOptions: this.view.availableModelOptions
          }
        })
      );
    }
    return {
      model: this.defaults.model
    };
  }
```

- [ ] **Step 6: Extend SessionSupervisor create/restore**

Modify `apps/agent-dialog/src/sessions/session-supervisor.ts` imports:

```ts
import { resolveAvailableModelOptions, resolveAvailableModels, resolveProvider } from "../providers/provider-registry";
```

In `createSession()` compute options:

```ts
    const availableModelOptions = resolveAvailableModelOptions(input.provider, input.runnerMode, {
      gateway: this.options.gateway
    });
    const availableModels = availableModelOptions.map((model) => model.id);
```

Pass into `DialogProcess` view:

```ts
        availableModels,
        availableModelOptions,
```

In `restoreSession()`, before constructing `DialogProcess`, compute:

```ts
    const fallbackModelOptions = resolveAvailableModelOptions(stored.provider as ProviderName, stored.runnerMode as RunnerMode, {
      gateway: this.options.gateway
    });
    const restoredAvailableModels =
      Array.isArray(stored.availableModels) && stored.availableModels.length > 0
        ? stored.availableModels
        : fallbackModelOptions.map((model) => model.id);
    const restoredAvailableModelOptions =
      Array.isArray(stored.availableModelOptions) && stored.availableModelOptions.length > 0
        ? stored.availableModelOptions
        : restoredAvailableModels.map((id) => {
            const configured = fallbackModelOptions.find((model) => model.id === id);
            return configured ?? {
              id,
              provider: stored.provider as ProviderName,
              runnerMode: stored.runnerMode as RunnerMode
            };
          });
```

Then pass:

```ts
        availableModels: restoredAvailableModels,
        availableModelOptions: restoredAvailableModelOptions,
```

- [ ] **Step 7: Extend session response**

Modify `toSessionResponse()` in `apps/agent-dialog/src/routes/session-routes.ts` snapshot type:

```ts
    availableModels?: string[];
    availableModelOptions?: Array<{
      id: string;
      label?: string;
      provider?: string;
      runnerMode?: string;
    }>;
```

Return field:

```ts
    availableModelOptions: Array.isArray(snapshot.availableModelOptions) ? snapshot.availableModelOptions : [],
```

- [ ] **Step 8: Improve model route error status**

In `apps/agent-dialog/src/routes/session-routes.ts`, update the `PUT /v1/sessions/:sessionId/model` catch block so `MODEL_NOT_AVAILABLE` returns 400 and `SESSION_NOT_FOUND` returns 404:

```ts
    } catch (error) {
      const message = error instanceof Error ? error.message : "set model failed";
      const statusCode = message === "SESSION_NOT_FOUND" ? 404 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
```

- [ ] **Step 9: Run agent-dialog tests**

Run:

```bash
cd apps/agent-dialog
pnpm test tests/sessions/dialog-process.test.ts tests/session-routes.test.ts
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit Task 2**

```bash
git add apps/agent-dialog/src/providers/provider-registry.ts apps/agent-dialog/src/sessions/runtime-state-store.ts apps/agent-dialog/src/sessions/session-supervisor.ts apps/agent-dialog/src/sessions/dialog-process.ts apps/agent-dialog/src/routes/session-routes.ts apps/agent-dialog/tests/sessions/dialog-process.test.ts apps/agent-dialog/tests/session-routes.test.ts
git commit -m "feat(agent-dialog): expose session model options"
```

---

## Task 3: Web runtime state and model option normalization

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Create: `apps/web/src/components/chat/model-options.ts`
- Test: `apps/web/tests/lib/agent-events/event-reducer.test.ts`

- [ ] **Step 1: Write failing reducer tests**

Add this test to `apps/web/tests/lib/agent-events/event-reducer.test.ts`:

```ts
it("restores structured model options from connected snapshot", () => {
  const state = reduceAgentEvent(initialSessionRuntimeState, {
    seq: 1,
    sessionId: "adlg_models",
    type: "connected",
    timestamp: "2026-05-16T00:00:00.000Z",
    payload: {
      snapshot: {
        processState: "idle",
        defaults: {
          model: "glm-5.1",
          permissionMode: "acceptEdits"
        },
        availableModels: ["glm-5.1", "kimi-k2.6"],
        availableModelOptions: [
          { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" }
        ]
      }
    }
  });

  expect(state.model).toBe("glm-5.1");
  expect(state.availableModels).toEqual(["glm-5.1", "kimi-k2.6"]);
  expect(state.availableModelOptions).toEqual([
    { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
    { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" }
  ]);
});
```

Add this status test:

```ts
it("updates structured model options from status events", () => {
  const state = reduceAgentEvent(
    {
      ...initialSessionRuntimeState,
      model: "glm-5.1",
      availableModels: ["glm-5.1"],
      availableModelOptions: [{ id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" }]
    },
    {
      seq: 2,
      sessionId: "adlg_models",
      type: "status",
      timestamp: "2026-05-16T00:00:01.000Z",
      payload: {
        model: "kimi-k2.6",
        availableModels: ["glm-5.1", "kimi-k2.6"],
        availableModelOptions: [
          { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" }
        ]
      }
    }
  );

  expect(state.model).toBe("kimi-k2.6");
  expect(state.availableModelOptions.map((model) => model.label)).toEqual(["GLM 5.1", "Kimi K2.6"]);
});
```

- [ ] **Step 2: Run reducer tests to verify failure**

Run:

```bash
cd apps/web
pnpm test tests/lib/agent-events/event-reducer.test.ts
```

Expected: FAIL because `availableModelOptions` is not in runtime state yet.

- [ ] **Step 3: Add shared Web model option type**

Modify `apps/web/src/lib/api/agent-dialog-client.ts` by adding `availableModelOptions` immediately after `availableModels` in `AgentDialogSessionView`:

```ts
  availableModels: string[]
  availableModelOptions?: ProviderModel[]
```

Modify `apps/web/src/lib/agent-events/event-types.ts`:

```ts
export interface RuntimeModelOption {
  id: string
  label?: string
  provider?: string
  runnerMode?: string
}
```

Then extend `StatusPayload`:

```ts
  availableModels?: string[]
  availableModelOptions?: RuntimeModelOption[]
```

- [ ] **Step 4: Extend reducer state**

Modify `apps/web/src/lib/agent-events/event-reducer.ts` imports:

```ts
  type RuntimeModelOption,
```

Extend `SessionRuntimeState`:

```ts
  availableModels: string[]
  availableModelOptions: RuntimeModelOption[]
```

Extend `initialSessionRuntimeState`:

```ts
  availableModels: [],
  availableModelOptions: [],
```

In connected/session.state branch, add:

```ts
      const availableModelOptions = arrayOfModelOptions(snapshot?.availableModelOptions) ?? next.availableModelOptions
```

Then return:

```ts
        availableModels,
        availableModelOptions,
```

In `mergeStatus()`, add:

```ts
    availableModelOptions: payload.availableModelOptions ?? state.availableModelOptions,
```

Add helper near `arrayOfStrings()`:

```ts
function arrayOfModelOptions(value: unknown): RuntimeModelOption[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const result = value
    .map((item) => toRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item.id === "string"))
    .map((item) => ({
      id: String(item.id),
      ...(typeof item.label === "string" ? { label: item.label } : {}),
      ...(typeof item.provider === "string" ? { provider: item.provider } : {}),
      ...(typeof item.runnerMode === "string" ? { runnerMode: item.runnerMode } : {})
    }));
  return result.length > 0 ? result : [];
}
```

- [ ] **Step 5: Create model option normalizer**

Create `apps/web/src/components/chat/model-options.ts`:

```ts
import type { ProviderModel } from "@/lib/api/agent-dialog-client"
import type { RuntimeModelOption } from "@/lib/agent-events/event-types"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"

export interface ModelOptionView {
  id: string
  label: string
  detail?: string
}

interface BuildModelOptionsInput {
  sessionView?: ProjectSessionView
  runtimeState: Pick<SessionRuntimeState, "model" | "availableModels" | "availableModelOptions">
}

export function buildModelOptions({ sessionView, runtimeState }: BuildModelOptionsInput): ModelOptionView[] {
  const structured = normalizeStructuredOptions(runtimeState.availableModelOptions)
  const fromSession = normalizeStructuredOptions(sessionAvailableModelOptions(sessionView))
  const fromStrings = normalizeStringOptions(runtimeState.availableModels)
  const fallback = normalizeStringOptions(fallbackModelIds(sessionView))
  const options = firstNonEmpty([structured, fromSession, fromStrings, fallback])
  const currentModel = runtimeState.model ?? sessionView?.runtimeDefaults.model
  if (currentModel && !options.some((model) => model.id === currentModel)) {
    return [{ id: currentModel, label: currentModel }, ...options]
  }
  return options
}

export function modelDisplayName(options: ModelOptionView[], modelId: string): string {
  return options.find((model) => model.id === modelId)?.label ?? modelId
}

function sessionAvailableModelOptions(sessionView?: ProjectSessionView): ProviderModel[] {
  const session = sessionView?.session as unknown as { availableModelOptions?: ProviderModel[] }
  return Array.isArray(session?.availableModelOptions) ? session.availableModelOptions : []
}

function normalizeStructuredOptions(options: RuntimeModelOption[] | ProviderModel[] | undefined): ModelOptionView[] {
  if (!Array.isArray(options)) {
    return []
  }
  return dedupe(
    options
      .filter((model) => typeof model.id === "string" && model.id.trim().length > 0)
      .map((model) => ({
        id: model.id.trim(),
        label: model.label?.trim() || model.id.trim(),
        ...(model.label && model.label !== model.id ? { detail: model.id } : {})
      }))
  )
}

function normalizeStringOptions(options: string[] | undefined): ModelOptionView[] {
  if (!Array.isArray(options)) {
    return []
  }
  return dedupe(
    options
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .map((id) => ({ id, label: id }))
  )
}

function fallbackModelIds(sessionView?: ProjectSessionView): string[] {
  if (sessionView?.project.provider === "claude") {
    return ["default", "sonnet", "opus"]
  }
  return ["default", "gpt-5.5", "gpt-5.4", "gpt-5.4-mini"]
}

function firstNonEmpty(groups: ModelOptionView[][]): ModelOptionView[] {
  return groups.find((group) => group.length > 0) ?? []
}

function dedupe(options: ModelOptionView[]): ModelOptionView[] {
  const seen = new Set<string>()
  const result: ModelOptionView[] = []
  for (const option of options) {
    if (seen.has(option.id)) {
      continue
    }
    seen.add(option.id)
    result.push(option)
  }
  return result
}
```

- [ ] **Step 6: Run Web reducer tests and typecheck**

Run:

```bash
cd apps/web
pnpm test tests/lib/agent-events/event-reducer.test.ts
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit Task 3**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/lib/agent-events/event-types.ts apps/web/src/lib/agent-events/event-reducer.ts apps/web/src/components/chat/model-options.ts apps/web/tests/lib/agent-events/event-reducer.test.ts
git commit -m "feat(web): normalize runtime model options"
```

---

## Task 4: Coze Code 风格底部模型按钮

**Files:**
- Create: `apps/web/src/components/chat/model-selector-button.tsx`
- Modify: `apps/web/src/components/chat/message-input-toolbar.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/web/tests/components/chat/agent-dialog-panel.test.tsx`

- [ ] **Step 1: Write failing component tests**

Replace the existing test named `"calls model API when switching model from slash menu"` in `apps/web/tests/components/chat/agent-dialog-panel.test.tsx` with:

```ts
it("calls model API when switching model from the bottom toolbar selector", async () => {
  setAgentModelMock.mockResolvedValueOnce({
    model: "kimi-k2.6",
  })

  render(
    <AgentDialogPanel
      sessionView={sessionView}
      connecting={false}
      runtimeState={{
        ...initialSessionRuntimeState,
        connectionState: "connected",
        processState: "idle",
        model: "glm-5.1",
        availableModels: ["glm-5.1", "kimi-k2.6"],
        availableModelOptions: [
          { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
        ],
      }}
    />,
  )

  fireEvent.click(screen.getByRole("button", { name: "模型：GLM 5.1" }))
  expect(screen.queryByText("自动")).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Kimi K2.6 kimi-k2.6" }))

  await waitFor(() => {
    expect(setAgentModelMock).toHaveBeenCalledWith(
      expect.objectContaining({
        agentDialogSessionId: "adlg_1",
        model: "kimi-k2.6",
      }),
    )
  })
})
```

Add a failure rollback test:

```ts
it("keeps the previous model label when model switching fails", async () => {
  setAgentModelMock.mockRejectedValueOnce(new Error("unknown provider for model missing-model"))

  render(
    <AgentDialogPanel
      sessionView={sessionView}
      connecting={false}
      runtimeState={{
        ...initialSessionRuntimeState,
        connectionState: "connected",
        processState: "running",
        model: "glm-5.1",
        availableModels: ["glm-5.1", "missing-model"],
        availableModelOptions: [
          { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
          { id: "missing-model", label: "Missing Model", provider: "codex", runnerMode: "codex_app_server" },
        ],
      }}
    />,
  )

  fireEvent.click(screen.getByRole("button", { name: "模型：GLM 5.1" }))
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Missing Model missing-model" }))

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "模型：GLM 5.1" })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run component tests to verify failure**

Run:

```bash
cd apps/web
pnpm test tests/components/chat/agent-dialog-panel.test.tsx
```

Expected: FAIL because the bottom toolbar selector does not exist yet.

- [ ] **Step 3: Create ModelSelectorButton**

Create `apps/web/src/components/chat/model-selector-button.tsx`:

```tsx
import { useState } from "react"
import { Check, ChevronDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ModelOptionView } from "./model-options"

interface ModelSelectorButtonProps {
  value: string
  label: string
  options: ModelOptionView[]
  disabled?: boolean
  loading?: boolean
  onChange: (value: string) => void
}

export function ModelSelectorButton({
  value,
  label,
  options,
  disabled,
  loading,
  onChange,
}: ModelSelectorButtonProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 max-w-[12rem] gap-1.5 overflow-hidden px-3"
        aria-label={`模型：${label}`}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="truncate">{label}</span>
        {loading ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <ChevronDown className="size-3.5 shrink-0" />}
      </Button>
      {open ? (
        <div
          className="absolute bottom-full left-0 z-40 mb-2 max-h-72 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-lg"
          role="menu"
        >
          {options.map((option) => {
            const selected = option.id === value
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent",
                  selected ? "bg-accent text-accent-foreground" : "text-popover-foreground",
                )}
                onClick={() => {
                  setOpen(false)
                  onChange(option.id)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{option.label}</span>
                  {option.detail ? <span className="block truncate text-xs text-muted-foreground">{option.detail}</span> : null}
                </span>
                {selected ? <Check className="size-4 shrink-0" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 4: Add toolbar slot**

Modify `apps/web/src/components/chat/message-input-toolbar.tsx`:

```tsx
import type { ReactNode } from "react"
```

Extend props:

```ts
  modelSelector?: ReactNode
```

Destructure:

```ts
  modelSelector,
```

Render after the skills button:

```tsx
        {modelSelector}
```

- [ ] **Step 5: Wire AgentDialogPanel**

Modify imports in `apps/web/src/components/chat/agent-dialog-panel.tsx`:

```tsx
import { buildModelOptions, modelDisplayName } from "@/components/chat/model-options"
import { ModelSelectorButton } from "@/components/chat/model-selector-button"
```

Replace:

```ts
  const modelOptions = getModelOptions(sessionView, runtimeState.availableModels)
```

with:

```ts
  const modelOptions = buildModelOptions({ sessionView, runtimeState })
  const modelLabel = modelDisplayName(modelOptions, modelValue)
```

Update success toast:

```ts
      setSelectedModelOverride(updated.model)
      toast.success(`已切换模型：${modelDisplayName(modelOptions, updated.model)}，下一条消息生效`)
```

Pass toolbar slot:

```tsx
              modelSelector={
                <ModelSelectorButton
                  value={modelValue}
                  label={modelLabel}
                  options={modelOptions}
                  disabled={updatingModel || !supportsDynamicModel}
                  loading={updatingModel}
                  onChange={(value) => void onModelChange(value)}
                />
              }
```

Remove the model `<Select>` block from the slash menu so the menu only contains permission mode and slash commands.

Delete `modelFallback()` and `getModelOptions()` if they are unused after the change.

- [ ] **Step 6: Run component tests**

Run:

```bash
cd apps/web
pnpm test tests/components/chat/agent-dialog-panel.test.tsx
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit Task 4**

```bash
git add apps/web/src/components/chat/model-selector-button.tsx apps/web/src/components/chat/model-options.ts apps/web/src/components/chat/message-input-toolbar.tsx apps/web/src/components/chat/agent-dialog-panel.tsx apps/web/tests/components/chat/agent-dialog-panel.test.tsx
git commit -m "feat(web): add bottom model selector"
```

---

## Task 5: Protocol docs and final verification

**Files:**
- Modify: `docs/protocols/session-runtime.md`
- Modify: `docs/modules/agent-dialog/FLOWS.md`
- Modify: `docs/modules/web/FLOWS.md`
- Modify: `README.md`

- [ ] **Step 1: Update session runtime protocol**

Add this section to `docs/protocols/session-runtime.md` after the agent-dialog direct API list:

````md
## 模型目录与切换

`agent-dialog` session snapshot 保留 `availableModels: string[]`，并新增 `availableModelOptions`：

```json
{
  "availableModels": ["glm-5.1", "kimi-k2.6"],
  "availableModelOptions": [
    { "id": "glm-5.1", "label": "GLM 5.1", "provider": "codex", "runnerMode": "codex_app_server" },
    { "id": "kimi-k2.6", "label": "Kimi K2.6", "provider": "codex", "runnerMode": "codex_app_server" }
  ]
}
```

Web 调用 `PUT /v1/sessions/:sessionId/model` 切换当前 session defaults。运行中允许切换，但只影响下一条消息；当前已启动或已排队时已合并 effective config 的 run 不会被改写。
````

- [ ] **Step 2: Update agent-dialog flow docs**

In `docs/modules/agent-dialog/FLOWS.md`, replace the “切换默认模型” steps with:

```md
1. route 校验 `model` 为非空字符串。
2. `SessionSupervisor.requireProcess` 找到目标 `DialogProcess`。
3. `DialogProcess.setModel` 校验模型在当前 session `availableModels` 内；历史 session 没有目录时允许非空模型。
4. `DialogProcess.setModel` 更新 runtime defaults，并持久化 `runtime-defaults.json` 与 `session.json`。
5. 返回当前 `model`。
6. process 发出 `status` 事件，payload 包含 `model`、`availableModels` 和 `availableModelOptions`。
7. 如果当前已有 run 在执行，切换只影响后续消息，不中断当前 run。
```

- [ ] **Step 3: Update Web flow docs**

In `docs/modules/web/FLOWS.md`, replace the “切换默认模型” steps with:

```md
1. `AgentDialogPanel` 从 runtime state 和 session view 归一化 `ModelOptionView[]`。
2. `MessageInputToolbar` 在底部工具栏渲染 `ModelSelectorButton`，按钮展示 `label || id`。
3. 用户点击模型按钮后，在紧凑弹层里选择具体模型；列表不展示“自动”。
4. `AgentDialogPanel` 更新本地 model override，保证 UI 立即反馈。
5. 调用 `setAgentModel`，请求 `PUT /v1/sessions/{sessionId}/model`。
6. 请求成功后展示 `已切换模型：<label>，下一条消息生效`。
7. 请求失败则回退到旧模型，并把 `unknown provider for model` 转成“模型路由失败”。
8. 后续真实值以 `status.model` 为准。
```

- [ ] **Step 4: Update README plan index**

Add this line in `README.md` beside the other 2026-05-16 plans:

```md
- `docs/superpowers/plans/2026-05-16-agent-dialog-model-switcher-plan.md`：Agent Dialog 模型切换与展示实施计划，覆盖结构化模型目录、底部模型按钮、切换校验和协议文档更新。
```

- [ ] **Step 5: Run focused verification**

Run:

```bash
cd apps/agent-dialog
pnpm test tests/provider-catalog.test.ts tests/sessions/dialog-process.test.ts tests/session-routes.test.ts
pnpm typecheck
cd ../web
pnpm test tests/lib/agent-events/event-reducer.test.ts tests/components/chat/agent-dialog-panel.test.tsx
pnpm typecheck
```

Expected: all commands PASS.

- [ ] **Step 6: Optional local smoke with browser**

Run services:

```bash
./scripts/dev/start-agent-dialog.sh
./scripts/dev/start-control-plane.sh
./scripts/dev/start-web.sh
```

Open Chrome at:

```text
http://127.0.0.1:5173
```

Manual checks:

1. 打开项目工作台，底部 composer 显示当前模型按钮。
2. 点击按钮，弹层无 `自动` 选项。
3. 切换到另一个模型，toast 显示“下一条消息生效”。
4. 运行中切换模型不停止当前输出。
5. 发送下一条消息，provider input 使用新模型。

- [ ] **Step 7: Commit Task 5**

```bash
git add docs/protocols/session-runtime.md docs/modules/agent-dialog/FLOWS.md docs/modules/web/FLOWS.md README.md
git commit -m "docs: document model switcher runtime flow"
```

---

## Self-Review Checklist

- [x] Spec coverage: Tasks 1-2 cover structured model catalog, default/current model, `PUT /model` validation, status payload, and historical compatibility.
- [x] Spec coverage: Tasks 3-4 cover bottom composer button, no `自动`, selected check state, label display, failure rollback, and running-run next-message semantics.
- [x] Spec coverage: Task 5 covers protocol/module docs and smoke verification.
- [x] Placeholder scan: the plan contains no placeholder tokens; every implementation step names concrete files, code, and commands.
- [x] Type consistency: `ProviderModelOption`, `RuntimeModelOption`, `availableModelOptions`, and `ModelOptionView` names are used consistently across backend, reducer, and UI tasks.
- [x] Verification: focused Vitest and typecheck commands are included for both `apps/agent-dialog` and `apps/web`.
