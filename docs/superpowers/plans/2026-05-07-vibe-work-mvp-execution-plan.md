# Vibe Work MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 分阶段实现可本地核验的 Vibe Work MVP：项目管理 Web、Java control-plane、容器内 agent-dialog、OpenSandbox sandbox 创建与 Web 直连 agent-dialog SSE。

**Architecture:** 第一版按“项目元数据”和“运行态”分离：`POST /projects` 只落库，进入项目工作台时 Web 调 `POST /projects/{projectId}/session` 让 Java control-plane 创建或恢复 OpenSandbox sandbox 和 agent-dialog session。Web 运行期消息、SSE、interrupt、approval 直连 sandbox 暴露的 agent-dialog；control-plane 不代理运行期 SSE。

**Tech Stack:** Java 21, Spring Boot 3.5.x, Maven multi-module, PostgreSQL, Flyway, MyBatis-Plus, OpenSandbox JVM SDK, Node.js/TypeScript, React + Vite + shadcn/ui, pnpm, EventSource SSE, Docker/OpenSandbox local runtime.

---

## 执行原则

- 每个阶段都必须能被用户独立核验。
- 每个阶段完成后必须提交并 push。
- 每个阶段都要写或更新 `docs/summaries/` 和 `docs/handover/`，记录已完成内容、验证命令、无法执行的原因和下一步。
- 每个阶段都优先提供本地可运行环境；真实 OpenSandbox、Codex、Claude 放在后半段接入，前面用 fake provider 和 fake sandbox 先打通产品闭环。
- 第一版只做项目管理，不做集成管理、资源库、任务中心、真实预览和复杂鉴权。
- 第一版项目创建时固定选择 `codex` 或 `claude`，创建后不可修改。
- 第一版同一项目只允许一个浏览器工作台连接；新浏览器接管时旧浏览器收到 `browser_takeover` 并断开。
- 2026-05-08 补充：实现策略采用“yepanywhere 母版迁移 + 非目标裁剪”。
- 对 yepanywhere 已有核心能力（session/process/queue/subscription/provider）优先按同构逻辑落地，不新增自定义协议分叉。
- 对非目标能力（relay、推送、多租户安全体系、移动端设备桥接）明确不做，避免范围扩散。
- 2026-05-08 补充：`codex_exec` 已废弃，Codex 统一走 `codex_app_server`。

## 阶段闸门总览

| 阶段 | 目标 | 用户核验方式 |
|---|---|---|
| 0 | 本地工程骨架和启动脚本 | 已完成：`bash scripts/dev/check-env.sh` 通过 |
| 1 | agent-dialog fake provider 可单独运行 | 已完成：`curl /healthz`、SSE fake 事件和单浏览器接管可用 |
| 2 | control-plane 本地 fake sandbox API 闭环 | 已完成：`POST /projects`、`POST /session` 返回 `ProjectSessionView` |
| 3 | Web 项目管理首页和工作台静态/Mock 可用 | 已完成：浏览器可创建项目、进入工作台、看到三栏 |
| 4 | Web + control-plane + local agent-dialog 联调 | 已完成：进入项目即创建 session，发送消息看到 fake SSE |
| 5 | OpenSandbox official SDK 接入 | 已完成：SDK 接入、Docker 镜像验证、真实 OpenSandbox lifecycle smoke 通过 |
| 6 | Codex/Claude provider 最小真实链路 | 本地 Codex/Claude provider smoke 通过；Docker/OpenSandbox 集成按本地通过后再执行 |
| 7 | 收尾、文档、handover 和验收脚本 | 一条命令跑 smoke，README 有清晰验收路径 |

## 已完成记录

截至 2026-05-07，当前分支 `codex/redesign-implementation-plan-20260506` 已完成 Task 0 到 Task 5。

| 阶段 | 完成提交 | 结果 |
|---|---|---|
| Task 0 | `43bb4c9 chore: add local dev environment scripts` | 新增 `.env.example`、`scripts/with-env.sh`、`scripts/dev/check-env.sh`，本地 JDK 21 检查链路可用。 |
| Task 1 | `a0cc9dc feat(agent-dialog): add fake provider runtime` | `apps/agent-dialog` 可创建 session、收消息、输出 fake SSE 事件。 |
| Task 2 | `32490c6 feat(control-plane): add project session fake sandbox flow`、`7b7f544 refactor(control-plane): use java 21 and split session packages` | `apps/control-plane` 完成 Java 21 多模块 fake sandbox API 闭环。 |
| Task 3 | `2436e95 feat(web): add project management workspace`、`67dc304 fix(web): listen to named agent sse events`、`d4eae7e fix(web): stabilize workspace session loading` | `apps/web` 完成项目管理、项目工作台、进入工作台创建/恢复 session、直连 agent-dialog SSE。 |
| Task 4 | `e662e1c fix(web): keep takeover state after sse closes`、`ed2cf06 fix(agent-dialog): allow browser sse cors`、`c49fce2 test(web): complete single browser takeover flow` | 完成单项目单浏览器接管验收，修复浏览器 EventSource CORS 和 takeover 状态覆盖问题。 |
| Task 5 | `53b3acc feat(control-plane): add opensandbox sdk adapter`、`5dbc208 fix(agent-dialog): run opensandbox image with tsx`、本次 OpenSandbox smoke 修正待提交 | `control-plane-opensandbox` 已接入 `com.alibaba.opensandbox:sandbox:1.0.10`；默认 sandbox 镜像切到 `sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2`；真实 OpenSandbox lifecycle smoke 已返回真实 `opensandboxId` 和 sandbox endpoint。 |

已完成阶段的验证命令：

```bash
bash scripts/dev/check-env.sh
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
```

当前已知边界：

- Codex/Claude provider 最小真实链路已接入本地调试模式；Web/OpenSandbox 默认环境是否使用真实 provider 取决于对应 project provider 和 sandbox 镜像。
- 真实 OpenSandbox lifecycle 已通过；默认 `code-interpreter` 镜像不内置本项目 `agent-dialog`，完整 agent-dialog `/healthz` 与 session 创建仍需后续派生镜像或启动编排。
- `control-plane` 和 `agent-dialog` 当前使用内存态；重启服务后旧 project/session 可能失效。
- agent-dialog 重启后 `SESSION_NOT_FOUND` 的自动恢复逻辑尚未实现，后续 Task 5/Task 7 需要补齐。
- 右侧运行预览和真实文件树仍为占位。

## 文件结构规划

### 根目录

- Create: `scripts/with-env.sh`
- Create: `scripts/dev/check-env.sh`
- Create: `.env.example`
- Create: `examples/smoke-local-fake.sh`
- Create: `examples/smoke-opensandbox.sh`
- Modify: `README.md`

### `apps/agent-dialog`

- Create: `apps/agent-dialog/package.json`
- Create: `apps/agent-dialog/tsconfig.json`
- Create: `apps/agent-dialog/vitest.config.ts`
- Create: `apps/agent-dialog/src/index.ts`
- Create: `apps/agent-dialog/src/server.ts`
- Create: `apps/agent-dialog/src/config.ts`
- Create: `apps/agent-dialog/src/routes/health-routes.ts`
- Create: `apps/agent-dialog/src/routes/session-routes.ts`
- Create: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Create: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Create: `apps/agent-dialog/src/sessions/message-queue.ts`
- Create: `apps/agent-dialog/src/sessions/replay-buffer.ts`
- Create: `apps/agent-dialog/src/sessions/event-bus.ts`
- Create: `apps/agent-dialog/src/sessions/session-subscription.ts`
- Create: `apps/agent-dialog/src/providers/provider-adapter.ts`
- Create: `apps/agent-dialog/src/providers/fake-provider.ts`
- Create: `apps/agent-dialog/src/providers/provider-registry.ts`
- Create: `apps/agent-dialog/src/events/agent-event.ts`
- Create: `apps/agent-dialog/src/events/sse-writer.ts`
- Create: `apps/agent-dialog/src/security/auth.ts`
- Create: `apps/agent-dialog/tests/*.test.ts`

### `apps/control-plane`

- Create: `apps/control-plane/pom.xml`
- Create: `apps/control-plane/control-plane-app/pom.xml`
- Create: `apps/control-plane/control-plane-common/pom.xml`
- Create: `apps/control-plane/control-plane-postgres-mybatis/pom.xml`
- Create: `apps/control-plane/control-plane-sandbox-core/pom.xml`
- Create: `apps/control-plane/control-plane-opensandbox/pom.xml`
- Create: `apps/control-plane/control-plane-agent-session/pom.xml`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/*.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/dto/*.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/common/*.java`
- Create: `apps/control-plane/control-plane-postgres-mybatis/src/main/resources/db/migration/V1__init.sql`
- Create: `apps/control-plane/control-plane-postgres-mybatis/src/main/resources/mapper/*.xml`
- Create: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/*.java`
- Create: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/*.java`
- Create: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/*.java`
- Create: `apps/control-plane/**/src/test/java/**/*.java`

### `apps/web`

- Create: `apps/web/package.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/components.json`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/app.tsx`
- Create: `apps/web/src/pages/project-management-page.tsx`
- Create: `apps/web/src/pages/project-workspace-page.tsx`
- Create: `apps/web/src/components/project/project-create-dialog.tsx`
- Create: `apps/web/src/components/project/project-card-grid.tsx`
- Create: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Create: `apps/web/src/components/files/workspace-files-panel.tsx`
- Create: `apps/web/src/components/preview/runtime-preview-placeholder.tsx`
- Create: `apps/web/src/lib/api/control-plane-client.ts`
- Create: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/lib/agent-events/event-types.ts`
- Create: `apps/web/src/lib/agent-events/event-reducer.ts`
- Create: `apps/web/src/hooks/use-project-workspace-session.ts`
- Create: `apps/web/src/hooks/use-agent-session-stream.ts`
- Create: `apps/web/src/**/*.test.ts(x)`

---

## Task 0: 本地开发环境与脚本（已完成）

**Files:**
- Create: `scripts/with-env.sh`
- Create: `scripts/dev/check-env.sh`
- Create: `.env.example`
- Modify: `README.md`

- [x] **Step 0.1: 创建 `.env.example`**

```dotenv
CONTROL_PLANE_PORT=8080
WEB_PORT=5173
AGENT_DIALOG_PORT=8787
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/vibe_work
DATABASE_USERNAME=vibe_work
DATABASE_PASSWORD=vibe_work
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081
OPEN_SANDBOX_API_KEY=
OPEN_SANDBOX_USE_SERVER_PROXY=false
AGENT_DIALOG_TOKEN=
AGENT_DIALOG_IMAGE=sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2
VIBE_WORK_FAKE_SANDBOX=true
```

- [x] **Step 0.2: 创建 `scripts/with-env.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

exec "$@"
```

- [x] **Step 0.3: 创建 `scripts/dev/check-env.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "missing: $1"
    exit 1
  fi
}

need java
need mvn
need node
need pnpm
need docker

echo "java: $(java -version 2>&1 | head -n 1)"
echo "mvn: $(mvn -version | head -n 1)"
echo "node: $(node --version)"
echo "pnpm: $(pnpm --version)"
echo "docker: $(docker --version)"
echo "ok"
```

- [x] **Step 0.4: 验证环境**

Run:

```bash
chmod +x scripts/with-env.sh scripts/dev/check-env.sh
bash scripts/dev/check-env.sh
```

Expected:

```text
java: <installed java version>
mvn: <installed maven version>
node: <installed node version>
pnpm: <installed pnpm version>
docker: <installed docker version>
ok
```

- [x] **Step 0.5: 提交阶段 0**

```bash
git add .env.example scripts/with-env.sh scripts/dev/check-env.sh README.md
git commit -m "chore: add local dev environment scripts"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户运行 `bash scripts/dev/check-env.sh`，看到 `ok`。

---

## Task 1: agent-dialog fake provider 可运行（已完成）

**Files:**
- Create: `apps/agent-dialog/**`
- Test: `apps/agent-dialog/tests/message-queue.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 1.1: 初始化 TypeScript 服务**

Run:

```bash
mkdir -p apps/agent-dialog/src apps/agent-dialog/tests
pnpm --dir apps/agent-dialog init
```

`apps/agent-dialog/package.json` 必须包含：

```json
{
  "name": "@vibework/agent-dialog",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@fastify/cors": "^10.0.1",
    "fastify": "^5.2.1",
    "nanoid": "^5.0.9",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@types/node": "^22.10.2",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

- [x] **Step 1.2: 先写 MessageQueue 测试**

`apps/agent-dialog/tests/message-queue.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { MessageQueue } from "../src/sessions/message-queue";

describe("MessageQueue", () => {
  it("delivers a pushed message to a waiting generator", async () => {
    const queue = new MessageQueue<string>();
    const iterator = queue.generator();
    const pending = iterator.next();

    queue.push("hello");

    await expect(pending).resolves.toEqual({ value: "hello", done: false });
  });

  it("ends the generator after close", async () => {
    const queue = new MessageQueue<string>();
    const iterator = queue.generator();
    queue.close("done");

    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });
});
```

- [x] **Step 1.3: 运行失败测试**

Run:

```bash
pnpm --dir apps/agent-dialog test
```

Expected: FAIL，因为 `MessageQueue` 尚未实现。

- [x] **Step 1.4: 实现 `MessageQueue`**

`apps/agent-dialog/src/sessions/message-queue.ts`:

```ts
type Resolver<T> = (value: IteratorResult<T>) => void;

export class MessageQueue<T> {
  private items: T[] = [];
  private waiters: Resolver<T>[] = [];
  private closed = false;

  push(item: T): number {
    if (this.closed) {
      throw new Error("QUEUE_CLOSED");
    }

    const waiter = this.waiters.shift();
    if (waiter) {
      waiter({ value: item, done: false });
      return this.items.length;
    }

    this.items.push(item);
    return this.items.length;
  }

  async *generator(): AsyncGenerator<T> {
    while (true) {
      if (this.items.length > 0) {
        yield this.items.shift() as T;
        continue;
      }

      if (this.closed) {
        return;
      }

      const next = await new Promise<IteratorResult<T>>((resolve) => {
        this.waiters.push(resolve);
      });

      if (next.done) {
        return;
      }

      yield next.value;
    }
  }

  close(_reason?: string): void {
    this.closed = true;
    const waiters = this.waiters.splice(0);
    for (const waiter of waiters) {
      waiter({ value: undefined, done: true });
    }
  }
}
```

- [x] **Step 1.5: 实现 fake provider、session 和 SSE**

最低验收接口：

```text
GET  /healthz
POST /v1/sessions
GET  /v1/sessions/{sessionId}
POST /v1/sessions/{sessionId}/messages
GET  /v1/sessions/{sessionId}/events/stream?browserClientId=browser_demo
```

Fake provider 收到消息后必须发出：

```text
connected
run_started
user_message
assistant_delta
assistant_message
complete
```

第二个浏览器连接同一 session 时，旧 SSE 必须收到：

```text
browser_takeover
```

- [x] **Step 1.6: 验证 agent-dialog**

Terminal A:

```bash
pnpm --dir apps/agent-dialog install
pnpm --dir apps/agent-dialog dev
```

Terminal B:

```bash
curl http://127.0.0.1:8787/healthz
curl -s -X POST http://127.0.0.1:8787/v1/sessions \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_demo","agentSessionId":"as_demo","provider":"codex","runnerMode":"codex_app_server","workspacePath":"/tmp/project_demo"}'
```

Expected:

```json
{"status":"ok","service":"agent-dialog"}
```

and a JSON response containing `agentDialogSessionId`.

- [x] **Step 1.7: 提交阶段 1**

```bash
git add apps/agent-dialog
git commit -m "feat(agent-dialog): add fake provider runtime"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户能本地启动 agent-dialog，并通过 curl 看到 fake SSE 事件。

---

## Task 2: control-plane 本地 fake sandbox API 闭环（已完成）

**Files:**
- Create: `apps/control-plane/**`
- Test: `apps/control-plane/**/AgentSessionServiceTest.java`
- Test: `apps/control-plane/**/ProjectControllerTest.java`

- [x] **Step 2.1: 创建 Maven 多模块骨架**

Run:

```bash
mkdir -p apps/control-plane
```

根 `apps/control-plane/pom.xml` 必须包含模块：

```xml
<modules>
  <module>control-plane-common</module>
  <module>control-plane-postgres-mybatis</module>
  <module>control-plane-sandbox-core</module>
  <module>control-plane-opensandbox</module>
  <module>control-plane-agent-session</module>
  <module>control-plane-app</module>
</modules>
```

- [x] **Step 2.2: 建立数据库 migration**

`V1__init.sql` 必须创建：

```sql
create table vw_projects (
  project_id varchar(64) primary key,
  name varchar(128) not null,
  description text,
  provider varchar(32) not null,
  runner_mode varchar(64) not null,
  workspace_key varchar(128) not null,
  status varchar(32) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table vw_agent_sessions (
  agent_session_id varchar(64) primary key,
  project_id varchar(64) not null unique,
  provider varchar(32) not null,
  runner_mode varchar(64) not null,
  agent_dialog_session_id varchar(128),
  external_session_id varchar(256),
  session_status varchar(32) not null,
  last_error text,
  last_active_at timestamptz,
  active_browser_client_id varchar(128),
  browser_connected_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table vw_sandbox_bindings (
  binding_id varchar(64) primary key,
  project_id varchar(64) not null unique,
  agent_session_id varchar(64) not null,
  opensandbox_id varchar(128),
  agent_dialog_base_url text,
  workspace_path text not null,
  sandbox_status varchar(32) not null,
  expires_at timestamptz,
  last_error text,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
```

- [x] **Step 2.3: 先实现 fake sandbox profile**

`VIBE_WORK_FAKE_SANDBOX=true` 时，`SandboxGateway.create()` 不调用 OpenSandbox，只返回：

```json
{
  "sandboxId": "fake-sandbox-project_demo",
  "status": "ready",
  "agentDialogBaseUrl": "http://127.0.0.1:8787",
  "expiresAt": "now + 1 hour"
}
```

- [x] **Step 2.4: 实现 API**

最低验收接口：

```text
GET  /healthz
POST /projects
GET  /projects
GET  /projects/{projectId}
POST /projects/{projectId}/session
GET  /projects/{projectId}/session
GET  /projects/{projectId}/files
GET  /projects/{projectId}/files/read
```

`POST /projects` 请求：

```json
{
  "name": "Todo App",
  "description": "A small task tracker",
  "provider": "codex"
}
```

`GET /projects` 必须返回 `sandboxStatus=not_started`。

`POST /projects/{projectId}/session` 请求：

```json
{
  "browserClientId": "browser_demo"
}
```

响应必须包含 `ProjectSessionView` 和 `browserLease`。

- [x] **Step 2.5: 验证 control-plane fake 闭环**

Terminal A:

```bash
pnpm --dir apps/agent-dialog dev
```

Terminal B:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

Terminal C:

```bash
curl http://127.0.0.1:8080/healthz
curl -s -X POST http://127.0.0.1:8080/projects \
  -H 'content-type: application/json' \
  -d '{"name":"Todo App","description":"demo","provider":"codex"}'
curl -s http://127.0.0.1:8080/projects
curl -s -X POST http://127.0.0.1:8080/projects/<projectId>/session \
  -H 'content-type: application/json' \
  -d '{"browserClientId":"browser_demo"}'
```

Expected:

- `/healthz` returns `ok`.
- `/projects` list contains `sandboxStatus=not_started`.
- `/session` returns `sandboxStatus=ready`, `agentDialogPublicBaseUrl=http://127.0.0.1:8787`, `runtimeAccess.authMode=none`.

- [x] **Step 2.6: 提交阶段 2**

```bash
git add apps/control-plane
git commit -m "feat(control-plane): add project session fake sandbox flow"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户能用 curl 创建项目、打开 session，并看到 control-plane 自动创建 agent-dialog session。

---

## Task 3: Web 项目管理首页和工作台（已完成）

**Files:**
- Create: `apps/web/**`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`
- Test: `apps/web/src/**/*.test.tsx`

- [x] **Step 3.1: 创建 Vite React 项目并初始化 shadcn/ui**

Run:

```bash
pnpm create vite apps/web --template react-ts
pnpm --dir apps/web install
pnpm --dir apps/web dlx shadcn@latest init
pnpm --dir apps/web dlx shadcn@latest add button card sidebar tabs badge dialog sheet alert sonner skeleton tooltip separator scroll-area resizable input textarea select toggle-group field
```

- [x] **Step 3.2: 实现项目管理首页**

页面必须匹配参考图：

```text
docs/assets/web/2026-05-07-web-project-management-home-reference.png
```

功能：

- `新建项目` 弹窗。
- provider 在创建项目时选择。
- 项目卡片展示 `sandboxStatus`。
- 点击“打开项目”进入 `/projects/:projectId`。

- [x] **Step 3.3: 实现项目工作台**

页面必须匹配参考图：

```text
docs/assets/web/2026-05-07-web-project-workspace-reference.png
```

进入页面行为：

```text
generate browserClientId in sessionStorage
POST /projects/{projectId}/session
connect EventSource with browserClientId
enable composer after connected
```

右栏预览第一版只显示占位，不调用 preview API。

- [x] **Step 3.4: 实现事件 reducer**

必须支持：

```text
connected
run_started
user_message
assistant_delta
assistant_message
tool_started
tool_output
file_changed
approval_requested
approval_resolved
deferred_queue_changed
error
complete
heartbeat
replay_gap
browser_takeover
```

`browser_takeover` 后 UI 必须关闭 EventSource、禁用 composer、显示“该项目已在另一个浏览器中打开”。

- [x] **Step 3.5: 验证 Web**

Terminal A:

```bash
pnpm --dir apps/agent-dialog dev
```

Terminal B:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

Terminal C:

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

Browser:

```text
http://127.0.0.1:5173
```

Expected:

- 创建项目时选择 `codex` 或 `claude`。
- 项目卡片显示 `未启动`。
- 点击打开项目后自动进入连接中。
- 连接成功后 composer 可输入。
- 发送消息后看到 fake assistant 流式返回。
- 右栏显示预览占位。

- [x] **Step 3.6: 提交阶段 3**

```bash
git add apps/web
git commit -m "feat(web): add project management workspace"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户打开 `http://127.0.0.1:5173`，完成创建项目、进入工作台、发送消息、查看 fake 回复。

---

## Task 4: 单项目单浏览器接管验收（已完成）

**Files:**
- Modify: `apps/agent-dialog/src/sessions/session-subscription.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Test: `apps/agent-dialog/tests/session-subscription.test.ts`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`

- [x] **Step 4.1: 写 agent-dialog 接管测试**

测试流程：

```text
browser A subscribes session
browser B subscribes same session
browser A receives browser_takeover
browser A connection closes
browser B remains connected
```

- [x] **Step 4.2: 写 Web reducer 测试**

输入：

```json
{ "type": "browser_takeover", "payload": { "browserClientId": "browser_b" } }
```

期望：

```text
connectionState = "closed"
composerDisabled = true
system message = "该项目已在另一个浏览器中打开"
```

- [x] **Step 4.3: 本地双浏览器验收**

Run:

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

Browser A:

```text
http://127.0.0.1:5173/projects/<projectId>
```

Browser B:

```text
http://127.0.0.1:5173/projects/<projectId>
```

Expected:

- Browser B 正常连接。
- Browser A 显示“该项目已在另一个浏览器中打开”。
- Browser A composer 禁用。

- [x] **Step 4.4: 提交阶段 4**

```bash
git add apps/agent-dialog apps/web
git commit -m "feat: enforce single browser project workspace"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户用两个浏览器窗口打开同一项目，后打开的接管，先打开的断开。

---

## Task 5: OpenSandbox official SDK 接入

**Files:**
- Modify: `apps/control-plane/control-plane-opensandbox/**`
- Create: `deploy/opensandbox/agent-dialog.Dockerfile`
- Create: `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`
- Create: `deploy/opensandbox/start-agent-dialog-code-interpreter.sh`
- Create: `examples/smoke-opensandbox.sh`

- [x] **Step 5.1: 保留 fake sandbox profile**

`VIBE_WORK_FAKE_SANDBOX=true` 继续可用，确保没有 OpenSandbox 的机器仍能验收前端和 control-plane。

- [x] **Step 5.2: 接入 OpenSandbox JVM SDK**

约束：

- 只能在 `control-plane-opensandbox` 使用 `com.alibaba.opensandbox:sandbox`。
- Controller、service、common 不允许出现 OpenSandbox SDK 类型。
- 不手写 OpenSandbox lifecycle/file/command/endpoint HTTP。

- [x] **Step 5.3: 构建 agent-dialog sandbox 镜像**

第一版 OpenSandbox 默认 sandbox 镜像使用：

```text
sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2
```

`deploy/opensandbox/agent-dialog.Dockerfile` 保留为 agent-dialog 自定义镜像验证资产。

完整 OpenSandbox Docker runtime smoke 使用派生镜像：

```text
vibe-work/agent-dialog-code-interpreter:local
```

该派生镜像基于默认 `code-interpreter:v1.0.2`，额外 baked in `apps/agent-dialog`。OpenSandbox Docker runtime 当前会代理 `8080` 和 `44772`，因此完整 smoke 通过 SDK env 将 `agent-dialog` 运行端口设置为 `8080`。

Run:

```bash
docker build -f deploy/opensandbox/agent-dialog.Dockerfile -t vibe-work/agent-dialog:local .
docker build -f deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile -t vibe-work/agent-dialog-code-interpreter:local .
```

Expected:

```text
Successfully tagged vibe-work/agent-dialog:local
```

- [x] **Step 5.4: 真实 OpenSandbox smoke**

Run:

```bash
bash ./scripts/with-env.sh ./examples/smoke-opensandbox.sh
```

默认 smoke 只验证 OpenSandbox lifecycle：control-plane 通过 SDK 创建真实 sandbox，并返回真实 `opensandboxId` 与 sandbox endpoint。若要强制验证 sandbox 内 `agent-dialog /healthz`，control-plane 需使用 direct endpoint 模式启动：

```bash
VIBE_WORK_FAKE_SANDBOX=false \
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081 \
OPEN_SANDBOX_USE_SERVER_PROXY=false \
AGENT_DIALOG_IMAGE=vibe-work/agent-dialog-code-interpreter:local \
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh \
AGENT_DIALOG_PORT=8080 \
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

再执行：

```bash
VIBE_WORK_FAKE_SANDBOX=false \
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081 \
OPEN_SANDBOX_USE_SERVER_PROXY=false \
AGENT_DIALOG_IMAGE=vibe-work/agent-dialog-code-interpreter:local \
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh \
AGENT_DIALOG_PORT=8080 \
bash ./scripts/with-env.sh ./examples/smoke-opensandbox.sh --require-agent-dialog
```

Expected:

- control-plane 调 OpenSandbox 创建 sandbox。
- sandbox 内 agent-dialog `/healthz` ready。
- `POST /projects/{projectId}/session` 返回真实 `opensandboxId` 和 `agentDialogPublicBaseUrl`。
- Web 能拿到该 `agentDialogPublicBaseUrl`。
- control-plane 会对 `agent-dialog /v1/sessions` 做短重试，避免 sandbox 刚创建时 agent-dialog 尚未 ready 导致误失败。

- [x] **Step 5.5: 提交阶段 5**

```bash
git add apps/control-plane deploy examples
git commit -m "feat(control-plane): add opensandbox sdk adapter"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户启动 OpenSandbox 本地服务后，能用 smoke 脚本创建真实 sandbox。

---

## Task 6: Codex/Claude provider 最小真实链路

**Files:**
- Create: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Create: `apps/agent-dialog/src/providers/claude-provider.ts`
- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`
- Test: `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- Test: `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`

**调试原则:**

Task 6 的 provider 开发必须先走本地调试闭环，再做 Docker / OpenSandbox 集成验收。

```text
contract test
  -> 本地 agent-dialog + 本机 codex/claude
  -> Web SSE 验证
  -> 重建 agent-dialog-code-interpreter 镜像
  -> OpenSandbox smoke
```

说明：

- 修改 `agent-dialog` provider 代码后，不立即重建 sandbox 镜像。
- Codex 先用本机 `codex app-server --listen stdio://` 调试，Claude 先用本机 Claude CLI/SDK 调试。
- Docker 只验证镜像内安装、PATH、启动脚本、OpenSandbox endpoint 和容器运行环境。
- 如果本地链路未通过，不进入 Docker smoke。

- [x] **Step 6.1: 先用 fake process / fake SDK 写 contract test**

Codex contract 必须验证：

```text
user input -> run_started -> assistant_delta -> assistant_message -> complete
```

已完成：`CodexAppServerProvider` 使用 fake runner 验证 JSON-RPC 事件 normalizer 和 `workspacePath` 传递。

Claude contract 必须验证：

```text
user input -> run_started -> assistant_delta -> tool event if present -> complete
```

- [x] **Step 6.2: CodexProvider 最小实现**

第一版使用 `codex_app_server`，要求：

- cwd 固定为 `workspacePath`。
- 输出转为 `AgentEvent`，不直接透传原始 provider JSON。
- 不支持透明 diff 时，`file_changed.visibility = "opaque"`。

- `CodexAppServerProvider` 负责 contract 和 JSON-RPC 事件 normalizer。
- `SpawnCodexAppServerRunner` 负责启动 `codex app-server --listen stdio://` 并驱动 `initialize -> thread/start|resume -> turn/start`。
- `CODEX_BINARY` 可指定本机 Codex 二进制；`CODEX_SANDBOX_MODE` 可覆盖 sandbox mode，本地 smoke 推荐先用 `read-only`，真实写文件链路再切回默认 `workspace-write`。
- `provider-registry` 在 `provider=codex && runnerMode=codex_app_server` 时返回真实 `CodexAppServerProvider`。
- `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile` 安装 `@openai/codex@0.128.0`。
- 第一版不做完整 approval UI、token usage 和透明 diff；先打通 app-server 最小链路。
- 2026-05-08 补充：按 yepanywhere 会话复用模型，`codex_app_server` 已提取 `threadId` 作为 `externalSessionId`，并在后续消息中调用 `thread/resume`。

- [x] **Step 6.3: ClaudeProvider 最小实现**

第一版使用 `@anthropic-ai/claude-agent-sdk`，要求：

- cwd 固定为 `workspacePath`。
- 支持 streaming。
- 支持 AbortController interrupt。
- tool approval 映射为 `approval_requested`。

已完成：

- `apps/agent-dialog/src/providers/claude-provider.ts` 使用官方 `@anthropic-ai/claude-agent-sdk@0.2.132`。
- SDK `query()` 固定传入 `cwd=workspacePath`、`includePartialMessages=true`。
- 默认 `CLAUDE_PERMISSION_MODE=dontAsk`，避免本地 smoke 阶段卡在交互式权限弹窗；后续 approval 阶段再接入 `canUseTool`。
- partial `stream_event` 转为 `assistant_delta`，最终 `assistant` message 转为 `assistant_message`。
- `session_id` 转为 `externalSessionId` 输出到 `assistant_message/complete`。
- 2026-05-08 补充：`DialogProcess` 会保存该 `externalSessionId`，后续 Claude 消息通过 SDK `options.resume` 复用原生 Claude session。
- `@anthropic-ai/claude-agent-sdk` 要求 `zod@^4`，本阶段将 `apps/agent-dialog` 的 `zod` 升级到 `4.4.3`。

- [x] **Step 6.3.1: 按 yepanywhere 修正 provider 原生 session 复用**

触发问题：

- Web 工作台同一个项目连续发多条消息时，provider 侧会出现多个真实会话；yepanywhere 不会这样。

对照 yepanywhere：

- `Supervisor.resumeSession()` 先查已有 process，有就 `queueMessage()`。
- `Process` 保存 SDK 真实 `session_id`。
- Claude 使用 SDK `resume`。
- Codex app-server 使用 `thread/resume`。

本项目已完成：

- `apps/agent-dialog/src/sessions/dialog-process.ts` 保存 `externalSessionId`，后续 provider run 传入该值，并串行执行 turn。
- `apps/agent-dialog/src/providers/codex-app-server-provider.ts` 从 `threadId` 提取 `externalSessionId`，后续消息传入 `resumeSessionId`。
- `SpawnCodexAppServerRunner` 支持 `thread/resume`。
- `apps/agent-dialog/src/providers/claude-provider.ts` 将 `externalSessionId` 传给 SDK `options.resume`。
- 新增 `apps/agent-dialog/tests/sessions/dialog-process.test.ts`，验证第二条消息复用第一条拿到的 provider session id。
- 更新 Codex/Claude provider contract test，验证 `externalSessionId/resumeSessionId` 传递。

验证命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog build
```

- [x] **Step 6.4: 本地真实 provider smoke**

本阶段遵循本地优先调试，不在每次 provider 修改后重建 Docker 镜像。

验证命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog build
```

本地 Codex 直接命令：

```bash
mkdir -p /tmp/vibe-work-codex-local-debug
/opt/homebrew/bin/codex app-server --listen stdio://
```

观察到 agent-dialog 通过 JSON-RPC 收到并处理 `thread/start|thread/resume`、`turn/start`、`item/agentMessage/delta`、`turn/completed`。

本地 `agent-dialog` smoke：

```bash
CODEX_BINARY=/opt/homebrew/bin/codex \
CODEX_SANDBOX_MODE=read-only \
CLAUDE_PERMISSION_MODE=dontAsk \
AGENT_DIALOG_HOST=127.0.0.1 \
AGENT_DIALOG_PORT=8789 \
pnpm --dir apps/agent-dialog dev
```

Codex session smoke：

- provider: `codex`
- runnerMode: `codex_app_server`
- workspace path: `/tmp/vibe-work-codex-local-debug`
- events observed: `run_started`、`user_message`、`assistant_delta=OK`、`assistant_message=OK`、`complete`
- interrupt tested: 未测，留给后续控制命令阶段
- approval tested: 未测，留给后续 approval 阶段

Claude session smoke：

- provider: `claude`
- runnerMode: `claude_sdk`
- binary/sdk version: `claude 2.1.132`、`@anthropic-ai/claude-agent-sdk 0.2.132`
- workspace path: `/tmp/vibe-work-claude-local-debug`
- events observed: `run_started`、`user_message`、`assistant_delta=OK`、`assistant_message=OK`、`complete`
- externalSessionId observed: `58f4434e-807a-45d8-b1ac-bbf76097a055`
- interrupt tested: 未测，留给后续控制命令阶段
- approval tested: 未测，留给后续 approval 阶段

如果缺少 key 或 provider binary，summary 必须明确写：

```text
真实 provider smoke 未执行：缺少 <具体项>。
替代验证：fake provider contract test 已通过。
恢复命令：<具体命令>
```

- [ ] **Step 6.5: 提交阶段 6**

```bash
git add apps/agent-dialog docs/summaries docs/handover
git commit -m "feat(agent-dialog): add provider contract adapters"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 至少 fake provider 端到端一直可用；有凭证时至少一个真实 provider 能完成 smoke。

---

## Task 7: Web Agent Dialog 控制台增强

**Files:**
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

**目标:**

参考 yepanywhere 的实时监督体验，把左侧 `AgentDialogPanel` 从普通聊天框升级为轻量 Agent 控制台。第一版只做 MVP 控制面，不做技能市场、远程移动端、复杂鉴权和完整 approval 后端。

- [x] **Step 7.0: 对标实现调研与文档沉淀**

实现要求：

- 参照 yepanywhere 已实现能力，补齐以下功能的实现方式说明：权限模式、模型选择、思考过程展示、中断、回车发送、附件上传、历史消息、`/` 工具唤起、上下文空间展示。
- 继续补齐 composer 工具栏按钮语义：权限模式、附件、thinking toggle、语音输入、slash commands、`/model`、context usage、queue、send、stop、pending approval。
- 在 `docs/superpowers/specs/2026-05-06-web-react-shadcn-implementation-design.md` 增加专门章节，包含参考源码路径、交互规则和本项目 MVP 落地约束。
- 文档说明必须可直接映射为后续 Task 7.x 的开发与验收清单。

- [x] **Step 7.1: 本地 Web 联调 workspace 覆盖**

本地 Web 直连宿主机 `agent-dialog` 时，不使用容器路径 `/workspace/projects/<projectId>`。

实现要求：

- Web 支持 `VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects`。
- 进入项目 `POST /projects/{projectId}/session` 时，如果配置了 `VITE_AGENT_WORKSPACE_ROOT`，传入 `workspacePath=<root>/<projectId>`。
- `agent-dialog` provider 启动前确保 `workspacePath` 目录存在。
- 该能力只用于本地 provider 调试；OpenSandbox 容器内仍使用 `/workspace/projects/<projectId>`。

- [x] **Step 7.2: 等待、错误和运行状态卡片**

实现要求：

- `run_started` 后展示“Agent 正在思考/执行”。
- 收到首个 `assistant_delta` 或 `assistant_message` 后收起纯等待提示。
- `error` 展示真实错误原因，不再只显示“重连中”。
- `complete` 后把 assistant streaming 状态置为完成，composer 恢复可输入。
- `browser_takeover` 保持禁用 composer，并展示接管提示。

- [x] **Step 7.3: 上下文空间展示**

实现要求：

- `SessionRuntimeState` 增加 `contextUsage`。
- `status.context` 或 `complete.context` 到达时更新上下文空间。
- 如果 provider 没有返回 usage，显示“等待模型返回上下文信息”，不能伪造 token。
- UI 显示 used/total/remaining/remainingPercent，source 可显示为 `provider`、`estimated`、`unknown`。

- [ ] **Step 7.4: 模型选择**

实现要求：

- 项目 provider 创建后不可改；model 是当前会话或当前消息参数。
- Codex 项目展示 `default`、`gpt-5.5`、`gpt-5.4`、`gpt-5.4-mini`。
- Claude 项目展示 `default`、`sonnet`、`opus`。
- 如果后续 agent-dialog 返回 `availableModels`，优先使用服务端列表，前端静态列表作为 fallback。
- 发送消息时把 `model` 写入 agent-dialog message request。

- [ ] **Step 7.5: 技能选择**

实现要求：

- 技能是当前消息上下文，不改变项目 provider。
- 第一版静态技能：`frontend`、`debugging`、`code-review`、`docs`、`test`。
- UI 使用紧凑 `ToggleGroup` 或多选标签，不占用过多对话空间。
- 发送消息时把 `skills` 数组写入 agent-dialog message request。
- agent-dialog 第一版可以将 skills 转成 prompt context；后续再映射到 Codex/Claude 原生 skills。

- [ ] **Step 7.6: 用户确认卡片**

实现要求：

- `approval_requested` 展示确认卡片，包含工具/命令/文件摘要和风险说明。
- 后端 approval API 未完成前，按钮必须明确显示“确认接口待接入”，不能假装允许/拒绝已生效。
- `approval_resolved` 更新卡片状态。
- `waiting_approval` 时提示后续输入会进入 deferred queue。

- [ ] **Step 7.7: 验证**

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

人工验收：

```text
VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
打开 Web，新建 Codex 项目，发送“只回复 OK，不要其他内容。”
左侧控制台展示等待提示、真实 OK 回复、complete 后恢复输入。
错误场景能展示真实错误原因。
```

- [ ] **Step 7.8: 提交阶段 7**

```bash
git add apps/web apps/agent-dialog docs/superpowers docs/summaries docs/handover README.md
git commit -m "feat(web): enhance agent dialog control panel"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户可以在 Web 左侧看到 agent 等待、错误、上下文空间、模型选择、技能选择和 approval 占位，不再只能看到普通聊天消息或笼统“重连中”。

---

## Task 8: 一键验收脚本、文档和交付

**Files:**
- Create: `examples/smoke-local-fake.sh`
- Create: `docs/summaries/YYYY-MM-DD-mvp-implementation-summary.md`
- Create: `docs/handover/YYYY-MM-DD-mvp-handover.md`
- Modify: `README.md`

- [ ] **Step 8.1: 创建本地 fake 一键 smoke**

`examples/smoke-local-fake.sh` 必须验证：

```text
agent-dialog health
control-plane health
POST /projects
GET /projects sandboxStatus=not_started
POST /projects/{projectId}/session
agent-dialog SSE connected
POST /messages
assistant response complete
```

- [ ] **Step 8.2: README 写清楚用户验收路径**

README 必须包含：

```bash
cp .env.example .env
bash scripts/dev/check-env.sh
pnpm --dir apps/agent-dialog dev
bash scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

并说明：

```text
打开 http://127.0.0.1:5173
新建项目并选择 provider
打开项目
等待运行环境连接
发送一条消息
观察 fake assistant 回复
```

- [ ] **Step 8.3: 最终验证**

Run:

```bash
pnpm --dir apps/agent-dialog test
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web build
bash ./examples/smoke-local-fake.sh
```

Expected:

```text
all tests pass
smoke-local-fake ok
```

- [ ] **Step 8.4: 提交阶段 8**

```bash
git add README.md examples docs/summaries docs/handover
git commit -m "docs: add mvp validation handover"
git push origin codex/redesign-implementation-plan-20260506
```

**用户验收:** 用户按 README 启动三端服务，在浏览器完成创建项目、进入工作台、发送消息、看到 fake 回复。

---

## 用户控制点

每个阶段完成后都要暂停给用户验收，不自动跨过以下控制点：

1. 阶段 0 后：确认本地环境脚本 OK。
2. 阶段 1 后：确认 agent-dialog fake SSE OK。
3. 阶段 2 后：确认 control-plane curl API OK。
4. 阶段 3 后：确认 Web 页面和设计方向 OK。
5. 阶段 4 后：确认单项目单浏览器接管 OK。
6. 阶段 5 后：确认 OpenSandbox 创建真实 sandbox OK。
7. 阶段 6 后：确认 provider smoke OK。
8. 阶段 7 后：最终验收。

## 自检

- 覆盖项目管理首页、创建项目固定 provider、项目列表 DTO、进入工作台即创建 session/sandbox、单浏览器接管、预览延后、agent-dialog fake provider、control-plane fake sandbox、OpenSandbox SDK 和最终 smoke。
- 没有要求第一版实现集成管理、资源库、任务中心、真实预览、多租户鉴权或完整部署。
- 每个阶段都有用户可运行命令或可打开 URL。
- 每个阶段都有提交和 push 要求。
