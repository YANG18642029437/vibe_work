# pi-agent coding-agent bootstrap 重构 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 将 `apps/pi-agent` 从单纯 planning service 重构为 coding-agent 风格的 headless Agent Host 小闭环。

**Architecture:** 参考 `pi-mono/packages/coding-agent` 的 `AgentSession`、`SessionManager`、`ResourceLoader`、`ToolRegistry` 和 `EventBus` 概念，但不直接搬运完整平台。`PlanningService` 继续提供兼容 API，同时委托 `CodingAgentHost` 处理 session/resource/tool/event 装配。

**Tech Stack:** TypeScript、Fastify、node:test、JSONL session、Java control-plane compatibility、React/Vite regression。

---

## File Structure

- Create: `apps/pi-agent/src/core/event-bus.ts`
- Create: `apps/pi-agent/src/core/resource-loader.ts`
- Create: `apps/pi-agent/src/core/tool-registry.ts`
- Create: `apps/pi-agent/src/core/coding-agent-host.ts`
- Create: `apps/pi-agent/src/sessions/session-manager.ts`
- Modify: `apps/pi-agent/src/config.ts`
- Modify: `apps/pi-agent/src/planning/planning-schema.ts`
- Modify: `apps/pi-agent/src/planning/planning-service.ts`
- Modify: `apps/pi-agent/src/planning.test.ts`
- Modify: `apps/pi-agent/README.md`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-pi-agent-coding-agent-bootstrap-summary.md`

### Task 1: Add failing tests for coding-agent runtime metadata

- [x] **Step 1: Extend `planning.test.ts` with runtime metadata assertion**

Add a test that calls `POST /v1/planning/build` with a temp transcript dir and expects:

```ts
assert.equal(body.runtime.sessionKey, sessionKey);
assert.ok(typeof body.runtime.sessionId === "string" && body.runtime.sessionId.length > 0);
assert.deepEqual(body.runtime.tools, ["read", "grep", "find", "ls", "bash", "write"]);
assert.ok(body.runtime.resources.some((resource: { type: string; loaded: boolean }) => resource.type === "system_prompt" && resource.loaded));
assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "session_start"));
assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "planning_result"));
```

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
```

Expected: fail because `runtime` metadata does not exist.

- [x] **Step 2: Add pi-style session JSONL assertion**

In the same test or a focused second test, read the session JSONL file and assert:

```ts
assert.equal(lines[0].type, "session");
assert.equal(lines[0].version, 3);
assert.equal(lines[1].type, "message");
assert.equal(lines[1].message.role, "user");
assert.equal(lines[2].type, "custom");
assert.equal(lines[2].customType, "planning_result");
assert.equal(lines[2].data.strategy, "html_scaffold");
```

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
```

Expected: fail because pi-style session entries are not written yet.

### Task 2: Implement core coding-agent boundaries

- [x] **Step 1: Create `event-bus.ts`**

Implement a minimal in-memory event bus:

```ts
export interface RuntimeEvent {
  type: string;
  [key: string]: unknown;
}

export class EventBus<TEvent extends RuntimeEvent> {
  private readonly events: TEvent[] = [];

  emit(event: TEvent): void {
    this.events.push(event);
  }

  drain(): TEvent[] {
    return [...this.events];
  }
}
```

- [x] **Step 2: Create `resource-loader.ts`**

Implement system prompt loading from `resourceDir`:

```ts
export interface LoadedResource {
  type: "system_prompt";
  path: string;
  loaded: boolean;
}

export class ResourceLoader {
  constructor(private readonly resourceDir: string) {}
  async loadSystemPrompt(): Promise<{ content: string; resource: LoadedResource }> {
    // read SYSTEM.md if it exists, otherwise return empty content with loaded=false
  }
}
```

- [x] **Step 3: Create `tool-registry.ts`**

Return stable coding-agent tool names:

```ts
export const DEFAULT_CODING_TOOLS = ["read", "grep", "find", "ls", "bash", "write"] as const;

export class ToolRegistry {
  listPlanningTools(): string[] {
    return [...DEFAULT_CODING_TOOLS];
  }
}
```

- [x] **Step 4: Create `session-manager.ts`**

Implement session JSONL writing:

```ts
export class SessionManager {
  async resolve(sessionKey: string): Promise<ResolvedSession> { ... }
  async appendPlanning(session: ResolvedSession, prompt: string, planning: PlanningBuildResponse): Promise<void> { ... }
}
```

Use deterministic file name `<sessionKey>.jsonl`, write a v3 session header if the file does not exist, then append `message` and `custom` entries with `id/parentId/timestamp`.

### Task 3: Wire `CodingAgentHost` into planning service

- [x] **Step 1: Add config**

Modify `apps/pi-agent/src/config.ts`:

```ts
agentDir: env.PI_AGENT_DIR?.trim() || ".pi-bot",
resourceDir: env.PI_AGENT_RESOURCE_DIR?.trim() || "pi-resources",
```

Keep `transcriptDir` compatible with existing default.

- [x] **Step 2: Add runtime types to `planning-schema.ts`**

Add `PlanningRuntimeMetadata` and optional `runtime` on `PlanningBuildResponse`.

- [x] **Step 3: Implement `coding-agent-host.ts`**

The host should expose:

```ts
async beginPlanning(request: PlanningBuildRequest): Promise<CodingAgentPlanningContext>
async completePlanning(context: CodingAgentPlanningContext, planning: PlanningBuildResponse): Promise<PlanningRuntimeMetadata>
```

It should emit `session_start`, `resource_loaded`, `tool_registry_ready`, and `planning_result`.

- [x] **Step 4: Update `PlanningService`**

Create `CodingAgentHost` in constructor and call:

1. `const context = await host.beginPlanning(request)`
2. use `context.planningInput` instead of local `buildPlanningInput`
3. after planning is built, set `planning.runtime = await host.completePlanning(context, planning)`

Keep provider fallback behavior unchanged.

### Task 4: Docs, verification, commit, push

- [x] **Step 1: Update docs**

Update:

- `apps/pi-agent/README.md`
- `README.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`
- `docs/summaries/2026-04-29-pi-agent-coding-agent-bootstrap-summary.md`

- [x] **Step 2: Run verification**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

- [x] **Step 3: Commit and push**

```bash
git add <changed-files>
git commit -m "feat: bootstrap pi-agent coding host"
git push origin codex/coze-mvp-foundation
```
