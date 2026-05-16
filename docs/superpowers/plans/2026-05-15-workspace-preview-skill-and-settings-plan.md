# Workspace Preview Skill And Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 落地 `workspace-preview` 官方 Skill、Run Profile 存储/API、预览设置页三栏 UI，并让新标签页只在安装 `workspace-preview` 后展示预览入口。

**Architecture:** `workspace-preview` Skill 负责指导 AI 分析、运行、监管和修复 workspace 项目；`agent-dialog` 负责 `.agent-state/run-profiles/` 的配置事实、运行事实和后续进程监管；Web 通过 agent-dialog API 读取/保存 profile，并通过当前对话 session 触发 AI 验证和诊断。control-plane 不执行项目命令，只通过现有 Skill Center 分发 `workspace-preview` Skill。

**Tech Stack:** Fastify + TypeScript + Vitest、React + TanStack Query + shadcn/ui + lucide-react、Skill Center `.skills/index.yml`、JSON Run Profile store、Java control-plane Skill Center API。

---

日期：2026-05-15  
状态：已实施（2026-05-15）  
关联设计：

- `docs/superpowers/specs/2026-05-15-workspace-preview-skill-and-settings-design.md`
- `docs/superpowers/specs/2026-05-15-agent-dialog-skills-center-design.md`
- `docs/protocols/skill-center.md`

---

## 执行记录

2026-05-15 已完成第一版落地：

- 新增 `skills/workspace-preview` 中文 Skill 包。
- 新增 agent-dialog Run Profile store、browser API 和基础进程管理。
- 新增 Web Run Profile API/hook、Skill gating、预览设置 tab 和三栏设置页。
- 新增 `docs/protocols/workspace-preview.md` 与 `docs/runbooks/workspace-preview-smoke.md`。
- 验证通过：`pnpm --dir apps/agent-dialog typecheck`、`pnpm --dir apps/web typecheck`、`pnpm --dir apps/agent-dialog test -- run-profiles`、`pnpm --dir apps/web test`、`pnpm --dir apps/web build`。

---

## 1. 当前代码事实

1. Skill Center 第一版已提供 Web 技能弹窗、agent-dialog 安装接口和 control-plane Skill 管理接口。
2. Web 新标签页工具入口位于 `apps/web/src/components/tools/workspace-tool-hub.tsx`，当前 `developmentTools` 静态包含 `preview`。
3. Web 工作台入口位于 `apps/web/src/pages/project-workspace-page.tsx`，负责打开工具 tab、传入 `WorkspaceToolHub` 和 `RuntimePreviewPanel`。
4. Web 已有 `useAgentSkills` hook 和 `listSkills` / `installSkill` API，可复用来判断 `workspace-preview` 是否已安装。
5. agent-dialog session browser API 集中在 `apps/agent-dialog/src/routes/session-routes.ts`。
6. agent-dialog 持久化模式可参考 `RuntimeConfigStore`、`SessionMetadataStore`、`RuntimeStateStore`。
7. agent-dialog 目前没有 Run Profile store、Run Profile routes 或 profile process manager。
8. `workspace-preview` Skill 还未作为官方 Skill 包进入仓库。
9. 项目文档要求新增长期文档时登记到 README 或相关索引。

## 2. File Structure

### 2.1 Skill source

- Create: `skills/workspace-preview/SKILL.md`
  - 中文 Skill 正文，定义触发场景、工作流、硬性约束和输出要求。
- Create: `skills/workspace-preview/agents/openai.yaml`
  - Skill Center / UI 展示元数据。
- Create: `skills/workspace-preview/references/run-profile-schema.md`
  - Run Profile 字段、示例、校验规则。
- Create: `skills/workspace-preview/references/framework-detection.md`
  - 常见项目类型扫描规则。

### 2.2 agent-dialog

- Create: `apps/agent-dialog/src/run-profiles/run-profile-types.ts`
  - 定义 profile、index、runtime state、API 输入输出类型。
- Create: `apps/agent-dialog/src/run-profiles/run-profile-store.ts`
  - 读写 `.agent-state/run-profiles/index.json` 与 `runtime-state.json`。
- Create: `apps/agent-dialog/src/routes/run-profile-routes.ts`
  - 注册 Run Profile browser API。
- Modify: `apps/agent-dialog/src/server.ts`
  - 注册 `run-profile-routes`。
- Test: `apps/agent-dialog/tests/run-profiles/run-profile-store.test.ts`
- Test: `apps/agent-dialog/tests/run-profile-routes.test.ts`

### 2.3 web API and hooks

- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - 增加 Run Profile 类型和 API client。
- Create: `apps/web/src/hooks/use-run-profiles.ts`
  - 封装 profile list/save query 与 mutation。
- Test: `apps/web/src/hooks/use-run-profiles.test.tsx`

### 2.4 web tool hub and settings UI

- Modify: `apps/web/src/components/tools/workspace-tool-hub.tsx`
  - 根据 `workspace-preview` 安装状态隐藏/展示 `预览` 入口。
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
  - 拉取 skill 状态，传入 ToolHub；接入预览设置 tab。
- Create: `apps/web/src/components/preview/workspace-preview-settings-panel.tsx`
  - 三栏预览设置页。
- Create: `apps/web/src/components/preview/run-profile-form.tsx`
  - 中间 profile 表单。
- Create: `apps/web/src/components/preview/run-profile-status-panel.tsx`
  - 右侧运行状态和诊断入口。
- Test: `apps/web/tests/components/tools/workspace-tool-hub.test.tsx`
- Test: `apps/web/src/components/preview/workspace-preview-settings-panel.test.tsx`

### 2.5 docs

- Create: `docs/protocols/workspace-preview.md`
- Create: `docs/runbooks/workspace-preview-smoke.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`

---

## 3. Implementation Tasks

### Task 1: 新增 workspace-preview Skill 包

**Files:**
- Create: `skills/workspace-preview/SKILL.md`
- Create: `skills/workspace-preview/agents/openai.yaml`
- Create: `skills/workspace-preview/references/run-profile-schema.md`
- Create: `skills/workspace-preview/references/framework-detection.md`

- [ ] **Step 1: 创建中文 Skill 正文**

Create `skills/workspace-preview/SKILL.md`:

```markdown
---
name: workspace-preview
description: Use when a workspace project needs to be run, previewed, monitored, restarted, repaired, or given reusable run profiles, especially for repositories with multiple frontend, backend, docs, worker, or dependency services.
---

# Workspace Preview

## 使用场景

当用户需要运行、预览、重启、监管或修复当前 workspace 项目时使用本 Skill。复杂仓库中存在多个前端、后端、文档、worker 或依赖服务时必须使用。

## 硬性规则

1. 全部说明、推理摘要、默认提示词和引用文档使用中文；代码、命令、API 路径、配置键名、JSON 字段和专有名词可以保留英文。
2. 运行、验证、修复过程复用当前对话 session，步骤作为普通聊天消息逐条展示。
3. 必须生成或更新 `.agent-state/run-profiles/index.json`。
4. 不在仓库写入真实 secret；缺失 secret 时说明变量名、用途和补充方式。
5. 修改代码或配置前先说明原因，修改后汇总文件路径、修改目的和验证结果。
6. 高风险操作，例如 migration、删除数据、重置仓库、强制覆盖配置，必须先询问用户。

## 工作流

1. 读取项目入口文件：`README.md`、`package.json`、workspace 配置、框架配置、Docker/Compose、`.env.example`、构建文件。
2. 识别可运行目标：frontend、backend、docs、worker、database、custom。
3. 生成 Run Profile：名称、类型、cwd、运行环境、命令、env、端口、健康检查、依赖、监管策略。
4. 向用户说明识别结果和推荐主预览目标。
5. 用户确认后安装依赖、启动服务并执行健康检查。
6. 失败时读取日志，按权限修复代码或配置，再重新验证。
7. 验证完成后写回 Run Profile 和验证摘要。

## 需要时读取

- Run Profile 字段和示例：`references/run-profile-schema.md`
- 技术栈识别规则：`references/framework-detection.md`
```

- [ ] **Step 2: 创建 UI 元数据**

Create `skills/workspace-preview/agents/openai.yaml`:

```yaml
display_name: Workspace Preview
short_description: 生成、运行和监管 workspace 预览配置
default_prompt: 使用 workspace-preview 分析当前项目，生成可运行的预览配置，并在当前对话中展示验证过程。
```

- [ ] **Step 3: 创建 Run Profile schema 引用**

Create `skills/workspace-preview/references/run-profile-schema.md`:

```markdown
# Run Profile Schema

Run Profile 保存到 `.agent-state/run-profiles/index.json`。

必填字段：

| 字段 | 说明 |
|---|---|
| `profileId` | 稳定 ID，例如 `web`、`api`。 |
| `name` | 中文展示名。 |
| `type` | `frontend`、`backend`、`docs`、`worker`、`database`、`custom`。 |
| `cwd` | 相对 workspace root 的工作目录。 |
| `installCommand` | 安装依赖命令，可为空。 |
| `startCommand` | 启动命令。 |
| `ports` | 端口列表。 |
| `healthCheck` | 健康检查。 |
| `runMode` | `manual` 或 `long_running`。 |

示例：

~~~json
{
  "profileId": "web",
  "name": "Web 前端",
  "type": "frontend",
  "cwd": "apps/web",
  "primaryPreview": true,
  "runtimeRequirements": {
    "node": "20",
    "packageManager": "pnpm",
    "java": null,
    "python": null,
    "go": null,
    "systemPackages": []
  },
  "installCommand": "pnpm install --frozen-lockfile=false",
  "buildCommand": "pnpm build",
  "startCommand": "pnpm dev --host 0.0.0.0 --port 3000",
  "envFilePaths": ["apps/web/.env.local"],
  "env": [],
  "ports": [
    { "containerPort": 3000, "protocol": "http", "preview": true, "path": "/" }
  ],
  "healthCheck": {
    "type": "http",
    "url": "http://127.0.0.1:3000/",
    "expectedStatus": 200,
    "intervalSeconds": 10,
    "failureThreshold": 3
  },
  "dependencies": [],
  "runMode": "manual",
  "autoRestart": false,
  "watchChanges": false,
  "watchScopes": ["apps/web"],
  "watchDebounceSeconds": 2,
  "changeRedeployPolicy": "ask_validate",
  "maxRestartAttempts": 3,
  "failureAction": "ask_ai_repair",
  "aiRepairPolicy": "code_and_config",
  "logRetentionLines": 1000
}
~~~
```

- [ ] **Step 4: 创建框架识别引用**

Create `skills/workspace-preview/references/framework-detection.md`:

```markdown
# Framework Detection

优先扫描：

~~~text
README.md
package.json
pnpm-workspace.yaml
turbo.json
nx.json
vite.config.*
next.config.*
astro.config.*
svelte.config.*
angular.json
Dockerfile
docker-compose.yml
compose.yaml
.env.example
Makefile
pom.xml
build.gradle
requirements.txt
pyproject.toml
go.mod
Cargo.toml
~~~

识别规则：

1. `vite.config.*` 或 `scripts.dev` 包含 `vite`：frontend，默认端口 5173，启动命令补 `--host 0.0.0.0`。
2. `next.config.*` 或依赖 `next`：frontend，默认端口 3000，启动命令补 `-H 0.0.0.0` 或使用 `HOSTNAME=0.0.0.0`。
3. `storybook` 脚本：docs，默认端口 6006。
4. `pom.xml` 且包含 Spring Boot：backend，默认端口 8080。
5. `pyproject.toml` 或 `requirements.txt` 且依赖 FastAPI/Uvicorn：backend，默认端口 8000。
6. `go.mod`：backend 或 worker，通过 README、main 包和端口日志判断。
7. `docker-compose.yml` 或 `compose.yaml`：提取数据库、Redis、对象存储等依赖服务。
```

- [ ] **Step 5: 验证 Skill 文件**

Run:

```bash
test -f skills/workspace-preview/SKILL.md
test -f skills/workspace-preview/agents/openai.yaml
test -f skills/workspace-preview/references/run-profile-schema.md
test -f skills/workspace-preview/references/framework-detection.md
rg -n "使用场景|硬性规则|工作流" skills/workspace-preview/SKILL.md
```

Expected: all commands exit 0.

- [ ] **Step 6: Commit**

```bash
git add skills/workspace-preview
git commit -m "feat: add workspace preview skill"
```

### Task 2: agent-dialog Run Profile store

**Files:**
- Create: `apps/agent-dialog/src/run-profiles/run-profile-types.ts`
- Create: `apps/agent-dialog/src/run-profiles/run-profile-store.ts`
- Test: `apps/agent-dialog/tests/run-profiles/run-profile-store.test.ts`

- [ ] **Step 1: 写失败测试**

Create `apps/agent-dialog/tests/run-profiles/run-profile-store.test.ts`:

```ts
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { RunProfileStore } from "../../src/run-profiles/run-profile-store";

describe("RunProfileStore", () => {
  it("writes and reads run profile index and runtime state", async () => {
    const stateRoot = await mkdtemp(join(tmpdir(), "run-profile-store-"));
    try {
      const store = new RunProfileStore(stateRoot);
      const index = await store.saveIndex({
        schemaVersion: 1,
        generatedBy: "workspace-preview",
        updatedAt: "2026-05-15T00:00:00.000Z",
        profiles: [
          {
            profileId: "web",
            name: "Web 前端",
            type: "frontend",
            cwd: "apps/web",
            primaryPreview: true,
            runtimeRequirements: { node: "20", packageManager: "pnpm", java: null, python: null, go: null, systemPackages: [] },
            installCommand: "pnpm install",
            buildCommand: "pnpm build",
            startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
            envFilePaths: [],
            env: [],
            ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
            healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200, intervalSeconds: 10, failureThreshold: 3 },
            dependencies: [],
            runMode: "manual",
            autoRestart: false,
            watchChanges: false,
            watchScopes: ["apps/web"],
            watchDebounceSeconds: 2,
            changeRedeployPolicy: "ask_validate",
            maxRestartAttempts: 3,
            failureAction: "ask_ai_repair",
            aiRepairPolicy: "code_and_config",
            logRetentionLines: 1000,
            verification: { status: "pending", message: "等待验证" }
          }
        ]
      });

      expect(index.profiles).toHaveLength(1);
      await store.saveRuntimeState({
        schemaVersion: 1,
        updatedAt: "2026-05-15T00:00:01.000Z",
        processes: [
          {
            profileId: "web",
            processId: "run_web_001",
            status: "running",
            startedAt: "2026-05-15T00:00:01.000Z",
            lastHealthCheck: { status: "passed", checkedAt: "2026-05-15T00:00:02.000Z" },
            previewUrl: "http://127.0.0.1:49231/",
            recentError: null
          }
        ]
      });

      expect((await store.loadIndex()).profiles[0]?.profileId).toBe("web");
      expect((await store.loadRuntimeState()).processes[0]?.status).toBe("running");
      expect(await readFile(join(stateRoot, "run-profiles", "index.json"), "utf8")).toContain("Web 前端");
    } finally {
      await rm(stateRoot, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profiles/run-profile-store.test.ts
```

Expected: FAIL because `run-profile-store` does not exist.

- [ ] **Step 3: 实现类型定义**

Create `apps/agent-dialog/src/run-profiles/run-profile-types.ts`:

```ts
export type RunProfileType = "frontend" | "backend" | "docs" | "worker" | "database" | "custom";
export type RunMode = "manual" | "long_running";
export type RunProfileProcessStatus = "starting" | "running" | "stopped" | "failed" | "waiting";

export interface RunProfileIndex {
  schemaVersion: 1;
  generatedBy: "workspace-preview" | "user" | "unknown";
  updatedAt: string;
  profiles: RunProfile[];
}

export interface RunProfile {
  profileId: string;
  name: string;
  type: RunProfileType;
  cwd: string;
  primaryPreview: boolean;
  description?: string;
  runtimeRequirements: {
    node?: string | null;
    packageManager?: "pnpm" | "npm" | "yarn" | "bun" | null;
    java?: string | null;
    python?: string | null;
    go?: string | null;
    systemPackages: string[];
    detectCommand?: string;
  };
  installCommand?: string;
  buildCommand?: string;
  startCommand: string;
  stopCommand?: string;
  preRestartCommand?: string;
  timeouts?: {
    installSeconds?: number;
    buildSeconds?: number;
    startSeconds?: number;
  };
  envFilePaths: string[];
  env: RunProfileEnvVar[];
  ports: RunProfilePort[];
  portConflictPolicy?: "auto_rewrite_profile" | "ask_user" | "fail";
  healthCheck: RunProfileHealthCheck;
  dependencies: Array<{ profileId: string; required: boolean }>;
  runMode: RunMode;
  autoRestart: boolean;
  watchChanges: boolean;
  watchScopes: string[];
  watchDebounceSeconds: number;
  changeRedeployPolicy: "auto_redeploy" | "ask_validate" | "ignore";
  maxRestartAttempts: number;
  failureAction: "ask_ai_repair" | "stop" | "ask_user";
  aiRepairPolicy: "profile_only" | "config_only" | "code_and_config" | "ask_each_change";
  logRetentionLines: number;
  verification?: {
    status: "pending" | "running" | "passed" | "failed";
    lastVerifiedAt?: string;
    previewUrl?: string;
    message?: string;
  };
}

export interface RunProfileEnvVar {
  name: string;
  value?: string;
  secret: boolean;
  source: "ai_detected" | "user" | "runtime_config" | "integration";
  required: boolean;
}

export interface RunProfilePort {
  containerPort: number;
  protocol: "http" | "https" | "tcp";
  preview: boolean;
  path?: string;
}

export interface RunProfileHealthCheck {
  type: "http" | "tcp" | "command";
  url?: string;
  command?: string;
  expectedStatus?: number;
  intervalSeconds: number;
  failureThreshold: number;
}

export interface RunProfileRuntimeState {
  schemaVersion: 1;
  updatedAt: string;
  processes: RunProfileProcess[];
}

export interface RunProfileProcess {
  profileId: string;
  processId: string;
  status: RunProfileProcessStatus;
  pid?: number;
  startedAt?: string;
  exitedAt?: string;
  lastHealthCheck?: {
    status: "passed" | "failed" | "unknown";
    checkedAt: string;
    message?: string;
  };
  previewUrl?: string;
  recentError?: string | null;
}
```

- [ ] **Step 4: 实现 store**

Create `apps/agent-dialog/src/run-profiles/run-profile-store.ts`:

```ts
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RunProfileIndex, RunProfileRuntimeState } from "./run-profile-types";

const SCHEMA_VERSION = 1;

export class RunProfileStore {
  constructor(private readonly stateRoot: string) {}

  async loadIndex(): Promise<RunProfileIndex> {
    try {
      const parsed = JSON.parse(await readFile(this.indexPath(), "utf8")) as Partial<RunProfileIndex>;
      return {
        schemaVersion: 1,
        generatedBy: parsed.generatedBy === "workspace-preview" || parsed.generatedBy === "user" ? parsed.generatedBy : "unknown",
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date(0).toISOString(),
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles.filter(isRunProfileLike) as RunProfileIndex["profiles"] : []
      };
    } catch {
      return emptyIndex();
    }
  }

  async saveIndex(index: RunProfileIndex): Promise<RunProfileIndex> {
    const next = {
      ...index,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: index.updatedAt || new Date().toISOString()
    } satisfies RunProfileIndex;
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.indexPath(), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }

  async loadRuntimeState(): Promise<RunProfileRuntimeState> {
    try {
      const parsed = JSON.parse(await readFile(this.runtimeStatePath(), "utf8")) as Partial<RunProfileRuntimeState>;
      return {
        schemaVersion: 1,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date(0).toISOString(),
        processes: Array.isArray(parsed.processes) ? parsed.processes.filter(isRunProfileProcessLike) as RunProfileRuntimeState["processes"] : []
      };
    } catch {
      return emptyRuntimeState();
    }
  }

  async saveRuntimeState(state: RunProfileRuntimeState): Promise<RunProfileRuntimeState> {
    const next = {
      ...state,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: state.updatedAt || new Date().toISOString()
    } satisfies RunProfileRuntimeState;
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.runtimeStatePath(), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }

  private baseDir(): string {
    return join(this.stateRoot, "run-profiles");
  }

  private indexPath(): string {
    return join(this.baseDir(), "index.json");
  }

  private runtimeStatePath(): string {
    return join(this.baseDir(), "runtime-state.json");
  }
}

function emptyIndex(): RunProfileIndex {
  return { schemaVersion: 1, generatedBy: "unknown", updatedAt: new Date(0).toISOString(), profiles: [] };
}

function emptyRuntimeState(): RunProfileRuntimeState {
  return { schemaVersion: 1, updatedAt: new Date(0).toISOString(), processes: [] };
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function isRunProfileLike(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { profileId?: unknown; name?: unknown; type?: unknown; cwd?: unknown; startCommand?: unknown };
  return typeof candidate.profileId === "string"
    && typeof candidate.name === "string"
    && typeof candidate.type === "string"
    && typeof candidate.cwd === "string"
    && typeof candidate.startCommand === "string";
}

function isRunProfileProcessLike(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { profileId?: unknown; processId?: unknown; status?: unknown };
  return typeof candidate.profileId === "string"
    && typeof candidate.processId === "string"
    && typeof candidate.status === "string";
}
```

- [ ] **Step 5: 运行测试确认通过**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profiles/run-profile-store.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/run-profiles apps/agent-dialog/tests/run-profiles
git commit -m "feat: add run profile store"
```

### Task 3: agent-dialog Run Profile browser API

**Files:**
- Create: `apps/agent-dialog/src/routes/run-profile-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Test: `apps/agent-dialog/tests/run-profile-routes.test.ts`

- [ ] **Step 1: 写失败测试**

Create `apps/agent-dialog/tests/run-profile-routes.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("run profile routes", () => {
  it("lists, saves and returns run profiles for a session", async () => {
    const root = await mkdtemp(join(tmpdir(), "run-profile-routes-"));
    try {
      const app = await buildServer();
      const sessionResponse = await app.inject({
        method: "POST",
        url: "/v1/sessions",
        payload: {
          projectId: "project_preview",
          agentSessionId: "agent_preview",
          provider: "fake",
          runnerMode: "fake",
          workspacePath: join(root, "workspace"),
          stateRoot: join(root, ".agent-state"),
          defaults: { model: "fake-model", permissionMode: "acceptEdits", thinkingEnabled: true }
        }
      });
      const session = sessionResponse.json();
      const sessionId = session.agentDialogSessionId;

      const empty = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/run-profiles` });
      expect(empty.statusCode).toBe(200);
      expect(empty.json().index.profiles).toEqual([]);

      const saved = await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/run-profiles`,
        payload: {
          index: {
            schemaVersion: 1,
            generatedBy: "workspace-preview",
            updatedAt: "2026-05-15T00:00:00.000Z",
            profiles: [{
              profileId: "web",
              name: "Web 前端",
              type: "frontend",
              cwd: ".",
              primaryPreview: true,
              runtimeRequirements: { node: "20", packageManager: "pnpm", java: null, python: null, go: null, systemPackages: [] },
              startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
              envFilePaths: [],
              env: [],
              ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
              healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200, intervalSeconds: 10, failureThreshold: 3 },
              dependencies: [],
              runMode: "manual",
              autoRestart: false,
              watchChanges: false,
              watchScopes: ["."],
              watchDebounceSeconds: 2,
              changeRedeployPolicy: "ask_validate",
              maxRestartAttempts: 3,
              failureAction: "ask_ai_repair",
              aiRepairPolicy: "code_and_config",
              logRetentionLines: 1000
            }]
          }
        }
      });
      expect(saved.statusCode).toBe(200);
      expect(saved.json().index.profiles[0].profileId).toBe("web");

      const loaded = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/run-profiles` });
      expect(loaded.json().index.profiles[0].name).toBe("Web 前端");
      await app.close();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profile-routes.test.ts
```

Expected: FAIL because route is not registered.

- [ ] **Step 3: 实现 routes**

Create `apps/agent-dialog/src/routes/run-profile-routes.ts`:

```ts
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import { RunProfileStore } from "../run-profiles/run-profile-store";

const sessionParamsSchema = z.object({ sessionId: z.string().min(1) });
const saveRunProfileSchema = z.object({
  index: z.object({
    schemaVersion: z.literal(1),
    generatedBy: z.enum(["workspace-preview", "user", "unknown"]),
    updatedAt: z.string(),
    profiles: z.array(z.unknown())
  })
});

export interface RunProfileRouteOptions {
  supervisor: SessionSupervisor;
}

export async function registerRunProfileRoutes(app: FastifyInstance, options: RunProfileRouteOptions) {
  app.get("/v1/sessions/:sessionId/run-profiles", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RunProfileStore(process.view.stateRoot);
      return {
        sessionId: params.sessionId,
        index: await store.loadIndex(),
        runtimeState: await store.loadRuntimeState()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profile list failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/run-profiles", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      const body = saveRunProfileSchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RunProfileStore(process.view.stateRoot);
      return {
        sessionId: params.sessionId,
        index: await store.saveIndex(body.index as Awaited<ReturnType<RunProfileStore["loadIndex"]>>),
        runtimeState: await store.loadRuntimeState()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profile save failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });
}
```

- [ ] **Step 4: 注册 routes**

Modify `apps/agent-dialog/src/server.ts`:

```ts
import { registerRunProfileRoutes } from "./routes/run-profile-routes";
```

Inside `buildServer`, after session routes:

```ts
await registerRunProfileRoutes(app, { supervisor });
```

- [ ] **Step 5: 运行测试确认通过**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profile-routes.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/routes/run-profile-routes.ts apps/agent-dialog/src/server.ts apps/agent-dialog/tests/run-profile-routes.test.ts
git commit -m "feat: expose run profile api"
```

### Task 4: Web API hook 与工具入口 gating

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/hooks/use-run-profiles.ts`
- Modify: `apps/web/src/components/tools/workspace-tool-hub.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/tests/components/tools/workspace-tool-hub.test.tsx`

- [ ] **Step 1: 更新 ToolHub 测试**

Modify `apps/web/tests/components/tools/workspace-tool-hub.test.tsx` to assert preview visibility:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceToolHub } from "@/components/tools/workspace-tool-hub";

describe("WorkspaceToolHub", () => {
  it("hides preview when workspace-preview skill is not installed", () => {
    render(<WorkspaceToolHub onOpenTool={vi.fn()} workspacePreviewInstalled={false} />);
    expect(screen.queryByText("预览")).not.toBeInTheDocument();
    expect(screen.getByText("编辑器")).toBeInTheDocument();
  });

  it("shows preview when workspace-preview skill is installed", () => {
    render(<WorkspaceToolHub onOpenTool={vi.fn()} workspacePreviewInstalled />);
    expect(screen.getByText("预览")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/web test -- tests/components/tools/workspace-tool-hub.test.tsx
```

Expected: FAIL because `workspacePreviewInstalled` prop does not exist.

- [ ] **Step 3: 增加 Run Profile API client**

Modify `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export interface RunProfileIndex {
  schemaVersion: 1
  generatedBy: "workspace-preview" | "user" | "unknown"
  updatedAt: string
  profiles: RunProfile[]
}

export interface RunProfile {
  profileId: string
  name: string
  type: "frontend" | "backend" | "docs" | "worker" | "database" | "custom"
  cwd: string
  primaryPreview: boolean
  startCommand: string
  installCommand?: string
  buildCommand?: string
  runtimeRequirements: {
    node?: string | null
    packageManager?: "pnpm" | "npm" | "yarn" | "bun" | null
    java?: string | null
    python?: string | null
    go?: string | null
    systemPackages: string[]
  }
  envFilePaths: string[]
  env: Array<{ name: string; value?: string; secret: boolean; source: "ai_detected" | "user" | "runtime_config" | "integration"; required: boolean }>
  ports: Array<{ containerPort: number; protocol: "http" | "https" | "tcp"; preview: boolean; path?: string }>
  healthCheck: { type: "http" | "tcp" | "command"; url?: string; command?: string; expectedStatus?: number; intervalSeconds: number; failureThreshold: number }
  dependencies: Array<{ profileId: string; required: boolean }>
  runMode: "manual" | "long_running"
  autoRestart: boolean
  watchChanges: boolean
  watchScopes: string[]
  watchDebounceSeconds: number
  changeRedeployPolicy: "auto_redeploy" | "ask_validate" | "ignore"
  maxRestartAttempts: number
  failureAction: "ask_ai_repair" | "stop" | "ask_user"
  aiRepairPolicy: "profile_only" | "config_only" | "code_and_config" | "ask_each_change"
  logRetentionLines: number
  verification?: { status: "pending" | "running" | "passed" | "failed"; lastVerifiedAt?: string; previewUrl?: string; message?: string }
}

export interface RunProfileRuntimeState {
  schemaVersion: 1
  updatedAt: string
  processes: Array<{
    profileId: string
    processId: string
    status: "starting" | "running" | "stopped" | "failed" | "waiting"
    previewUrl?: string
    recentError?: string | null
    lastHealthCheck?: { status: "passed" | "failed" | "unknown"; checkedAt: string; message?: string }
  }>
}

export interface RunProfileView {
  sessionId: string
  index: RunProfileIndex
  runtimeState: RunProfileRuntimeState
}

export async function getRunProfiles(input: AgentDialogSessionRequest): Promise<RunProfileView> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `运行配置读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RunProfileView>
}

export async function saveRunProfiles(input: AgentDialogSessionRequest & { index: RunProfileIndex }): Promise<RunProfileView> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: { ...authInit(input.accessToken).headers, "content-type": "application/json" },
      body: JSON.stringify({ index: input.index }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `运行配置保存失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RunProfileView>
}
```

- [ ] **Step 4: 创建 hook**

Create `apps/web/src/hooks/use-run-profiles.ts`:

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getRunProfiles, saveRunProfiles, type RunProfileIndex } from "@/lib/api/agent-dialog-client"

export function useRunProfiles(input: {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  accessToken?: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ["run-profiles", input.agentDialogBaseUrl, input.agentDialogSessionId, input.accessToken ?? "none"]
  const query = useQuery({
    queryKey,
    queryFn: () => getRunProfiles({
      agentDialogBaseUrl: input.agentDialogBaseUrl!,
      agentDialogSessionId: input.agentDialogSessionId!,
      accessToken: input.accessToken,
    }),
    enabled: Boolean(input.agentDialogBaseUrl && input.agentDialogSessionId),
    retry: false,
  })
  const saveMutation = useMutation({
    mutationFn: (index: RunProfileIndex) => saveRunProfiles({
      agentDialogBaseUrl: input.agentDialogBaseUrl!,
      agentDialogSessionId: input.agentDialogSessionId!,
      accessToken: input.accessToken,
      index,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  })
  return {
    runProfiles: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    save: saveMutation.mutateAsync,
    saving: saveMutation.isPending,
  }
}
```

- [ ] **Step 5: ToolHub 按 Skill 状态隐藏预览**

Modify `apps/web/src/components/tools/workspace-tool-hub.tsx`:

```tsx
interface WorkspaceToolHubProps {
  onOpenTool: (toolId: WorkspaceToolId) => void
  workspacePreviewInstalled?: boolean
  workspacePreviewSkillLoading?: boolean
}
```

Filter development tools:

```tsx
const visibleDevelopmentTools = developmentTools.filter((tool) => {
  if (tool.id !== "preview") {
    return true
  }
  return workspacePreviewInstalled === true
})
```

Render `visibleDevelopmentTools.map(...)` instead of `developmentTools.map(...)`. If `workspacePreviewSkillLoading` is true, do not render preview.

- [ ] **Step 6: ProjectWorkspacePage 传入 installed 状态**

Modify `apps/web/src/pages/project-workspace-page.tsx`:

```ts
const workspacePreviewSkill = skillState.skills.find((skill) => skill.skillCode === "workspace-preview")
const workspacePreviewInstalled = workspacePreviewSkill?.installStatus === "installed" && !workspacePreviewSkill.updateAvailable
```

Pass to ToolHub:

```tsx
toolHub={
  <WorkspaceToolHub
    onOpenTool={openTool}
    workspacePreviewInstalled={workspacePreviewInstalled}
    workspacePreviewSkillLoading={skillState.isLoading}
  />
}
```

Use existing `useAgentSkills` or create it in the page with current `agentDialogBaseUrl` and `agentDialogSessionId`.

- [ ] **Step 7: 运行 Web 测试**

Run:

```bash
pnpm --dir apps/web test -- tests/components/tools/workspace-tool-hub.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/hooks/use-run-profiles.ts apps/web/src/components/tools/workspace-tool-hub.tsx apps/web/src/pages/project-workspace-page.tsx apps/web/tests/components/tools/workspace-tool-hub.test.tsx
git commit -m "feat: gate preview tool by workspace skill"
```

### Task 5: Web 预览设置页三栏 UI

**Files:**
- Create: `apps/web/src/components/preview/workspace-preview-settings-panel.tsx`
- Create: `apps/web/src/components/preview/run-profile-form.tsx`
- Create: `apps/web/src/components/preview/run-profile-status-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/src/components/preview/workspace-preview-settings-panel.test.tsx`

- [ ] **Step 1: 写 UI 测试**

Create `apps/web/src/components/preview/workspace-preview-settings-panel.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { WorkspacePreviewSettingsPanel } from "./workspace-preview-settings-panel"
import type { RunProfileView } from "@/lib/api/agent-dialog-client"

const view: RunProfileView = {
  sessionId: "adlg_preview",
  index: {
    schemaVersion: 1,
    generatedBy: "workspace-preview",
    updatedAt: "2026-05-15T00:00:00.000Z",
    profiles: [{
      profileId: "web",
      name: "Web 前端",
      type: "frontend",
      cwd: "apps/web",
      primaryPreview: true,
      runtimeRequirements: { node: "20", packageManager: "pnpm", java: null, python: null, go: null, systemPackages: [] },
      installCommand: "pnpm install",
      buildCommand: "pnpm build",
      startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
      envFilePaths: [],
      env: [],
      ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
      healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200, intervalSeconds: 10, failureThreshold: 3 },
      dependencies: [],
      runMode: "manual",
      autoRestart: false,
      watchChanges: false,
      watchScopes: ["apps/web"],
      watchDebounceSeconds: 2,
      changeRedeployPolicy: "ask_validate",
      maxRestartAttempts: 3,
      failureAction: "ask_ai_repair",
      aiRepairPolicy: "code_and_config",
      logRetentionLines: 1000,
      verification: { status: "passed", previewUrl: "http://127.0.0.1:49231/", message: "启动成功" },
    }],
  },
  runtimeState: {
    schemaVersion: 1,
    updatedAt: "2026-05-15T00:00:01.000Z",
    processes: [{ profileId: "web", processId: "run_web", status: "running", previewUrl: "http://127.0.0.1:49231/" }],
  },
}

describe("WorkspacePreviewSettingsPanel", () => {
  it("renders run profile list, form and status panel", () => {
    render(<WorkspacePreviewSettingsPanel view={view} onSave={vi.fn()} onAskAi={vi.fn()} saving={false} />)
    expect(screen.getByText("运行目标")).toBeInTheDocument()
    expect(screen.getByText("Web 前端")).toBeInTheDocument()
    expect(screen.getByText("运行环境")).toBeInTheDocument()
    expect(screen.getByDisplayValue("pnpm dev --host 0.0.0.0 --port 3000")).toBeInTheDocument()
    expect(screen.getByText("主预览可访问")).toBeInTheDocument()
    expect(screen.getByText("http://127.0.0.1:49231/")).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/web test -- src/components/preview/workspace-preview-settings-panel.test.tsx
```

Expected: FAIL because component does not exist.

- [ ] **Step 3: 实现右侧状态面板**

Create `apps/web/src/components/preview/run-profile-status-panel.tsx`:

```tsx
import { Button } from "@/components/ui/button"
import type { RunProfile, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

export function RunProfileStatusPanel({
  profile,
  runtimeState,
  onAskAi,
}: {
  profile: RunProfile | null
  runtimeState?: RunProfileRuntimeState
  onAskAi: (action: "diagnose" | "validate") => void
}) {
  const process = profile ? runtimeState?.processes.find((item) => item.profileId === profile.profileId) : null
  const previewUrl = process?.previewUrl ?? profile?.verification?.previewUrl
  if (!profile) {
    return <aside className="border-l bg-background p-4 text-sm text-muted-foreground">请选择运行目标</aside>
  }
  return (
    <aside className="flex min-h-0 flex-col border-l bg-background">
      <div className="border-b p-4">
        <h3 className="font-semibold">运行状态</h3>
        <p className="mt-1 text-xs text-muted-foreground">由 workspace-preview 监管更新</p>
      </div>
      <div className="grid gap-3 overflow-auto p-4">
        {previewUrl ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            <div className="font-medium">主预览可访问</div>
            <div className="mt-2 break-all text-xs">{previewUrl}</div>
          </div>
        ) : (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">尚未生成预览 URL</div>
        )}
        <div className="rounded-lg border p-3 text-sm">
          <div className="font-medium">进程状态</div>
          <div className="mt-2 text-xs text-muted-foreground">{process?.status ?? "未运行"}</div>
        </div>
        <div className="rounded-lg border p-3 text-sm">
          <div className="font-medium">最近验证</div>
          <div className="mt-2 text-xs text-muted-foreground">{profile.verification?.message ?? "等待验证"}</div>
        </div>
        {process?.recentError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {process.recentError}
          </div>
        ) : null}
        <Button type="button" variant="outline" onClick={() => onAskAi("diagnose")}>
          让 AI 诊断
        </Button>
      </div>
    </aside>
  )
}
```

- [ ] **Step 4: 实现 profile 表单**

Create `apps/web/src/components/preview/run-profile-form.tsx`:

```tsx
import type { RunProfile } from "@/lib/api/agent-dialog-client"

export function RunProfileForm({
  profile,
  onChange,
}: {
  profile: RunProfile
  onChange: (profile: RunProfile) => void
}) {
  function update<K extends keyof RunProfile>(key: K, value: RunProfile[K]) {
    onChange({ ...profile, [key]: value })
  }
  return (
    <div className="grid gap-4">
      <section className="rounded-lg border bg-card p-4">
        <h3 className="text-sm font-semibold">基础信息</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-muted-foreground">
            名称
            <input className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={profile.name} onChange={(event) => update("name", event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            工作目录
            <input className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={profile.cwd} onChange={(event) => update("cwd", event.target.value)} />
          </label>
        </div>
      </section>
      <section className="rounded-lg border bg-card p-4">
        <h3 className="text-sm font-semibold">运行环境</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <input aria-label="Node.js" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.runtimeRequirements.node ?? ""} onChange={(event) => update("runtimeRequirements", { ...profile.runtimeRequirements, node: event.target.value })} />
          <input aria-label="包管理器" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.runtimeRequirements.packageManager ?? ""} onChange={(event) => update("runtimeRequirements", { ...profile.runtimeRequirements, packageManager: event.target.value as RunProfile["runtimeRequirements"]["packageManager"] })} />
          <input aria-label="Java" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.runtimeRequirements.java ?? ""} onChange={(event) => update("runtimeRequirements", { ...profile.runtimeRequirements, java: event.target.value })} />
          <input aria-label="Python" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.runtimeRequirements.python ?? ""} onChange={(event) => update("runtimeRequirements", { ...profile.runtimeRequirements, python: event.target.value })} />
        </div>
      </section>
      <section className="rounded-lg border bg-card p-4">
        <h3 className="text-sm font-semibold">命令</h3>
        <div className="mt-3 grid gap-3">
          <input aria-label="安装依赖" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.installCommand ?? ""} onChange={(event) => update("installCommand", event.target.value)} />
          <input aria-label="构建命令" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.buildCommand ?? ""} onChange={(event) => update("buildCommand", event.target.value)} />
          <input aria-label="启动命令" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.startCommand} onChange={(event) => update("startCommand", event.target.value)} />
        </div>
      </section>
      <section className="rounded-lg border bg-card p-4">
        <h3 className="text-sm font-semibold">端口与健康检查</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input aria-label="容器端口" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.ports[0]?.containerPort ?? ""} onChange={(event) => update("ports", [{ ...(profile.ports[0] ?? { protocol: "http", preview: true, path: "/" }), containerPort: Number(event.target.value) }])} />
          <input aria-label="健康检查" className="rounded-md border bg-background px-3 py-2 text-sm" value={profile.healthCheck.url ?? ""} onChange={(event) => update("healthCheck", { ...profile.healthCheck, url: event.target.value })} />
        </div>
      </section>
    </div>
  )
}
```

- [ ] **Step 5: 实现三栏 Settings Panel**

Create `apps/web/src/components/preview/workspace-preview-settings-panel.tsx`:

```tsx
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import type { RunProfile, RunProfileIndex, RunProfileView } from "@/lib/api/agent-dialog-client"
import { RunProfileForm } from "./run-profile-form"
import { RunProfileStatusPanel } from "./run-profile-status-panel"

export function WorkspacePreviewSettingsPanel({
  view,
  saving,
  onSave,
  onAskAi,
}: {
  view?: RunProfileView
  saving: boolean
  onSave: (index: RunProfileIndex) => Promise<void> | void
  onAskAi: (action: "analyze" | "validate" | "diagnose", profile?: RunProfile) => void
}) {
  const profiles = view?.index.profiles ?? []
  const [activeId, setActiveId] = useState(profiles[0]?.profileId ?? "")
  const [draftProfiles, setDraftProfiles] = useState<RunProfile[]>(profiles)
  const activeProfile = useMemo(() => draftProfiles.find((profile) => profile.profileId === activeId) ?? draftProfiles[0] ?? null, [activeId, draftProfiles])

  function updateProfile(next: RunProfile) {
    setDraftProfiles((previous) => previous.map((profile) => profile.profileId === next.profileId ? next : profile))
  }

  async function saveAndValidate() {
    if (!view) return
    await onSave({ ...view.index, updatedAt: new Date().toISOString(), profiles: draftProfiles })
    onAskAi("validate", activeProfile ?? undefined)
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[280px_minmax(0,1fr)_340px] bg-muted/20">
      <aside className="min-h-0 border-r bg-background">
        <div className="border-b p-4">
          <h2 className="font-semibold">运行目标</h2>
          <p className="mt-1 text-xs text-muted-foreground">AI 已识别 {profiles.length} 个 profile</p>
          <Button type="button" className="mt-3 w-full" size="sm" onClick={() => onAskAi("analyze")}>
            让 AI 重新分析
          </Button>
        </div>
        <div className="grid gap-2 p-3">
          {draftProfiles.map((profile) => (
            <button
              key={profile.profileId}
              type="button"
              className={`rounded-lg border p-3 text-left text-sm ${activeProfile?.profileId === profile.profileId ? "border-primary bg-primary/5" : "bg-card"}`}
              onClick={() => setActiveId(profile.profileId)}
            >
              <div className="font-medium">{profile.name}</div>
              <div className="mt-1 text-xs text-muted-foreground">{profile.type} · {profile.cwd}</div>
            </button>
          ))}
        </div>
      </aside>
      <main className="min-h-0 overflow-auto p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">{activeProfile?.name ?? "预览设置"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">编辑 AI 生成的 Run Profile，保存后可让 AI 验证。</p>
          </div>
          <Button type="button" disabled={!activeProfile || saving} onClick={saveAndValidate}>
            保存并验证
          </Button>
        </div>
        {activeProfile ? <RunProfileForm profile={activeProfile} onChange={updateProfile} /> : (
          <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
            暂无 Run Profile，请先让 AI 重新分析。
          </div>
        )}
      </main>
      <RunProfileStatusPanel profile={activeProfile} runtimeState={view?.runtimeState} onAskAi={(action) => onAskAi(action, activeProfile ?? undefined)} />
    </div>
  )
}
```

- [ ] **Step 6: 接入 ProjectWorkspacePage**

Modify `apps/web/src/pages/project-workspace-page.tsx`:

1. 引入 `useRunProfiles` 和 `WorkspacePreviewSettingsPanel`。
2. 对 `preview` 工具打开设置页或预览页时，使用 `runProfiles` 作为数据源。
3. `onAskAi` 使用现有 `sendMessage` 能力或已有 AgentDialogPanel 回调。如果当前页面没有可直接调用的发送函数，先实现为打开对话输入草稿的明确后续任务，不阻塞 profile 保存。

Message text for analyze:

```text
请使用 workspace-preview skill 分析当前 workspace，生成或更新 .agent-state/run-profiles/index.json。请在当前对话中逐步说明扫描结果、可运行目标、推荐主预览和需要用户确认的运行方案。
```

Message text for validate:

```text
请使用 workspace-preview skill 验证当前 Run Profile。复用当前对话 session 展示安装、启动、日志、错误、修复和复验步骤。验证完成后更新 .agent-state/run-profiles/index.json 和 runtime-state.json。
```

Message text for diagnose:

```text
请使用 workspace-preview skill 诊断当前 Run Profile 的运行失败原因。读取最近日志、健康检查和 Git 变更，必要时修改代码或配置并重新验证。
```

- [ ] **Step 7: 运行 UI 测试**

Run:

```bash
pnpm --dir apps/web test -- src/components/preview/workspace-preview-settings-panel.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/components/preview/workspace-preview-settings-panel.tsx apps/web/src/components/preview/run-profile-form.tsx apps/web/src/components/preview/run-profile-status-panel.tsx apps/web/src/pages/project-workspace-page.tsx apps/web/src/components/preview/workspace-preview-settings-panel.test.tsx
git commit -m "feat: add workspace preview settings panel"
```

### Task 6: 基础运行状态监管

**Files:**
- Create: `apps/agent-dialog/src/run-profiles/run-profile-process-manager.ts`
- Modify: `apps/agent-dialog/src/routes/run-profile-routes.ts`
- Test: `apps/agent-dialog/tests/run-profiles/run-profile-process-manager.test.ts`

- [ ] **Step 1: 写 process manager 测试**

Create `apps/agent-dialog/tests/run-profiles/run-profile-process-manager.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { RunProfileProcessManager } from "../../src/run-profiles/run-profile-process-manager";
import { RunProfileStore } from "../../src/run-profiles/run-profile-store";

describe("RunProfileProcessManager", () => {
  it("records a failed process when start command cannot run", async () => {
    const root = await mkdtemp(join(tmpdir(), "run-profile-process-"));
    try {
      const stateRoot = join(root, ".agent-state");
      const workspacePath = join(root, "workspace");
      const store = new RunProfileStore(stateRoot);
      const manager = new RunProfileProcessManager(store);
      const result = await manager.start({
        workspacePath,
        profile: {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: ".",
          primaryPreview: true,
          runtimeRequirements: { systemPackages: [] },
          startCommand: "definitely-not-a-command",
          envFilePaths: [],
          env: [],
          ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "http", url: "http://127.0.0.1:3000/", intervalSeconds: 1, failureThreshold: 1 },
          dependencies: [],
          runMode: "manual",
          autoRestart: false,
          watchChanges: false,
          watchScopes: ["."],
          watchDebounceSeconds: 2,
          changeRedeployPolicy: "ask_validate",
          maxRestartAttempts: 3,
          failureAction: "ask_ai_repair",
          aiRepairPolicy: "code_and_config",
          logRetentionLines: 1000
        }
      });
      expect(result.status).toBe("failed");
      expect((await store.loadRuntimeState()).processes[0]?.recentError).toContain("definitely-not-a-command");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profiles/run-profile-process-manager.test.ts
```

Expected: FAIL because process manager does not exist.

- [ ] **Step 3: 实现最小 process manager**

Create `apps/agent-dialog/src/run-profiles/run-profile-process-manager.ts`:

```ts
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { RunProfile, RunProfileProcess } from "./run-profile-types";
import { RunProfileStore } from "./run-profile-store";

export class RunProfileProcessManager {
  constructor(private readonly store: RunProfileStore) {}

  async start(input: { workspacePath: string; profile: RunProfile }): Promise<RunProfileProcess> {
    const cwd = resolve(input.workspacePath, input.profile.cwd);
    await mkdir(cwd, { recursive: true });
    const processId = `run_${input.profile.profileId}_${Date.now()}`;
    const startedAt = new Date().toISOString();
    try {
      const child = spawn(input.profile.startCommand, {
        cwd,
        shell: true,
        env: {
          ...process.env,
          ...Object.fromEntries(input.profile.env.filter((item) => !item.secret && item.value).map((item) => [item.name, item.value]))
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
      const processRecord: RunProfileProcess = {
        profileId: input.profile.profileId,
        processId,
        status: "running",
        pid: child.pid,
        startedAt,
        previewUrl: input.profile.verification?.previewUrl,
        recentError: null
      };
      child.once("error", async (error) => {
        await this.record({ ...processRecord, status: "failed", recentError: error.message });
      });
      child.once("exit", async (code, signal) => {
        await this.record({
          ...processRecord,
          status: code === 0 ? "stopped" : "failed",
          exitedAt: new Date().toISOString(),
          recentError: code === 0 ? null : `process exited with code ${code ?? "null"} signal ${signal ?? "null"}`
        });
      });
      await this.record(processRecord);
      return processRecord;
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profile start failed";
      const failed: RunProfileProcess = {
        profileId: input.profile.profileId,
        processId,
        status: "failed",
        startedAt,
        recentError: message
      };
      await this.record(failed);
      return failed;
    }
  }

  private async record(processRecord: RunProfileProcess): Promise<void> {
    const current = await this.store.loadRuntimeState();
    await this.store.saveRuntimeState({
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      processes: [
        ...current.processes.filter((item) => item.profileId !== processRecord.profileId),
        processRecord
      ]
    });
  }
}
```

- [ ] **Step 4: 增加 start route**

Modify `apps/agent-dialog/src/routes/run-profile-routes.ts`:

```ts
import { RunProfileProcessManager } from "../run-profiles/run-profile-process-manager";
```

Add route:

```ts
app.post("/v1/sessions/:sessionId/run-profiles/:profileId/start", async (request, reply) => {
  const params = z.object({ sessionId: z.string().min(1), profileId: z.string().min(1) }).parse(request.params);
  try {
    const process = options.supervisor.requireProcess(params.sessionId);
    const store = new RunProfileStore(process.view.stateRoot);
    const index = await store.loadIndex();
    const profile = index.profiles.find((item) => item.profileId === params.profileId);
    if (!profile) {
      return reply.code(404).send({ error: { code: "RUN_PROFILE_NOT_FOUND", message: "run profile not found" } });
    }
    const started = await new RunProfileProcessManager(store).start({ workspacePath: process.view.workspacePath, profile });
    return { sessionId: params.sessionId, process: started, runtimeState: await store.loadRuntimeState() };
  } catch (error) {
    const message = error instanceof Error ? error.message : "run profile start failed";
    return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
  }
});
```

- [ ] **Step 5: 运行测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profiles/run-profile-process-manager.test.ts tests/run-profile-routes.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/run-profiles/run-profile-process-manager.ts apps/agent-dialog/src/routes/run-profile-routes.ts apps/agent-dialog/tests/run-profiles/run-profile-process-manager.test.ts
git commit -m "feat: start run profiles"
```

### Task 7: 文档、索引和 smoke

**Files:**
- Create: `docs/protocols/workspace-preview.md`
- Create: `docs/runbooks/workspace-preview-smoke.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`

- [ ] **Step 1: 创建协议文档**

Create `docs/protocols/workspace-preview.md`:

```markdown
# Workspace Preview 协议

本文记录 `workspace-preview` Skill、Run Profile 配置、agent-dialog browser API 和 Web 入口规则。

## Skill 依赖

新标签页只有在当前 session 已安装 `workspace-preview` Skill 时展示 `预览` 入口。未安装时用户需要先进入技能中心安装。

## 文件

- `.agent-state/run-profiles/index.json`：Run Profile 配置事实。
- `.agent-state/run-profiles/runtime-state.json`：运行状态事实。

## agent-dialog API

- `GET /v1/sessions/{sessionId}/run-profiles`
- `PUT /v1/sessions/{sessionId}/run-profiles`
- `POST /v1/sessions/{sessionId}/run-profiles/{profileId}/start`

## 安全规则

Web 不直接执行命令。真实 secret 不写入仓库。AI 修改代码或配置必须在当前对话 session 中说明，并进入 Git 可见变更。
```

- [ ] **Step 2: 创建 smoke 文档**

Create `docs/runbooks/workspace-preview-smoke.md`:

```markdown
# Workspace Preview Smoke

## 前置条件

1. control-plane、agent-dialog、web 已启动。
2. 当前 session 已安装 `workspace-preview` Skill。

## Web 验收

1. 打开工作台。
2. 打开新标签页。
3. 已安装 `workspace-preview` 时能看到 `预览` 工具入口。
4. 卸载或未安装 `workspace-preview` 时不展示 `预览` 工具入口。
5. 打开预览设置页，左侧展示 Run Profile，中间可编辑命令，右侧展示状态。

## API 验收

~~~bash
curl -s 'http://127.0.0.1:8787/v1/sessions/<sessionId>/run-profiles'
curl -s -X PUT 'http://127.0.0.1:8787/v1/sessions/<sessionId>/run-profiles' \
  -H 'content-type: application/json' \
  -d '{"index":{"schemaVersion":1,"generatedBy":"workspace-preview","updatedAt":"2026-05-15T00:00:00.000Z","profiles":[]}}'
~~~
```

- [ ] **Step 3: 更新索引**

Modify `docs/protocols/README.md` add row:

```markdown
| Workspace Preview | `workspace-preview.md` | `agent-dialog`, `web`（workspace-preview Skill、Run Profile、预览设置页和运行状态） |
```

Modify `docs/runbooks/README.md` add row:

```markdown
| `workspace-preview-smoke.md` | 待实施 | Workspace Preview 专项 smoke：Skill gating、Run Profile API、预览设置页和运行状态 |
```

Modify `README.md` plans section:

```markdown
- `docs/superpowers/plans/2026-05-15-workspace-preview-skill-and-settings-plan.md`：Workspace Preview Skill 与预览设置页实施计划，覆盖官方 Skill、Run Profile store/API、预览入口 gating、三栏设置页和基础监管。
```

- [ ] **Step 4: 全量相关验证**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/run-profiles/run-profile-store.test.ts tests/run-profile-routes.test.ts tests/run-profiles/run-profile-process-manager.test.ts
pnpm --dir apps/web test -- tests/components/tools/workspace-tool-hub.test.tsx src/components/preview/workspace-preview-settings-panel.test.tsx
```

Expected: both commands PASS.

- [ ] **Step 5: Commit**

```bash
git add docs/protocols/workspace-preview.md docs/runbooks/workspace-preview-smoke.md docs/protocols/README.md docs/runbooks/README.md README.md docs/superpowers/plans/2026-05-15-workspace-preview-skill-and-settings-plan.md
git commit -m "docs: add workspace preview plan and protocol"
```

---

## 4. Self-Review

### Spec Coverage

- `workspace-preview` Skill：Task 1。
- 中文 Skill 约束：Task 1 Step 1。
- Run Profile 配置事实：Task 2、Task 3。
- 新标签页未安装 Skill 不展示预览入口：Task 4。
- 三栏预览设置页：Task 5。
- 当前对话 session 触发 AI 分析/验证/诊断：Task 5 Step 6。
- 基础运行状态：Task 6。
- 协议和 smoke：Task 7。

### Gaps Deferred From First Implementation

1. 完整长期运行文件监听和自动重新部署：Task 6 只提供最小启动与状态记录；文件监听应在下一轮增强。
2. OpenSandbox endpoint 解析多 profile 预览 URL：第一版先记录进程和 profile 状态，endpoint 聚合可在 preview panel 集成阶段补齐。
3. control-plane runtime config 长期同步 Run Profile：本计划先落 agent-dialog 本地事实，后续按 runtime config 统一恢复策略同步。
