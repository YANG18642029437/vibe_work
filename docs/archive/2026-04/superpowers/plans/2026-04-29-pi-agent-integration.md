# pi-agent Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 建立独立 `apps/pi-agent` headless planning 服务，并让 Java control-plane 通过领域 API 调用它生成 task planning。

**Architecture:** `apps/pi-agent` 提供 `GET /healthz` 与 `POST /v1/planning/build`，内部负责 provider 配置、schema 校验和 rule-based fallback。Java control-plane 新增 `PiAgentPlanningClient`，`AiPlanningSupport` 优先调用 pi-agent，保留本地 rule-based 作为服务不可用时的过渡兜底，前端 API 响应保持兼容。

**Tech Stack:** TypeScript、Fastify、node:test、Spring Boot、JDK 21、Maven、PostgreSQL、K8s sandbox smoke。

---

## File Structure

- Create: `apps/pi-agent/package.json`
- Create: `apps/pi-agent/tsconfig.json`
- Create: `apps/pi-agent/README.md`
- Create: `apps/pi-agent/src/config.ts`
- Create: `apps/pi-agent/src/server.ts`
- Create: `apps/pi-agent/src/index.ts`
- Create: `apps/pi-agent/src/planning/planning-schema.ts`
- Create: `apps/pi-agent/src/planning/rule-based-planner.ts`
- Create: `apps/pi-agent/src/planning/planning-service.ts`
- Create: `apps/pi-agent/src/planning/planning-controller.ts`
- Create: `apps/pi-agent/src/providers/openai-compatible-provider.ts`
- Create: `apps/pi-agent/src/providers/provider-registry.ts`
- Create: `apps/pi-agent/src/runtime/pi-runtime.ts`
- Create: `apps/pi-agent/src/planning.test.ts`
- Create: `apps/pi-agent/pi-resources/SYSTEM.md`
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/config/VibeWorkProperties.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/resources/application.yml`
- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/PiAgentPlanningClient.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AiPlanningSupport.java`
- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/AiPlanningSupportTest.java`
- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-pi-agent-integration-summary.md`

### Task 1: pi-agent headless planning API

- [x] **Step 1: Write failing pi-agent tests**

Create `apps/pi-agent/src/planning.test.ts` with tests for:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildConfig } from "./config.js";
import { buildServer } from "./server.js";

test("GET /healthz returns pi-agent status", async () => {
  const server = buildServer(buildConfig({}));
  await server.ready();
  try {
    const response = await server.inject({ method: "GET", url: "/healthz" });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: "ok", service: "pi-agent" });
  } finally {
    await server.close();
  }
});

test("POST /v1/planning/build returns rule-based html planning", async () => {
  const server = buildServer(buildConfig({ PI_AGENT_MODE: "rule-based" }));
  await server.ready();
  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: { projectId: "project_1", taskId: "task_1", prompt: "生成一个 html 页面" }
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.mode, "pi-rule-based");
    assert.equal(body.strategy, "html_scaffold");
    assert.match(body.command, /index\.html/);
    assert.ok(body.steps.length >= 1);
  } finally {
    await server.close();
  }
});

test("POST /v1/planning/build rejects missing prompt", async () => {
  const server = buildServer(buildConfig({}));
  await server.ready();
  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: { projectId: "project_1", taskId: "task_1", prompt: "" }
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});
```

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
```

Expected: fail because the package and API do not exist yet.

- [x] **Step 2: Implement pi-agent package and API**

Create a focused Fastify service:

1. `config.ts` reads `PI_AGENT_PORT`, `PI_AGENT_MODE`, `PI_AGENT_PROVIDER`, `PI_AGENT_MODEL`, `PI_AGENT_API_BASE_URL`, `PI_AGENT_API_KEY`, `PI_AGENT_TIMEOUT_MS`.
2. `planning-schema.ts` defines request/response types and validation helpers.
3. `rule-based-planner.ts` returns `pi-rule-based` planning for HTML, TypeScript, and README fallback.
4. `openai-compatible-provider.ts` calls OpenAI-compatible `/responses` then `/chat/completions`, validates JSON response, and never logs API keys.
5. `planning-service.ts` chooses provider when `PI_AGENT_MODE=llm`, otherwise rule-based, and falls back to rule-based on provider failure.
6. `planning-controller.ts` registers `/v1/planning/build`.
7. `server.ts` registers `/healthz`, planning routes, and normalized error responses.

- [x] **Step 3: Verify pi-agent tests and build**

```bash
bash ./scripts/with-env.sh pnpm install
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
```

Expected: pi-agent tests and TypeScript build pass.

### Task 2: Java control-plane uses pi-agent

- [x] **Step 1: Write failing Java tests**

Update `AiPlanningSupportTest` with:

1. `usesPiAgentPlanningWhenEnabled`
2. `fallsBackToRuleBasedWhenPiAgentFails`

Use JDK `HttpServer` to emulate `apps/pi-agent` and assert Java receives `pi-rule-based` / fallback behavior.

Run:

```bash
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
```

Expected: fail because `PI_AGENT_*` properties and client are not implemented yet.

- [x] **Step 2: Implement Java pi-agent client**

1. Add `piAgentEnabled`, `piAgentBaseUrl`, `piAgentTimeoutMs` to `VibeWorkProperties`.
2. Map env vars in `application.yml`.
3. Create `PiAgentPlanningClient` using `HttpClientSupport.postJson(...)`.
4. Update `AiPlanningSupport`:
   - if `piAgentEnabled=true`, call pi-agent first;
   - convert response into existing `AiPlanning` record;
   - if pi-agent is unavailable, log warning and use local rule-based fallback;
   - no direct provider key handling in Java for the pi-agent path.

- [x] **Step 3: Verify Java tests and package**

```bash
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
```

Expected: Java tests and package pass under JDK 21.

### Task 3: Config, docs, and smoke

- [x] **Step 1: Update config and docs**

1. Add root scripts: `dev:pi-agent`, `build:pi-agent`, `test:pi-agent`, `start:pi-agent`.
2. Add `.env.example` PI config keys and mark old `AI_*` keys as legacy.
3. Update `AGENTS.md`, `README.md`, plans index, summaries index, and handover.
4. Add `docs/summaries/2026-04-29-pi-agent-integration-summary.md`.

- [x] **Step 2: Run full verification**

```bash
git diff --check
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
```

- [x] **Step 3: Run pi-agent local smoke**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent start
curl -s http://127.0.0.1:8357/healthz
curl -s -X POST http://127.0.0.1:8357/v1/planning/build \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_smoke","taskId":"task_smoke","prompt":"生成一个 html 页面"}'
```

Expected:

1. health returns `{"status":"ok","service":"pi-agent"}`.
2. planning returns `mode=pi-rule-based` or `mode=pi-llm` with non-empty `command`.

- [x] **Step 4: Run Java + pi-agent + sandbox smoke**

Start `apps/pi-agent`, start Java control-plane with `PI_AGENT_ENABLED=true`, then run:

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/files/read?path=index.html`
5. `GET /tasks/:id/logs`
6. `GET /tasks/:id/preview`
7. `DELETE /sandboxes/:sandboxId`

Expected: `planning.mode` comes from `pi-agent`, generated file can be read, logs and preview are available, sandbox is deleted.

- [x] **Step 5: Commit and push**

```bash
git add -A
git commit -m "feat: add pi-agent planning service"
git push origin codex/coze-mvp-foundation
```

## Self-Review

- Spec coverage: 阶段 1 的 headless planning API、Java client、fallback、配置、验证和文档均有任务覆盖；阶段 2-4 明确不在本计划范围内。
- Placeholder scan: 无 `TBD`、`TODO` 或未定义步骤。
- Type consistency: plan 中使用 `PI_AGENT_*`、`/v1/planning/build`、`pi-rule-based`、`PiAgentPlanningClient` 与设计文档保持一致。
