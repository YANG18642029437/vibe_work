# K8s Product Sandbox MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a small, user-visible K8s sandbox MVP with Java control-plane, Go runtime-agent, React workbench, pi-agent planning boundary, and documented verification.

**Architecture:** The first implementation line is `apps/web -> apps/control-plane-java -> Kubernetes sandbox Pod -> apps/runtime-agent`. PostgreSQL/MyBatis stores product metadata, runtime-agent owns in-container file/exec/log operations, and pi-agent remains an independent planning service called only through `PI_AGENT_BASE_URL`.

**Tech Stack:** Java 21, Spring Boot, MyBatis-Plus, PostgreSQL, Go, Kubernetes, React, Vite, shadcn/ui, pnpm, Vitest, Docker.

---

## Scope Guard

This plan starts from `main`, where no application code is tracked yet. Do not bulk-add untracked files left by `codex/open-sandbox-replacement`. Use the old branch only as reference through `git show` or targeted file reads.

OpenSandbox, agent-bridge, Codex/Claude provider streaming, full Web IDE editing, authentication, and real deployment are outside this first implementation line.

## File Structure

- Create `package.json`, `pnpm-workspace.yaml`, `.env.example`, `scripts/with-env.sh`.
- Create `apps/runtime-agent/` for Go runtime-agent.
- Create `apps/control-plane-java/` as Java multi-module control-plane.
- Create `apps/web/` for React + Vite workbench.
- Create `apps/pi-agent/` for independent planning API.
- Create `deploy/k8s/` for namespace and sandbox Pod template.
- Create `examples/demo.sh` for end-to-end verification.
- Update `README.md`, `docs/AI_CONTEXT.md`, `docs/summaries/`, and `docs/handover/` after each phase.

## Task 1: Repository Runtime Skeleton

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `.env.example`
- Create: `scripts/with-env.sh`
- Modify: `README.md`

- [ ] **Step 1: Add workspace package metadata**

Create root scripts:

```json
{
  "name": "vibe-work",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "scripts": {
    "test": "pnpm -r test",
    "build": "pnpm -r build",
    "dev:web": "pnpm --filter @vibe-work/web dev",
    "dev:pi-agent": "pnpm --filter @vibe-work/pi-agent dev",
    "test:control-plane-java": "cd apps/control-plane-java && ./mvnw test",
    "build:control-plane-java": "cd apps/control-plane-java && ./mvnw package",
    "demo": "bash ./examples/demo.sh"
  }
}
```

- [ ] **Step 2: Define pnpm workspace**

Use:

```yaml
packages:
  - "apps/web"
  - "apps/pi-agent"
```

- [ ] **Step 3: Add environment template**

Include these keys without real secrets:

```dotenv
CONTROL_PLANE_PORT=8080
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/vibe_work
DATABASE_USERNAME=vibe_work
DATABASE_PASSWORD=vibe_work
K8S_NAMESPACE=vibe-work
RUNTIME_AGENT_IMAGE=vibe-work-runtime-agent:local
PI_AGENT_BASE_URL=http://127.0.0.1:8337
PI_AGENT_PORT=8337
OPENAI_BASE_URL=
OPENAI_MODEL=
OPENAI_API_KEY=
```

- [ ] **Step 4: Add env loader**

`scripts/with-env.sh` must load `.env` when present and then execute the passed command:

```bash
#!/usr/bin/env bash
set -euo pipefail

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

exec "$@"
```

- [ ] **Step 5: Verify skeleton**

Run:

```bash
cp .env.example .env
bash ./scripts/with-env.sh sh -c 'test "$CONTROL_PLANE_PORT" = "8080"'
```

Expected: command exits with status `0`. `.env` is ignored by Git and remains local.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-workspace.yaml .env.example scripts/with-env.sh README.md
git commit -m "chore: bootstrap workspace runtime skeleton"
git push -u origin codex/redesign-implementation-plan-20260506
```

## Task 2: Runtime Agent File, Exec, and Log API

**Files:**
- Create: `apps/runtime-agent/go.mod`
- Create: `apps/runtime-agent/main.go`
- Create: `apps/runtime-agent/main_test.go`
- Create: `apps/runtime-agent/README.md`

- [ ] **Step 1: Write tests for path safety**

Cover allowed paths under `/workspace` and rejected traversal such as `../etc/passwd`.

- [ ] **Step 2: Implement HTTP server**

Expose:

```text
GET  /healthz
POST /files/write
GET  /files/read
GET  /files/list
POST /exec
GET  /logs
```

- [ ] **Step 3: Implement command guardrails**

Use request fields:

```json
{
  "command": "ls -la /workspace",
  "timeoutMs": 10000,
  "maxOutputBytes": 65536
}
```

Return:

```json
{
  "exitCode": 0,
  "stdout": "...",
  "stderr": "",
  "durationMs": 123,
  "truncated": false
}
```

- [ ] **Step 4: Run tests**

```bash
cd apps/runtime-agent
go test ./...
```

Expected: all runtime-agent tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/runtime-agent
git commit -m "feat: add runtime agent file exec log api"
git push
```

## Task 3: Runtime Agent Docker and K8s Manifests

**Files:**
- Create: `apps/runtime-agent/Dockerfile`
- Create: `deploy/k8s/namespace.yaml`
- Create: `deploy/k8s/sandbox-pod-example.yaml`
- Create: `examples/runtime-agent-smoke.sh`

- [ ] **Step 1: Add Dockerfile**

Build a non-root Go binary image that exposes port `8081` and sets `WORKSPACE_ROOT=/workspace`.

- [ ] **Step 2: Add K8s namespace**

Namespace:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: vibe-work
```

- [ ] **Step 3: Add sandbox Pod example**

Pod labels must include:

```yaml
app: vibe-work-sandbox
vibe-work/project-id: demo-project
```

- [ ] **Step 4: Verify Docker**

```bash
docker build -t vibe-work-runtime-agent:local apps/runtime-agent
docker run --rm -p 18081:8081 vibe-work-runtime-agent:local
curl -fsS http://127.0.0.1:18081/healthz
```

Expected: health endpoint returns JSON with status `ok`.

- [ ] **Step 5: Verify K8s**

```bash
kubectl apply -f deploy/k8s/namespace.yaml
kubectl apply -f deploy/k8s/sandbox-pod-example.yaml
kubectl -n vibe-work wait pod/vibe-work-sandbox-demo --for=condition=Ready --timeout=120s
kubectl -n vibe-work delete pod/vibe-work-sandbox-demo
```

Expected: Pod becomes Ready and deletes cleanly.

- [ ] **Step 6: Commit**

```bash
git add apps/runtime-agent/Dockerfile deploy/k8s examples/runtime-agent-smoke.sh
git commit -m "feat: containerize runtime agent sandbox"
git push
```

## Task 4: Java Control Plane Multi-Module Scaffold

**Files:**
- Create: `apps/control-plane-java/pom.xml`
- Create: `apps/control-plane-java/mvnw`
- Create: `apps/control-plane-java/control-plane-app/pom.xml`
- Create: `apps/control-plane-java/control-plane-common/pom.xml`
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/pom.xml`
- Create: `apps/control-plane-java/control-plane-sandbox-core/pom.xml`
- Create: `apps/control-plane-java/control-plane-k8s/pom.xml`
- Create: `apps/control-plane-java/control-plane-redis/pom.xml`

- [ ] **Step 1: Create parent Maven project**

Use Java 21 and Spring Boot dependency management. Modules must match the AGENTS directory convention.

- [ ] **Step 2: Add app health controller**

Create `GET /healthz` returning:

```json
{
  "status": "ok",
  "service": "control-plane-java"
}
```

- [ ] **Step 3: Add common config**

Bind:

```text
vibe-work.k8s.namespace
vibe-work.runtime-agent.image
vibe-work.pi-agent.base-url
```

- [ ] **Step 4: Run Java tests**

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected: Maven test phase succeeds.

- [ ] **Step 5: Commit**

```bash
git add apps/control-plane-java
git commit -m "feat: scaffold java control plane"
git push
```

## Task 5: Project, Task, Sandbox, and Event Metadata

**Files:**
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V1__init_control_plane_schema.sql`
- Create: entity and mapper files under `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/`
- Create: XML mapper files under `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/mapper/`

- [ ] **Step 1: Add Flyway schema**

Create tables `projects`, `tasks`, `sandboxes`, `task_events`, `deployments` with the fields defined in the design document.

- [ ] **Step 2: Add MyBatis-Plus mappers**

Use BaseMapper for simple CRUD. Put list queries with ordering and limits in XML mapper files.

- [ ] **Step 3: Add service tests**

Cover project creation, task creation, event append, and list ordering.

- [ ] **Step 4: Run tests**

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected: metadata tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/control-plane-java/control-plane-postgres-mybatis
git commit -m "feat: add control plane metadata model"
git push
```

## Task 6: K8s Sandbox Gateway

**Files:**
- Create: `apps/control-plane-java/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/SandboxGateway.java`
- Create: `apps/control-plane-java/control-plane-k8s/src/main/java/com/vibework/controlplane/k8s/KubernetesSandboxGateway.java`
- Create: gateway tests under `apps/control-plane-java/control-plane-k8s/src/test/`

- [ ] **Step 1: Define gateway interface**

Methods:

```java
SandboxHandle createSandbox(CreateSandboxCommand command);
SandboxStatus getSandbox(String sandboxId);
void deleteSandbox(String sandboxId);
RuntimeEndpoint resolveRuntimeEndpoint(String sandboxId);
```

- [ ] **Step 2: Implement Pod manifest builder**

Use namespace, image, project id, task id, TTL seconds, and workspace path from config and command input.

- [ ] **Step 3: Implement readiness wait**

Poll Pod readiness and runtime-agent `/healthz`. On timeout, delete the Pod and return `SANDBOX_READY_TIMEOUT`.

- [ ] **Step 4: Run tests**

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected: manifest and error mapping tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/control-plane-java/control-plane-sandbox-core apps/control-plane-java/control-plane-k8s
git commit -m "feat: add k8s sandbox gateway"
git push
```

## Task 7: Control Plane Product API

**Files:**
- Create controllers, DTOs, and services under `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/`
- Create controller tests under `apps/control-plane-java/control-plane-app/src/test/`

- [ ] **Step 1: Add project APIs**

Implement:

```text
POST /projects
GET  /projects
GET  /projects/{projectId}
```

- [ ] **Step 2: Add task APIs**

Implement:

```text
POST /projects/{projectId}/tasks
GET  /projects/{projectId}/tasks
GET  /tasks/{taskId}
POST /tasks/{taskId}/run
```

- [ ] **Step 3: Add runtime proxy APIs**

Implement files, command, logs, preview, and deployment placeholder endpoints from the design.

- [ ] **Step 4: Add error response contract tests**

Verify stable JSON error bodies for not found, sandbox timeout, runtime unavailable, and path errors.

- [ ] **Step 5: Run tests**

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected: all controller tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/control-plane-java/control-plane-app
git commit -m "feat: expose project sandbox workbench api"
git push
```

## Task 8: Web Workbench Scaffold

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/index.html`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/pages/WorkbenchPage.tsx`
- Create: `apps/web/src/lib/workbench/api.ts`
- Create: `apps/web/src/components/workbench/`

- [ ] **Step 1: Create Vite app structure**

Use React, TypeScript, Vitest, Testing Library, shadcn-style components, and lucide icons.

- [ ] **Step 2: Build first screen as the app**

The first screen must be the workbench, not a landing page. It includes project list, create project panel, task composer, runtime output, files, logs, preview, and deployment entry.

- [ ] **Step 3: Add API client**

API client methods must map to the control-plane endpoints in Task 7.

- [ ] **Step 4: Add tests**

Cover project creation form, run button disabled state, output rendering, file list rendering, logs rendering, and preview state.

- [ ] **Step 5: Run tests and build**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

Expected: tests and Vite build pass.

- [ ] **Step 6: Commit**

```bash
git add apps/web package.json pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "feat: add web workbench scaffold"
git push
```

## Task 9: pi-agent Planning Boundary

**Files:**
- Create: `apps/pi-agent/package.json`
- Create: `apps/pi-agent/src/server.ts`
- Create: `apps/pi-agent/src/planning/`
- Create: `apps/pi-agent/src/providers/`
- Create: `apps/pi-agent/README.md`
- Modify: Java pi-agent client files in `apps/control-plane-java/control-plane-app/`

- [ ] **Step 1: Add pi-agent health and planning routes**

Implement:

```text
GET  /healthz
POST /v1/planning/build
```

- [ ] **Step 2: Add planning schema**

Planning response includes:

```json
{
  "summary": "write and run a hello page",
  "steps": [
    {
      "type": "write_file",
      "path": "/workspace/projects/demo/index.html",
      "content": "<h1>Hello</h1>"
    },
    {
      "type": "run_command",
      "command": "ls -la /workspace/projects/demo"
    }
  ],
  "source": "rule_based"
}
```

- [ ] **Step 3: Ensure provider key boundary**

Read provider config only from pi-agent env vars. Java receives only planning output through HTTP.

- [ ] **Step 4: Add Java fallback**

When `PI_AGENT_BASE_URL` is unavailable, Java returns a deterministic fallback plan and appends a `PI_AGENT_UNAVAILABLE` task event.

- [ ] **Step 5: Run tests**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected: pi-agent route tests and Java fallback tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/pi-agent apps/control-plane-java package.json pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "feat: add independent pi agent planning boundary"
git push
```

## Task 10: End-to-End Demo and Verification Records

**Files:**
- Create: `examples/demo.sh`
- Create: `docs/summaries/YYYY-MM-DD-k8s-product-mvp-summary.md`
- Create: `docs/handover/YYYY-MM-DD-k8s-product-mvp-handover.md`
- Modify: `README.md`
- Modify: `docs/AI_CONTEXT.md`

- [ ] **Step 1: Add demo script**

The script must:

```text
1. Check control-plane /healthz
2. Create project
3. Create task
4. Run task
5. Read task events
6. Read project files
7. Read logs
8. Delete sandbox when the API supports deletion
```

- [ ] **Step 2: Run local verification**

```bash
bash ./scripts/with-env.sh pnpm run build
bash ./scripts/with-env.sh pnpm run test
bash ./scripts/with-env.sh pnpm run demo
git diff --check
```

Expected: all commands pass. If K8s is unavailable, record the exact failure and the replacement Docker/runtime-agent verification.

- [ ] **Step 3: Record summary and handover**

Summary must include commands, outputs, commit hash, pushed branch, known limitations, and next recommended stage.

- [ ] **Step 4: Commit**

```bash
git add README.md docs/AI_CONTEXT.md docs/summaries docs/handover examples/demo.sh
git commit -m "docs: record k8s product mvp verification"
git push
```

## Self-Review

- Spec coverage: every design requirement maps to a task above.
- Placeholder scan: the plan names concrete files, commands, endpoints, schemas, and expected outputs.
- Type consistency: project, task, sandbox, task event, deployment, and planning terms match the design document.
- Scope control: OpenSandbox, agent-bridge, provider streaming, authentication, and real deployment remain outside the first implementation line.
