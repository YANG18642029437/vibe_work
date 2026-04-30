# OpenSandbox Agent Bridge Providers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a container-side `agent-bridge` that supports both Codex and Claude streaming sessions, then connect it to Java control-plane and web without reintroducing task or database message tables.

**Architecture:** `apps/agent-bridge` runs inside the OpenSandbox container and owns Codex/Claude sessions, replay buffers, approvals, transcript access, and SSE. Java control-plane only stores route metadata (`agent_session`, sandbox id, bridge session id, external session id) and proxies browser requests to the bridge. Web consumes stable bridge events, not Codex/Claude raw protocol.

**Tech Stack:** TypeScript, Fastify, Node child_process, `@anthropic-ai/claude-agent-sdk`, Codex CLI/app-server, Java 21 Spring Boot, MyBatis-Plus, React EventSource.

---

## File Structure

- Create `apps/agent-bridge/package.json`: package scripts and dependencies for the container bridge.
- Create `apps/agent-bridge/tsconfig.json`: TypeScript build config aligned with `apps/pi-agent`.
- Create `apps/agent-bridge/src/index.ts`: process entry point.
- Create `apps/agent-bridge/src/server.ts`: Fastify server and route registration.
- Create `apps/agent-bridge/src/config.ts`: env parsing for port, workspace, provider defaults, model keys.
- Create `apps/agent-bridge/src/events/bridge-event.ts`: stable event union used by both providers.
- Create `apps/agent-bridge/src/events/sse.ts`: SSE writer and heartbeat helper.
- Create `apps/agent-bridge/src/sessions/message-queue.ts`: async queue for user prompts.
- Create `apps/agent-bridge/src/sessions/replay-buffer.ts`: short replay buffer for reconnect.
- Create `apps/agent-bridge/src/sessions/bridge-session.ts`: session state, provider process, replay, subscriptions.
- Create `apps/agent-bridge/src/sessions/session-supervisor.ts`: session registry, create/resume/send/interrupt.
- Create `apps/agent-bridge/src/providers/types.ts`: provider interface shared by Codex and Claude.
- Create `apps/agent-bridge/src/providers/codex-exec-provider.ts`: Codex `exec/resume --json` provider.
- Create `apps/agent-bridge/src/providers/codex-app-server-provider.ts`: Codex app-server JSON-RPC provider.
- Create `apps/agent-bridge/src/providers/claude-provider.ts`: Claude SDK provider.
- Create `apps/agent-bridge/src/providers/process-runner.ts`: testable child process abstraction.
- Create `apps/agent-bridge/src/transcripts/transcript-reader.ts`: container transcript reader.
- Create `apps/agent-bridge/src/**/*.test.ts`: node test coverage.
- Modify `package.json`: add bridge build/test scripts.
- Modify `pnpm-workspace.yaml`: already includes `apps/*`; no change expected after package creation.
- Create `deploy/opensandbox/agent-bridge.Dockerfile`: OpenSandbox image with bridge, Codex CLI, Claude SDK runtime.
- Create `examples/opensandbox-agent-bridge-smoke.sh`: local smoke command sequence.
- Create `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V3__add_agent_sessions.sql`: metadata schema.
- Create `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/domain/entity/AgentSessionEntity.java`: MyBatis entity.
- Create `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/mapper/AgentSessionMapper.java`: mapper.
- Create `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AgentBridgeClient.java`: Java client for container bridge.
- Create `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/AgentSessionController.java`: new no-task API.
- Modify `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/config/VibeWorkProperties.java`: OpenSandbox and bridge config.
- Modify `apps/web/src/lib/workbench/api.ts`: agent session API client.
- Create `apps/web/src/lib/workbench/agent-render-items.ts`: pure bridge-event-to-render-item reducer.
- Modify `apps/web/src/hooks/use-workbench-page.ts`: use session stream instead of task conversation stream.
- Create `apps/web/src/components/agent/AgentConversationPanel.tsx`: no-task project/session conversation shell.
- Create `apps/web/src/components/agent/AgentConversationView.tsx`: turn list, auto-scroll, pending/queued rows.
- Create `apps/web/src/components/agent/AgentTurnGroup.tsx`: one assistant turn.
- Create `apps/web/src/components/agent/AgentMessageComposer.tsx`: single humane input area.
- Create `apps/web/src/components/agent/renderers/*`: text, reasoning, tool row, bash, file change, status/error renderers.
- Modify `apps/web/src/pages/WorkbenchPage.tsx` and workbench components: remove task-first UX and event-card conversation UI.

## Task 1: Scaffold `apps/agent-bridge`

**Files:**
- Create: `apps/agent-bridge/package.json`
- Create: `apps/agent-bridge/tsconfig.json`
- Create: `apps/agent-bridge/src/index.ts`
- Create: `apps/agent-bridge/src/server.ts`
- Create: `apps/agent-bridge/src/config.ts`
- Modify: `package.json`

- [ ] **Step 1: Add package manifest**

Create `apps/agent-bridge/package.json`:

```json
{
  "name": "@vibe-work/agent-bridge",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "test": "tsx --test src/**/*.test.ts",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "@anthropic-ai/claude-agent-sdk": "^0.2.111",
    "fastify": "^5.3.3",
    "zod": "^4.3.4"
  },
  "devDependencies": {
    "@types/node": "^24.6.0",
    "tsx": "^4.20.6",
    "typescript": "^5.9.3"
  }
}
```

- [ ] **Step 2: Add TypeScript config**

Create `apps/agent-bridge/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 3: Add config/server/entry skeleton**

Create `src/config.ts` with `loadConfig()` returning port, workspace path, default provider, default model, and transcript path. Create `src/server.ts` with `buildServer(config)`, `GET /healthz`, and `registerRoutes(server, deps)` that initially registers only health-related routes and is extended in Task 3. Create `src/index.ts` to start the Fastify server.

- [ ] **Step 4: Add root scripts**

Modify root `package.json` scripts:

```json
"dev:agent-bridge": "bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge dev",
"build:agent-bridge": "bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build",
"test:agent-bridge": "bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test"
```

- [ ] **Step 5: Verify scaffold**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: no tests found or PASS, process exits `0`.

- [ ] **Step 6: Commit**

```bash
git add package.json apps/agent-bridge
git commit -m "feat: scaffold container agent bridge"
```

## Task 2: Define Bridge Event, Queue, Replay, and Session Core

**Files:**
- Create: `apps/agent-bridge/src/events/bridge-event.ts`
- Create: `apps/agent-bridge/src/sessions/message-queue.ts`
- Create: `apps/agent-bridge/src/sessions/replay-buffer.ts`
- Create: `apps/agent-bridge/src/providers/types.ts`
- Create: `apps/agent-bridge/src/sessions/bridge-session.ts`
- Create: `apps/agent-bridge/src/sessions/session-supervisor.ts`
- Test: `apps/agent-bridge/src/sessions/replay-buffer.test.ts`
- Test: `apps/agent-bridge/src/sessions/message-queue.test.ts`

- [ ] **Step 1: Write event contract**

Create a discriminated union with these event types:

```ts
export type BridgeEvent =
  | { type: "connected"; sessionId: string; status: BridgeSessionStatus; timestamp: string }
  | { type: "session_started"; sessionId: string; externalSessionId?: string; provider: BridgeProviderName; runnerMode: BridgeRunnerMode; timestamp: string }
  | { type: "user_message"; sessionId: string; runId: string; messageId: string; text: string; timestamp: string }
  | { type: "run_started"; sessionId: string; runId: string; timestamp: string }
  | { type: "assistant_delta"; sessionId: string; runId: string; text: string; timestamp: string }
  | { type: "assistant_message"; sessionId: string; runId: string; text: string; timestamp: string }
  | { type: "reasoning"; sessionId: string; runId: string; text: string; timestamp: string }
  | { type: "tool_started"; sessionId: string; runId: string; toolCallId: string; toolName: string; input: unknown; timestamp: string }
  | { type: "tool_output"; sessionId: string; runId: string; toolCallId: string; toolName: string; result: BridgeToolResult; isError?: boolean; timestamp: string }
  | { type: "file_changed"; sessionId: string; runId: string; toolCallId?: string; path: string; changeType: "add" | "update" | "delete"; patch?: string; diffText?: string; summary?: string; timestamp: string }
  | { type: "approval_requested"; sessionId: string; approvalId: string; toolName: string; input: unknown; timestamp: string }
  | { type: "status"; sessionId: string; status: BridgeSessionStatus; timestamp: string }
  | { type: "error"; sessionId: string; runId?: string; message: string; timestamp: string }
  | { type: "complete"; sessionId: string; runId?: string; externalSessionId?: string; timestamp: string }
  | { type: "heartbeat"; timestamp: string };
```

- [ ] **Step 2: Write replay buffer test**

Create a test that pushes three events, reads replay after sequence `1`, and expects events `2` and `3`. Add a second test that caps the buffer at `2` events.

- [ ] **Step 3: Implement replay buffer**

Implement `ReplayBuffer` with monotonic `seq`, `push(event)`, `after(seq)`, and `snapshot()`; do not persist to disk.

- [ ] **Step 4: Write message queue test**

Create a test that calls `queue.push({ text: "hello" })`, then awaits the async generator and receives the same message. Add a close test that completes the iterator.

- [ ] **Step 5: Implement message queue**

Implement `MessageQueue` with `push`, `close`, and `generator`.

- [ ] **Step 6: Define provider interface**

Create `AgentProvider`:

```ts
export interface AgentProvider {
  readonly name: BridgeProviderName;
  start(options: ProviderStartOptions): Promise<ProviderSession>;
}

export interface ProviderSession {
  readonly externalSessionId?: string;
  readonly events: AsyncIterable<BridgeEvent>;
  send(message: UserPrompt): Promise<void>;
  interrupt(): Promise<void>;
  approve?(approvalId: string, decision: "approve" | "deny", feedback?: string): Promise<void>;
  isAlive?(): boolean;
  close(): Promise<void>;
}
```

- [ ] **Step 7: Run tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: replay buffer and queue tests PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-bridge/src
git commit -m "feat: add bridge event and session primitives"
```

## Task 3: Add Bridge HTTP API and SSE Subscription

**Files:**
- Create: `apps/agent-bridge/src/events/sse.ts`
- Create: `apps/agent-bridge/src/routes/session-routes.ts`
- Modify: `apps/agent-bridge/src/server.ts`
- Test: `apps/agent-bridge/src/routes/session-routes.test.ts`

- [ ] **Step 1: Write Fastify route tests with a fake provider**

Test `POST /v1/sessions` returns `bridgeSessionId`, `provider`, and `status`. Test `POST /v1/sessions/{id}/messages` returns accepted. Test `GET /v1/sessions/{id}/events/stream` starts with `connected` and replays buffered events.

- [ ] **Step 2: Implement SSE writer**

Write helper:

```ts
export function writeSse(reply: FastifyReply, eventName: string, data: unknown, id?: string): void {
  if (id) reply.raw.write(`id: ${id}\n`);
  reply.raw.write(`event: ${eventName}\n`);
  reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
}
```

- [ ] **Step 3: Implement session routes**

Routes:

```text
POST /v1/sessions
GET /v1/sessions/:bridgeSessionId
POST /v1/sessions/:bridgeSessionId/messages
GET /v1/sessions/:bridgeSessionId/events/stream
POST /v1/sessions/:bridgeSessionId/interrupt
POST /v1/sessions/:bridgeSessionId/approvals/:approvalId
GET /v1/sessions/:bridgeSessionId/transcript
```

- [ ] **Step 4: Implement connected/replay/live order**

The stream route must subscribe before snapshot, then send `connected`, then replay, then live events, and write heartbeat every 30 seconds.

- [ ] **Step 5: Run tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: route tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-bridge/src
git commit -m "feat: add agent bridge session api"
```

## Task 4: Implement Codex Exec/Resume Provider

**Files:**
- Create: `apps/agent-bridge/src/providers/process-runner.ts`
- Create: `apps/agent-bridge/src/providers/codex-exec-provider.ts`
- Test: `apps/agent-bridge/src/providers/codex-exec-provider.test.ts`

- [ ] **Step 1: Write JSON-line parser tests**

Use fake stdout lines for user message, assistant output, command output, and final result. Assert normalized events include `run_started`, `assistant_message`, `tool_output`, `complete`, and extracted `externalSessionId`.

- [ ] **Step 2: Implement process runner abstraction**

Expose:

```ts
export interface ProcessRunner {
  spawn(command: string, args: string[], options: SpawnOptions): ChildProcess;
}
```

Default implementation wraps `node:child_process.spawn`.

- [ ] **Step 3: Implement first-turn command**

For empty `externalSessionId`, run:

```bash
codex exec --json --skip-git-repo-check "<prompt>"
# child_process.spawn 使用 cwd=/workspace，不依赖 CLI -C 参数
```

If config permits container-only bypass, append `--dangerously-bypass-approvals-and-sandbox`.

- [ ] **Step 4: Implement resume command**

For existing `externalSessionId`, run:

```bash
codex exec resume --json --skip-git-repo-check <externalSessionId> "<prompt>"
# resume 子命令不支持 -C/--cd，必须通过 child_process cwd=/workspace 控制工作目录
```

- [ ] **Step 5: Implement event mapping**

Map JSON lines conservatively:

```text
assistant text -> assistant_message
reasoning/thinking -> reasoning
command/tool output -> tool_output.result(stdout/stderr/exitCode/durationMs/truncated)
file change metadata -> file_changed(path/changeType/patch/diffText/summary)
terminal success -> complete
terminal failure -> error
```

Preserve raw payload under `tool_output.result.raw` only when `AGENT_BRIDGE_INCLUDE_RAW_EVENTS=true`; otherwise strip or minimize raw payload before SSE.

- [ ] **Step 6: Run tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: Codex exec provider tests PASS without real Codex CLI.

- [ ] **Step 7: Add real smoke guard**

Add `examples/agent-bridge-codex-smoke.sh` that requires `REAL_CODEX_SMOKE=true`, `OPENAI_API_KEY`, and installed `codex`. It creates a session, sends two prompts, and verifies the second prompt can refer to the first.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-bridge/src examples/agent-bridge-codex-smoke.sh
git commit -m "feat: add codex exec resume bridge provider"
```

## Task 5: Implement Claude SDK Provider

**Files:**
- Create: `apps/agent-bridge/src/providers/claude-provider.ts`
- Test: `apps/agent-bridge/src/providers/claude-provider.test.ts`

- [ ] **Step 1: Write SDK iterator conversion tests**

Use a fake async iterable that emits Claude-like `system`, `assistant`, partial assistant, tool use, tool result, and result messages. Assert bridge events match the shared event contract.

- [ ] **Step 2: Implement Claude provider start**

Use:

```ts
query({
  prompt: messageQueue.generator(),
  options: {
    cwd: workspacePath,
    resume: externalSessionId,
    abortController,
    canUseTool,
    includePartialMessages: true,
    model,
    env
  }
});
```

- [ ] **Step 3: Implement approval callback**

Translate bridge approval decisions:

```text
approve -> { behavior: "allow", updatedInput }
deny -> { behavior: "deny", message, interrupt }
```

- [ ] **Step 4: Implement interrupt and liveness**

Expose `interrupt()` via `sdkQuery.interrupt()` and process liveness via a spawn wrapper when the SDK provides spawn options.

- [ ] **Step 5: Implement session id extraction**

When SDK messages include `session_id`, update provider session metadata so `agent_sessions.external_session_id` can be refreshed by control-plane.

- [ ] **Step 6: Run tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: Claude provider tests PASS without real Claude CLI.

- [ ] **Step 7: Add real smoke guard**

Add `examples/agent-bridge-claude-smoke.sh` that requires `REAL_CLAUDE_SMOKE=true` and installed Claude CLI. It creates a Claude session, sends one prompt, and verifies at least one `assistant_message` or `assistant_delta` event.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-bridge/src examples/agent-bridge-claude-smoke.sh
git commit -m "feat: add claude sdk bridge provider"
```

## Task 6: Implement Codex App-Server Provider

**Files:**
- Create: `apps/agent-bridge/src/providers/codex-app-server-provider.ts`
- Create: `apps/agent-bridge/src/providers/json-rpc-stdio-client.ts`
- Test: `apps/agent-bridge/src/providers/codex-app-server-provider.test.ts`

- [ ] **Step 1: Write JSON-RPC client tests**

Use fake stdin/stdout streams. Assert `request("initialize")` writes JSON-RPC with id, resolves matching response, and `nextNotification()` returns method-only notifications.

- [ ] **Step 2: Implement stdio JSON-RPC client**

Implement `request`, `notify`, `nextNotification`, `close`, and process termination with SIGTERM then SIGKILL fallback.

- [ ] **Step 3: Implement app-server session lifecycle**

On start:

```text
spawn codex app-server --listen stdio://
request initialize
notify initialized
request thread/start or thread/resume
```

- [ ] **Step 4: Implement turn lifecycle**

For each queued prompt:

```text
request turn/start
while not terminal:
  read nextNotification
  convert notification to bridge event
```

- [ ] **Step 5: Implement notification mapping**

Map:

```text
item/started command_execution -> tool_started
item/completed command_execution -> tool_output
item/started file_change -> tool_started
item/completed file_change -> file_changed + tool_output
item/completed agent_message -> assistant_message
item/completed reasoning -> reasoning
turn/completed -> complete
error -> error
```

- [ ] **Step 6: Implement app-server approvals**

Handle `item/commandExecution/requestApproval` and `item/fileChange/requestApproval` by emitting `approval_requested`, waiting for bridge approval response, and returning accept/decline to Codex.

- [ ] **Step 7: Run tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test`

Expected: app-server provider tests PASS with fake JSON-RPC stream.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-bridge/src
git commit -m "feat: add codex app-server bridge provider"
```

## Task 7: Build OpenSandbox Container Image and Smoke Scripts

**Files:**
- Create: `deploy/opensandbox/agent-bridge.Dockerfile`
- Create: `examples/opensandbox-agent-bridge-smoke.sh`
- Modify: `.env.example`

- [ ] **Step 1: Add container image**

Dockerfile must install Node runtime, package dependencies, `@openai/codex`, Claude CLI runtime dependency path, and start `pnpm --filter @vibe-work/agent-bridge start`.

- [ ] **Step 2: Add env example**

Add keys:

```text
OPEN_SANDBOX_API_KEY=
OPENAI_API_KEY=
OPENAI_BASE_URL=
OPENAI_MODEL=
AGENT_BRIDGE_PORT=8765
AGENT_BRIDGE_DEFAULT_PROVIDER=codex
AGENT_BRIDGE_WORKSPACE=/workspace
```

- [ ] **Step 3: Add smoke script**

The script starts or targets a local OpenSandbox server, creates a sandbox using the agent bridge image, checks `/healthz`, creates a Codex session, sends a message, subscribes to SSE, and verifies `complete`.

- [ ] **Step 4: Run local build**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build`

Expected: TypeScript build PASS.

- [ ] **Step 5: Run smoke when env is available**

Run: `REAL_OPEN_SANDBOX_SMOKE=true bash ./examples/opensandbox-agent-bridge-smoke.sh`

Expected: session created, event stream receives `connected`, `run_started`, and `complete`.

- [ ] **Step 6: Commit**

```bash
git add deploy/opensandbox .env.example examples/opensandbox-agent-bridge-smoke.sh
git commit -m "feat: package agent bridge for opensandbox"
```

## Task 8: Add Java Agent Session Metadata and Bridge Client

**Files:**
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V3__add_agent_sessions.sql`
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/domain/entity/AgentSessionEntity.java`
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/mapper/AgentSessionMapper.java`
- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AgentBridgeClient.java`
- Modify: `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/config/VibeWorkProperties.java`
- Test: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/AgentBridgeClientTest.java`

- [ ] **Step 1: Add migration**

Create `vw_agent_sessions` with fields from the spec: `agent_session_id`, `project_id`, `provider`, `runner_mode`, `sandbox_id`, `bridge_session_id`, `bridge_port`, `workspace_path`, `external_session_id`, `sandbox_status`, `session_status`, `expires_at`, `last_active_at`, `env_fingerprint`, `created_at`, `updated_at`.

- [ ] **Step 2: Add entity and mapper**

Create MyBatis entity and `BaseMapper<AgentSessionEntity>`.

- [ ] **Step 3: Add properties**

Add OpenSandbox and bridge properties:

```java
private String openSandboxBaseUrl;
private String openSandboxApiKey;
private Integer agentBridgePort;
private String agentBridgeDefaultProvider;
private String agentBridgeDefaultRunnerMode;
```

- [ ] **Step 4: Write AgentBridgeClient test**

Use local `HttpServer` to assert `createSession`, `sendMessage`, `readSession`, and SSE proxy URL construction use the right paths.

- [ ] **Step 5: Implement AgentBridgeClient**

Methods:

```java
createBridgeSession(...)
sendMessage(...)
interrupt(...)
approve(...)
openEventStream(...)
readTranscript(...)
```

- [ ] **Step 6: Run Java tests**

Run: `bash ./scripts/with-env.sh pnpm run test:control-plane-java`

Expected: control-plane tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/control-plane-java
git commit -m "feat: add agent session metadata and bridge client"
```

## Task 9: Add Java No-Task Agent Session API and SSE Proxy

**Files:**
- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/AgentSessionController.java`
- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/AgentSessionService.java`
- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/AgentSessionServiceImpl.java`
- Test: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/AgentSessionControllerTest.java`

- [ ] **Step 1: Write controller tests**

Test:

```text
POST /projects/{projectId}/agent-sessions -> returns agentSessionId
POST /agent-sessions/{sessionId}/messages -> returns accepted
GET /agent-sessions/{sessionId}/events/stream -> proxies bridge SSE
```

- [ ] **Step 2: Implement service**

Service creates OpenSandbox sandbox if needed, creates bridge session inside the container, saves `AgentSessionEntity`, and updates `external_session_id` when bridge returns one.

- [ ] **Step 3: Implement controller**

Expose only agent-session routes; do not reference task routes in request or response names.

- [ ] **Step 4: Implement SSE proxy**

Use Spring MVC `SseEmitter`. On browser connect, open bridge stream via `AgentBridgeClient`, forward event names and JSON data, and close both sides on disconnect.

- [ ] **Step 5: Run Java tests**

Run: `bash ./scripts/with-env.sh pnpm run test:control-plane-java`

Expected: all existing tests plus new agent session tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/control-plane-java
git commit -m "feat: expose no-task agent session api"
```

## Task 10: Update Web to Use Agent Session Stream

**Files:**
- Modify: `apps/web/src/lib/workbench/api.ts`
- Create: `apps/web/src/lib/workbench/agent-render-items.ts`
- Modify: `apps/web/src/hooks/use-workbench-page.ts`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Create: `apps/web/src/components/agent/AgentConversationPanel.tsx`
- Create: `apps/web/src/components/agent/AgentConversationView.tsx`
- Create: `apps/web/src/components/agent/AgentTurnGroup.tsx`
- Create: `apps/web/src/components/agent/AgentMessageComposer.tsx`
- Create: `apps/web/src/components/agent/renderers/AgentContentRenderer.tsx`
- Create: `apps/web/src/components/agent/renderers/AgentToolRow.tsx`
- Create: `apps/web/src/components/agent/renderers/BashToolRenderer.tsx`
- Create: `apps/web/src/components/agent/renderers/FileChangeRenderer.tsx`
- Create: `apps/web/src/components/agent/renderers/ReasoningRenderer.tsx`
- Create: `apps/web/src/components/agent/renderers/StatusRenderer.tsx`
- Modify or delete: `apps/web/src/components/workbench/project-conversation-panel.tsx`
- Remove from primary flow: `apps/web/src/components/workbench/conversation-event-card.tsx`
- Modify: `apps/web/src/components/workbench/project-runtime-panel.tsx`
- Modify: `apps/web/src/types/workbench.ts`
- Test: `apps/web/src/lib/workbench/agent-render-items.test.ts`
- Test: `apps/web/src/App.test.tsx`
- Test: `apps/web/src/api.test.ts`

- [ ] **Step 1: Update API tests**

Replace task conversation stream expectations with:

```text
POST /projects/{projectId}/agent-sessions
POST /agent-sessions/{sessionId}/messages
GET /agent-sessions/{sessionId}/events/stream
```

- [ ] **Step 2: Implement EventSource client and bridge event types**

Add an `openAgentSessionStream(sessionId, handlers)` helper that consumes bridge event names and updates UI state. Define frontend `BridgeEvent` types matching the container contract, including `toolCallId` on `tool_started` and `tool_output`.

- [ ] **Step 3: Add pure render reducer tests**

Create tests for `agent-render-items.ts`:

```text
user message accepted -> pending user_prompt
run_started + assistant_delta -> one streaming assistant_text item
assistant_message -> final assistant_text item
tool_started + tool_output with same toolCallId -> one complete tool_call item
reasoning -> collapsed reasoning item
file_changed -> file_change item
error -> lightweight error item
replayed events with duplicate ids -> no duplicate render rows
```

- [ ] **Step 4: Implement bridge-event-to-render model**

Implement a pure reducer inspired by yepanywhere `preprocessMessages()`:

```text
BridgeEvent[]
  -> AgentRenderItem[]
  -> AgentTurn[]
```

Group by `runId`; keep user prompts as standalone compact bubbles; group assistant text, reasoning, tool calls, file changes, and status rows into one assistant turn. Pair tools by `toolCallId`, not by event order.

- [ ] **Step 5: Update workbench state**

Store `activeAgentSessionId`, `sessionStatus`, `streamEvents`, `assistantText`, and `runtimeOutput`. Do not store task ids in new state.

- [ ] **Step 6: Replace event cards with turn-based conversation**

Replace `ConversationEventCard` rendering with:

```text
AgentConversationPanel
  -> AgentConversationView
     -> AgentUserPrompt
     -> AgentTurnGroup
        -> TextRenderer
        -> ReasoningRenderer
        -> AgentToolRow
           -> BashToolRenderer
           -> FileChangeRenderer
           -> fallback JSON renderer
        -> StatusRenderer
  -> AgentMessageComposer
```

Use the yepanywhere UX constraints:

- user prompt is a compact bubble, not a full event card.
- assistant turn uses a subtle timeline for text, thinking, tools, and file changes.
- reasoning is collapsed by default.
- command output shows short `IN/OUT` preview and full output behind expand/modal.
- file changes show filename, change type, and a diff/patch preview when available.
- raw bridge event names stay out of the default UI; unknown events go into a collapsible debug row.

- [ ] **Step 7: Implement humane composer**

Replace the current multiple-button footer with a single message composer:

```text
textarea
send
stop when running
queue when running and input has text
optional attach later
provider/session status badge
```

Remove primary buttons for `AI 生成计划`、`确认并执行计划`、`AI 执行`、`运行任务`; those belong to the old task workflow and can remain only in a hidden debug/dev section if still needed during migration.

- [ ] **Step 8: Add scroll and reconnect behavior**

Follow yepanywhere `MessageList` behavior:

- auto-scroll only while the user is near the bottom.
- use a content resize observer or equivalent effect so streaming markdown/diff height changes do not leave the viewport stuck.
- preserve scroll position when loading older container transcript.
- show pending/queued messages near the composer.
- show disconnect/reconnect as lightweight system rows.

- [ ] **Step 9: Update UI labels**

Remove user-facing task language. Use project/session/provider/sandbox language and keep the file/log/preview panels connected to session APIs.

- [ ] **Step 10: Run web tests**

Run: `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`

Expected: web tests PASS.

- [ ] **Step 11: Commit**

```bash
git add apps/web
git commit -m "feat: switch web workbench to agent sessions"
```

## Task 11: Remove Task Main Flow and Keep Cleanup Explicit

**Files:**
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/biz/TaskExecutionBiz.java`
- Modify: `apps/web/src/components/workbench/project-task-rail.tsx`
- Modify: `docs/superpowers/specs/2026-04-30-opensandbox-agent-session-no-task-design.md`

- [ ] **Step 1: Mark old task entrypoints as deprecated or remove from web**

Remove task UI from the primary page. Keep Java task classes only if compilation still depends on them during the transition; they must not be called by new agent session flow.

- [ ] **Step 2: Add cleanup summary**

Document remaining task files and why each still exists. If a file can be removed without breaking compilation, remove it in the same commit.

- [ ] **Step 3: Run full build/test**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
```

Expected: all PASS.

- [ ] **Step 4: Commit**

```bash
git add apps docs
git commit -m "refactor: remove task from primary agent workflow"
```

## Task 12: End-to-End Verification and Handover

**Files:**
- Create: `docs/summaries/2026-04-30-opensandbox-agent-bridge-summary.md`
- Create: `docs/handover/2026-04-30-opensandbox-agent-bridge-handover.md`
- Modify: `docs/AI_CONTEXT.md`
- Modify: `README.md`

- [ ] **Step 1: Run static checks**

Run:

```bash
git diff --check
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
```

Expected: all PASS.

- [ ] **Step 2: Run OpenSandbox smoke when available**

Run:

```bash
REAL_OPEN_SANDBOX_SMOKE=true bash ./examples/opensandbox-agent-bridge-smoke.sh
```

Expected: sandbox starts, bridge health is OK, Codex stream reaches `complete`, and transcript can be read from container workspace.

- [ ] **Step 3: Record verification**

Write summary with commands run, pass/fail result, smoke prerequisites, and any unavailable external dependencies.

- [ ] **Step 4: Update AI context**

Update `docs/AI_CONTEXT.md` so new sessions know task is no longer the target architecture and `agent-bridge` is the container-side runner.

- [ ] **Step 5: Commit and push**

```bash
git add README.md docs apps examples deploy package.json
git commit -m "docs: summarize opensandbox agent bridge implementation"
git push
```

## Self-Review

- Spec coverage: plan covers no-task data model, container `agent-bridge`, Codex exec/resume, Codex app-server, Claude SDK, SSE, Java metadata, web UI, smoke verification, docs, and handover.
- Placeholder scan: no unresolved implementation markers or unspecified steps remain.
- Type consistency: `bridgeSessionId`, `externalSessionId`, `agentSessionId`, `BridgeEvent`, and provider names match the design doc.
