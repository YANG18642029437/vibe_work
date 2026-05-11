# Agent Dialog Workspace Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first workspace observability loop so Web can see git status, recent changed files, and restored file-change state for an `agent-dialog` session.

**Architecture:** `agent-dialog` owns workspace observation inside the sandbox: shared ignore rules protect hidden/runtime paths, git status provides repository facts, and an observation store persists recent changed files under `<stateRoot>/workspace-observation.json`. Web consumes `/workspace/git/status`, `/workspace/changes`, and enriched `file_changed` events to render a clickable changed-files panel without involving `control-plane`.

**Tech Stack:** TypeScript, Fastify 5, Node `child_process`, Node `fs`, Zod, Vitest, React 19, TanStack Query, React Testing Library, lucide-react.

---

## File Structure

Create:

- `apps/agent-dialog/src/workspace/workspace-ignore.ts`：workspace observability 统一忽略规则，复用到文件列表、git status 和 snapshot diff。
- `apps/agent-dialog/src/workspace/workspace-git-status.ts`：执行受限 git 命令、解析 porcelain 输出、返回稳定 git status DTO。
- `apps/agent-dialog/src/workspace/workspace-observation.ts`：changed files cache、snapshot diff、持久化和 `file_changed` payload 合并。
- `apps/agent-dialog/tests/workspace-git-status.test.ts`：git status parser 和非 git workspace 测试。
- `apps/agent-dialog/tests/workspace-observation.test.ts`：snapshot diff、ignore、持久化恢复和去重测试。
- `apps/web/src/components/files/changed-files-list.tsx`：最近变更列表子组件，负责展示变更类型、git 状态和点击打开。
- `apps/web/src/components/files/changed-files-list.test.tsx`：变更列表点击、删除态和空态测试。
- `docs/runbooks/workspace-observability-smoke.md`：本地手工验收步骤。

Modify:

- `apps/agent-dialog/src/workspace/workspace-files.ts`：改用 `workspace-ignore.ts`，保证文件树与观测忽略规则一致。
- `apps/agent-dialog/src/workspace/workspace-path.ts`：保留路径逃逸防护，必要时导出已解析 workspace root 给新服务复用。
- `apps/agent-dialog/src/events/agent-event.ts`：扩展 `file_changed` payload 类型说明，不改变 envelope。
- `apps/agent-dialog/src/routes/session-routes.ts`：新增 `/workspace/git/status` 和 `/workspace/changes`。
- `apps/agent-dialog/src/sessions/dialog-process.ts`：创建 `WorkspaceObservationStore`，在 provider `file_changed` 和 turn completed 后记录变更。
- `apps/agent-dialog/src/sessions/session-supervisor.ts`：保持 restore/create 时传入同一 `stateRoot`，不新增 control-plane 依赖。
- `apps/agent-dialog/tests/session-routes.test.ts`：覆盖新 route 的成功、非 git 和 session missing。
- `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`：断言 provider 原有 `file_changed` 事件仍兼容。
- `apps/web/src/lib/api/agent-dialog-client.ts`：新增 `WorkspaceGitStatus`、`WorkspaceChanges` 类型和 API client。
- `apps/web/src/lib/agent-events/event-types.ts`：扩展 `FileChangedPayload`。
- `apps/web/src/lib/agent-events/event-reducer.ts`：保留旧事件兼容，合并 `source`、`gitStatus`、`lastSeenAt`。
- `apps/web/src/lib/agent-events/event-reducer.test.ts`：覆盖增强 payload、旧 payload 和去重。
- `apps/web/src/hooks/use-project-workspace-session.ts`：加载 changed files，暴露 `changesQuery`。
- `apps/web/src/pages/project-workspace-page.tsx`：把 API changed files 与 SSE changed files 合并后传给文件面板，SSE 变化后刷新文件树。
- `apps/web/src/components/files/workspace-files-panel.tsx`：使用 `ChangedFilesList`。
- `apps/web/src/components/files/workspace-files-panel.test.tsx`：覆盖点击 changed file 打开文件。
- `docs/protocols/agent-event.md`、`docs/protocols/session-runtime.md`、`docs/protocols/workspace-observability.md`：同步当前事实。
- `docs/modules/agent-dialog/FLOWS.md`、`docs/modules/web/FLOWS.md`、`docs/protocols/README.md`、`docs/runbooks/README.md`、`README.md`、`docs/.ai/doc-index.yaml`：登记文档和 smoke。

---

### Task 1: Workspace Ignore And Git Status Core

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-ignore.ts`
- Create: `apps/agent-dialog/src/workspace/workspace-git-status.ts`
- Create: `apps/agent-dialog/tests/workspace-git-status.test.ts`
- Modify: `apps/agent-dialog/src/workspace/workspace-files.ts`
- Modify: `apps/agent-dialog/tests/workspace-files.test.ts`

- [ ] **Step 1: Write failing git status tests**

Create `apps/agent-dialog/tests/workspace-git-status.test.ts`:

```ts
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getWorkspaceGitStatus, parseGitStatusPorcelain } from "../src/workspace/workspace-git-status";
import { isWorkspaceObservablePath } from "../src/workspace/workspace-ignore";

describe("workspace git status", () => {
  it("parses porcelain status into stable file states", () => {
    const files = parseGitStatusPorcelain(" M src/App.tsx\u0000A  src/new.ts\u0000?? docs/notes.md\u0000 D old.txt\u0000");
    expect(files).toEqual([
      { path: "src/App.tsx", status: "modified", staged: false, unstaged: true },
      { path: "src/new.ts", status: "added", staged: true, unstaged: false },
      { path: "docs/notes.md", status: "untracked", staged: false, unstaged: true },
      { path: "old.txt", status: "deleted", staged: false, unstaged: true }
    ]);
  });

  it("filters hidden runtime and dependency paths", () => {
    expect(isWorkspaceObservablePath("src/App.tsx")).toBe(true);
    expect(isWorkspaceObservablePath(".git/config")).toBe(false);
    expect(isWorkspaceObservablePath(".agent-state/uploads/a.txt")).toBe(false);
    expect(isWorkspaceObservablePath("node_modules/pkg/index.js")).toBe(false);
    expect(isWorkspaceObservablePath("target/classes/App.class")).toBe(false);
  });

  it("returns repository metadata and changed files for a git workspace", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-git-status-"));
    execFileSync("git", ["init"], { cwd: workspace });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: workspace });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: workspace });
    writeFileSync(join(workspace, "README.md"), "# demo\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: workspace });
    execFileSync("git", ["commit", "-m", "init"], { cwd: workspace });
    writeFileSync(join(workspace, "README.md"), "# changed\n", "utf8");
    writeFileSync(join(workspace, "notes.md"), "notes\n", "utf8");

    const status = await getWorkspaceGitStatus({ workspacePath: workspace });

    expect(status.git.available).toBe(true);
    expect(status.git.isRepo).toBe(true);
    expect(status.git.clean).toBe(false);
    expect(status.files.map((file) => file.path)).toEqual(["README.md", "notes.md"]);
    expect(status.files.find((file) => file.path === "README.md")?.status).toBe("modified");
    expect(status.files.find((file) => file.path === "notes.md")?.status).toBe("untracked");
  });

  it("returns a non-repo status without throwing", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-non-git-"));
    const status = await getWorkspaceGitStatus({ workspacePath: workspace });
    expect(status.git).toMatchObject({
      available: true,
      isRepo: false,
      branch: null,
      head: null,
      clean: true
    });
    expect(status.files).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-git-status.test.ts
```

Expected: FAIL because `workspace-git-status.ts` and `workspace-ignore.ts` do not exist.

- [ ] **Step 3: Implement shared workspace ignore rules**

Create `apps/agent-dialog/src/workspace/workspace-ignore.ts`:

```ts
const IGNORED_ROOT_SEGMENTS = new Set([
  ".git",
  ".agent-state",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".turbo",
  "target",
  "vendor"
]);

export function normalizeWorkspaceRelativePath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\/+/, "");
}

export function isWorkspaceObservablePath(path: string): boolean {
  const normalized = normalizeWorkspaceRelativePath(path);
  if (normalized.length === 0 || normalized.includes("\u0000")) {
    return false;
  }
  const segments = normalized.split("/").filter(Boolean);
  if (segments.includes("..")) {
    return false;
  }
  return !IGNORED_ROOT_SEGMENTS.has(segments[0] ?? "");
}
```

- [ ] **Step 4: Implement git status service**

Create `apps/agent-dialog/src/workspace/workspace-git-status.ts`:

```ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolveWorkspacePath } from "./workspace-path";
import { isWorkspaceObservablePath } from "./workspace-ignore";

const execFileAsync = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 3000;

export type WorkspaceGitFileStatus =
  | "modified"
  | "added"
  | "deleted"
  | "renamed"
  | "copied"
  | "untracked"
  | "unknown";

export interface WorkspaceGitStatusFile {
  path: string;
  status: WorkspaceGitFileStatus;
  staged: boolean;
  unstaged: boolean;
}

export interface WorkspaceGitStatus {
  workspacePath: string;
  git: {
    available: boolean;
    isRepo: boolean;
    branch: string | null;
    head: string | null;
    clean: boolean;
  };
  files: WorkspaceGitStatusFile[];
  refreshedAt: string;
}

export async function getWorkspaceGitStatus(input: { workspacePath: string; timeoutMs?: number }): Promise<WorkspaceGitStatus> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const timeout = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const refreshedAt = new Date().toISOString();

  try {
    await execGit(root, ["rev-parse", "--is-inside-work-tree"], timeout);
  } catch (error) {
    if (isCommandMissing(error)) {
      return emptyStatus(root, refreshedAt, false, false);
    }
    return emptyStatus(root, refreshedAt, true, false);
  }

  const [branch, head, porcelain] = await Promise.all([
    execGit(root, ["rev-parse", "--abbrev-ref", "HEAD"], timeout).then((value) => value.trim()).catch(() => null),
    execGit(root, ["rev-parse", "--short", "HEAD"], timeout).then((value) => value.trim()).catch(() => null),
    execGit(root, ["status", "--porcelain=v1", "-z"], timeout)
  ]);
  const files = parseGitStatusPorcelain(porcelain);
  return {
    workspacePath: root,
    git: {
      available: true,
      isRepo: true,
      branch,
      head,
      clean: files.length === 0
    },
    files,
    refreshedAt
  };
}

export function parseGitStatusPorcelain(output: string): WorkspaceGitStatusFile[] {
  return output
    .split("\u0000")
    .filter(Boolean)
    .map((entry) => {
      const indexStatus = entry[0] ?? " ";
      const workTreeStatus = entry[1] ?? " ";
      const rawPath = entry.slice(3);
      const path = rawPath.includes(" -> ") ? rawPath.split(" -> ").at(-1)! : rawPath;
      return {
        path,
        status: mapGitStatus(indexStatus, workTreeStatus),
        staged: indexStatus !== " " && indexStatus !== "?",
        unstaged: workTreeStatus !== " " || indexStatus === "?"
      };
    })
    .filter((file) => isWorkspaceObservablePath(file.path))
    .sort((a, b) => a.path.localeCompare(b.path));
}

async function execGit(cwd: string, args: string[], timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, timeout: timeoutMs });
  return stdout;
}

function emptyStatus(workspacePath: string, refreshedAt: string, available: boolean, isRepo: boolean): WorkspaceGitStatus {
  return {
    workspacePath,
    git: {
      available,
      isRepo,
      branch: null,
      head: null,
      clean: true
    },
    files: [],
    refreshedAt
  };
}

function mapGitStatus(indexStatus: string, workTreeStatus: string): WorkspaceGitFileStatus {
  const code = indexStatus === " " ? workTreeStatus : indexStatus;
  if (indexStatus === "?" && workTreeStatus === "?") return "untracked";
  if (code === "M") return "modified";
  if (code === "A") return "added";
  if (code === "D") return "deleted";
  if (code === "R") return "renamed";
  if (code === "C") return "copied";
  return "unknown";
}

function isCommandMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT";
}
```

- [ ] **Step 5: Reuse ignore rules in workspace file listing**

Modify `apps/agent-dialog/src/workspace/workspace-files.ts`:

```ts
import { isWorkspaceObservablePath } from "./workspace-ignore";
```

Replace the hidden-path check inside `walk()`:

```ts
if (!isWorkspaceObservablePath(rel)) {
  continue;
}
```

Replace the read guard:

```ts
if (!isWorkspaceObservablePath(resolved.relativePath)) {
  throw new Error("INVALID_FILE_PATH");
}
```

Keep `resolveWorkspacePath()` as the path traversal boundary.

- [ ] **Step 6: Update file list test for shared ignore rules**

Modify `apps/agent-dialog/tests/workspace-files.test.ts` so the first test also creates `.agent-state` and `target` files:

```ts
mkdirSync(join(workspace, ".agent-state", "uploads"), { recursive: true });
writeFileSync(join(workspace, ".agent-state", "uploads", "hidden.md"), "hidden", "utf8");
mkdirSync(join(workspace, "target"), { recursive: true });
writeFileSync(join(workspace, "target", "App.class"), "hidden", "utf8");

expect(files.entries.map((entry) => entry.path)).not.toContain(".agent-state/uploads/hidden.md");
expect(files.entries.map((entry) => entry.path)).not.toContain("target/App.class");
```

- [ ] **Step 7: Run agent-dialog workspace core tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-git-status.test.ts tests/workspace-files.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit workspace core**

```bash
git add apps/agent-dialog/src/workspace/workspace-ignore.ts \
  apps/agent-dialog/src/workspace/workspace-git-status.ts \
  apps/agent-dialog/src/workspace/workspace-files.ts \
  apps/agent-dialog/tests/workspace-git-status.test.ts \
  apps/agent-dialog/tests/workspace-files.test.ts
git commit -m "feat: add workspace git status"
```

---

### Task 2: Observation Store And Snapshot Diff

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-observation.ts`
- Create: `apps/agent-dialog/tests/workspace-observation.test.ts`

- [ ] **Step 1: Write failing observation tests**

Create `apps/agent-dialog/tests/workspace-observation.test.ts`:

```ts
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WorkspaceObservationStore } from "../src/workspace/workspace-observation";

describe("workspace observation store", () => {
  it("detects created, updated, and deleted files while ignoring runtime paths", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-"));
    const workspacePath = join(root, "workspace");
    const stateRoot = join(root, ".agent-state");
    mkdirSync(join(workspacePath, "src"), { recursive: true });
    mkdirSync(join(workspacePath, ".agent-state"), { recursive: true });
    writeFileSync(join(workspacePath, "src", "App.tsx"), "one\n", "utf8");
    writeFileSync(join(workspacePath, ".agent-state", "hidden.json"), "hidden\n", "utf8");

    const store = new WorkspaceObservationStore({ workspacePath, stateRoot });
    expect(store.refreshSnapshot()).toEqual([]);

    writeFileSync(join(workspacePath, "src", "App.tsx"), "two\n", "utf8");
    writeFileSync(join(workspacePath, "src", "New.tsx"), "new\n", "utf8");
    const changes = store.refreshSnapshot();

    expect(changes.map((change) => [change.path, change.changeType])).toEqual([
      ["src/App.tsx", "updated"],
      ["src/New.tsx", "created"]
    ]);

    unlinkSync(join(workspacePath, "src", "New.tsx"));
    expect(store.refreshSnapshot().map((change) => [change.path, change.changeType])).toEqual([["src/New.tsx", "deleted"]]);
  });

  it("persists and restores recent changes", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-persist-"));
    const workspacePath = join(root, "workspace");
    const stateRoot = join(root, ".agent-state");
    mkdirSync(workspacePath, { recursive: true });

    const first = new WorkspaceObservationStore({ workspacePath, stateRoot });
    first.recordFileChange({ path: "src/App.tsx", changeType: "updated", source: "provider" });

    const second = new WorkspaceObservationStore({ workspacePath, stateRoot });
    expect(second.listChanges().changes).toEqual([
      expect.objectContaining({
        path: "src/App.tsx",
        changeType: "updated",
        source: "provider"
      })
    ]);
    expect(existsSync(join(stateRoot, "workspace-observation.json"))).toBe(true);
  });

  it("deduplicates by path and keeps the latest change", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-dedupe-"));
    const store = new WorkspaceObservationStore({
      workspacePath: join(root, "workspace"),
      stateRoot: join(root, ".agent-state")
    });

    store.recordFileChange({ path: "src/App.tsx", changeType: "created", source: "observer" });
    store.recordFileChange({ path: "src/App.tsx", changeType: "updated", source: "git_status", gitStatus: "modified" });

    expect(store.listChanges().changes).toHaveLength(1);
    expect(store.listChanges().changes[0]).toMatchObject({
      path: "src/App.tsx",
      changeType: "updated",
      source: "git_status",
      gitStatus: "modified"
    });
  });

  it("ignores corrupted persisted state", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-corrupt-"));
    const stateRoot = join(root, ".agent-state");
    mkdirSync(stateRoot, { recursive: true });
    writeFileSync(join(stateRoot, "workspace-observation.json"), "{bad json", "utf8");

    const store = new WorkspaceObservationStore({ workspacePath: join(root, "workspace"), stateRoot });
    expect(store.listChanges().changes).toEqual([]);
    expect(readFileSync(join(stateRoot, "workspace-observation.json"), "utf8")).toContain("{bad json");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-observation.test.ts
```

Expected: FAIL because `workspace-observation.ts` does not exist.

- [ ] **Step 3: Implement observation DTOs and cache**

Create `apps/agent-dialog/src/workspace/workspace-observation.ts` with these exported shapes:

```ts
export type WorkspaceChangeType = "created" | "updated" | "deleted";
export type WorkspaceChangeSource = "provider" | "observer" | "git_status";

export interface WorkspaceChangedFile {
  path: string;
  changeType: WorkspaceChangeType;
  source: WorkspaceChangeSource;
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface WorkspaceChangesList {
  workspacePath: string;
  changes: WorkspaceChangedFile[];
  refreshedAt: string;
}
```

Implement `WorkspaceObservationStore`:

```ts
export class WorkspaceObservationStore {
  constructor(private readonly options: { workspacePath: string; stateRoot: string; maxChanges?: number }) {}

  listChanges(): WorkspaceChangesList;
  recordFileChange(input: Omit<WorkspaceChangedFile, "firstSeenAt" | "lastSeenAt">): WorkspaceChangedFile | null;
  recordGitStatus(files: Array<{ path: string; status: WorkspaceChangedFile["gitStatus"] }>): WorkspaceChangedFile[];
  refreshSnapshot(): WorkspaceChangedFile[];
}
```

Implementation requirements:

1. Persist to `join(stateRoot, "workspace-observation.json")`.
2. Create `stateRoot` if missing.
3. Load persisted changes in the constructor.
4. If persisted JSON is invalid, start with an empty cache and do not throw.
5. Ignore paths where `isWorkspaceObservablePath(path)` is false.
6. Keep at most `maxChanges ?? 50` entries.
7. Sort new changes by path for deterministic tests.

- [ ] **Step 4: Implement snapshot scanning**

Inside `workspace-observation.ts`, implement snapshot entries:

```ts
interface WorkspaceSnapshotEntry {
  path: string;
  sizeBytes: number;
  modifiedAtMs: number;
}
```

Use synchronous `readdirSync` / `statSync` like `workspace-files.ts` for first version. Limits:

```ts
const DEFAULT_MAX_DEPTH = 8;
const DEFAULT_MAX_ENTRIES = 2000;
```

`refreshSnapshot()` behavior:

1. First call captures baseline and returns `[]`.
2. Later calls compare path, size, and mtime.
3. Missing old path becomes `deleted`.
4. New path becomes `created`.
5. Existing changed path becomes `updated`.
6. Each detected change is passed through `recordFileChange({ source: "observer" })`.

- [ ] **Step 5: Run observation tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-observation.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit observation store**

```bash
git add apps/agent-dialog/src/workspace/workspace-observation.ts \
  apps/agent-dialog/tests/workspace-observation.test.ts
git commit -m "feat: persist workspace changed files"
```

---

### Task 3: Agent Dialog Workspace Observation Routes

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`
- Modify: `docs/protocols/session-runtime.md`

- [ ] **Step 1: Add failing route tests**

In `apps/agent-dialog/tests/session-routes.test.ts`, add tests that create a session with temp `workspacePath` and `stateRoot`, then call:

```ts
const gitResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${sessionId}/workspace/git/status`
});
expect(gitResponse.statusCode).toBe(200);
expect(gitResponse.json()).toMatchObject({
  sessionId,
  git: {
    available: true,
    isRepo: false,
    clean: true
  },
  files: []
});

const changesResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${sessionId}/workspace/changes`
});
expect(changesResponse.statusCode).toBe(200);
expect(changesResponse.json()).toMatchObject({
  sessionId,
  changes: []
});
```

Add a missing session assertion:

```ts
const response = await app.inject({
  method: "GET",
  url: "/v1/sessions/missing/workspace/changes"
});
expect(response.statusCode).toBe(404);
expect(response.json().error.code).toBe("SESSION_NOT_FOUND");
```

- [ ] **Step 2: Run route tests to verify failure**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: FAIL with 404 for the new workspace observation routes.

- [ ] **Step 3: Add route handlers**

Modify `apps/agent-dialog/src/routes/session-routes.ts` imports:

```ts
import { getWorkspaceGitStatus } from "../workspace/workspace-git-status";
```

Add routes after existing workspace file routes:

```ts
app.get("/v1/sessions/:sessionId/workspace/git/status", async (request, reply) => {
  const params = z.object({ sessionId: z.string() }).parse(request.params);
  try {
    const process = options.supervisor.requireProcess(params.sessionId);
    const status = await getWorkspaceGitStatus({ workspacePath: process.view.workspacePath });
    const changes = process.recordWorkspaceGitStatus(status.files);
    return {
      sessionId: params.sessionId,
      ...status,
      observedChanges: changes
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "workspace git status failed";
    return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
      error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_GIT_STATUS_FAILED", message }
    });
  }
});

app.get("/v1/sessions/:sessionId/workspace/changes", async (request, reply) => {
  const params = z.object({ sessionId: z.string() }).parse(request.params);
  try {
    const process = options.supervisor.requireProcess(params.sessionId);
    return {
      sessionId: params.sessionId,
      ...process.listWorkspaceChanges()
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "workspace observation failed";
    return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
      error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_OBSERVATION_FAILED", message }
    });
  }
});
```

This step depends on Task 4 methods on `DialogProcess`. Temporarily add compile-only stubs in Task 4 before expecting typecheck to pass.

- [ ] **Step 4: Add session runtime docs entry**

Modify `docs/protocols/session-runtime.md` under `agent-dialog 运行期直连接口`:

```md
- `GET /v1/sessions/:sessionId/workspace/git/status`
- `GET /v1/sessions/:sessionId/workspace/changes`
```

- [ ] **Step 5: Run route tests after Task 4 stubs exist**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: PASS after Task 4 exposes `recordWorkspaceGitStatus()` and `listWorkspaceChanges()`.

- [ ] **Step 6: Commit routes**

```bash
git add apps/agent-dialog/src/routes/session-routes.ts \
  apps/agent-dialog/tests/session-routes.test.ts \
  docs/protocols/session-runtime.md
git commit -m "feat: expose workspace observation routes"
```

---

### Task 4: Wire Observation Into Dialog Process And Events

**Files:**
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- Modify: `docs/protocols/agent-event.md`
- Modify: `docs/protocols/workspace-observability.md`

- [ ] **Step 1: Write failing process-level expectations**

In an existing `DialogProcess` test or a new test section in `apps/agent-dialog/tests/sessions/dialog-process.test.ts`, add:

```ts
it("persists provider file changes and restores them through process APIs", async () => {
  const workspacePath = mkdtempSync(join(tmpdir(), "vibe-work-process-workspace-"));
  const stateRoot = mkdtempSync(join(tmpdir(), "vibe-work-process-state-"));
  const provider = {
    async *run(input: ProviderRunInput) {
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "file_changed",
        payload: {
          path: "src/App.tsx",
          changeType: "updated",
          source: "provider"
        }
      });
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "assistant.message",
        payload: { text: "done" }
      });
    }
  } satisfies ProviderAdapter;

  const process = new DialogProcess(
    {
      agentDialogSessionId: "adlg_test",
      projectId: "project_1",
      agentSessionId: "agent_1",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      availableModels: ["fake-default"],
      gateway: { enabled: false, source: "none" }
    },
    provider,
    { model: "fake-default", permissionMode: "default", thinkingEnabled: false }
  );

  await process.queueMessage({ input: { text: "change file" } });
  await waitForProcessIdle(process);

  expect(process.listWorkspaceChanges().changes).toEqual([
    expect.objectContaining({
      path: "src/App.tsx",
      changeType: "updated",
      source: "provider"
    })
  ]);
});
```

If the file lacks helper imports, use the local patterns already in `dialog-process.test.ts` for provider fakes and idle waiting.

- [ ] **Step 2: Run process tests to verify failure**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts
```

Expected: FAIL because `DialogProcess` has no workspace observation APIs.

- [ ] **Step 3: Extend event payload typing**

Modify `apps/agent-dialog/src/events/agent-event.ts`:

```ts
export interface FileChangedPayload {
  path: string;
  changeType?: "created" | "updated" | "deleted";
  source?: "provider" | "observer" | "git_status";
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
}
```

Keep `AgentEventType` unchanged.

- [ ] **Step 4: Add observation store to DialogProcess**

Modify `apps/agent-dialog/src/sessions/dialog-process.ts` imports:

```ts
import { type AgentEventEnvelope, createEvent, type FileChangedPayload } from "../events/agent-event";
import { WorkspaceObservationStore, type WorkspaceChangedFile } from "../workspace/workspace-observation";
import type { WorkspaceGitStatusFile } from "../workspace/workspace-git-status";
```

Add property:

```ts
private readonly workspaceObservation: WorkspaceObservationStore;
```

Initialize in constructor after `RuntimeStateStore`:

```ts
this.workspaceObservation = new WorkspaceObservationStore({
  workspacePath: this.view.workspacePath,
  stateRoot: this.view.stateRoot
});
this.workspaceObservation.refreshSnapshot();
```

Add public methods:

```ts
listWorkspaceChanges() {
  return this.workspaceObservation.listChanges();
}

recordWorkspaceGitStatus(files: WorkspaceGitStatusFile[]): WorkspaceChangedFile[] {
  const changes = this.workspaceObservation.recordGitStatus(files);
  for (const change of changes) {
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        type: "file_changed",
        payload: toFileChangedPayload(change)
      })
    );
  }
  return changes;
}
```

Add helper:

```ts
function toFileChangedPayload(change: WorkspaceChangedFile): FileChangedPayload {
  return {
    path: change.path,
    changeType: change.changeType,
    source: change.source,
    gitStatus: change.gitStatus,
    sizeBytes: change.sizeBytes,
    modifiedAt: change.modifiedAt
  };
}
```

- [ ] **Step 5: Capture provider file_changed events and turn-completed snapshot diff**

Inside the `for await` loop in `runProvider()`, before `this.appendEvent(event)`:

```ts
if (event.type === "file_changed") {
  const payload = event.payload as FileChangedPayload;
  if (payload.path) {
    this.workspaceObservation.recordFileChange({
      path: payload.path,
      changeType: payload.changeType ?? "updated",
      source: payload.source ?? "provider",
      gitStatus: payload.gitStatus,
      sizeBytes: payload.sizeBytes,
      modifiedAt: payload.modifiedAt
    });
  }
}
```

After the provider loop and before process state is set idle/waiting:

```ts
for (const change of this.workspaceObservation.refreshSnapshot()) {
  this.appendEvent(
    createEvent({
      sessionId: this.view.agentDialogSessionId,
      runId: input.runId,
      type: "file_changed",
      payload: toFileChangedPayload(change)
    })
  );
}
```

- [ ] **Step 6: Verify provider event compatibility**

Update `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts` only if the existing assertion assumes the old exact payload. New assertion should allow enhanced fields:

```ts
expect(fileChangedEvent).toMatchObject({
  type: "file_changed",
  payload: {
    path: expect.any(String)
  }
});
```

- [ ] **Step 7: Update AgentEvent protocol docs**

Modify `docs/protocols/agent-event.md` key payload section:

```md
- `file_changed.payload` 至少包含：
  - `path`
  - 可选 `changeType`，缺省按 `updated` 处理
  - 可选 `source`：`provider`、`observer`、`git_status`
  - 可选 `gitStatus`：`modified`、`added`、`deleted`、`renamed`、`copied`、`untracked`、`unknown`
```

- [ ] **Step 8: Run process and provider tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts tests/providers/codex-app-server-provider-contract.test.ts
```

Expected: PASS.

- [ ] **Step 9: Commit process wiring**

```bash
git add apps/agent-dialog/src/events/agent-event.ts \
  apps/agent-dialog/src/sessions/dialog-process.ts \
  apps/agent-dialog/tests/sessions/dialog-process.test.ts \
  apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts \
  docs/protocols/agent-event.md \
  docs/protocols/workspace-observability.md
git commit -m "feat: observe workspace file changes"
```

---

### Task 5: Web API Client And Changed Files UI

**Files:**
- Create: `apps/web/src/components/files/changed-files-list.tsx`
- Create: `apps/web/src/components/files/changed-files-list.test.tsx`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.test.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
- Modify: `apps/web/src/components/files/workspace-files-panel.test.tsx`

- [ ] **Step 1: Write failing reducer tests for enhanced file_changed payload**

Modify `apps/web/src/lib/agent-events/event-reducer.test.ts`:

```ts
it("merges enhanced file_changed payloads and keeps latest state per path", () => {
  const first = reduceAgentEvent(initialSessionRuntimeState, {
    seq: 1,
    sessionId: "adlg_1",
    type: "file_changed",
    timestamp: "2026-05-11T12:00:00.000Z",
    payload: {
      path: "src/App.tsx",
      changeType: "created",
      source: "observer",
      modifiedAt: "2026-05-11T12:00:00.000Z"
    }
  });
  const second = reduceAgentEvent(first, {
    seq: 2,
    sessionId: "adlg_1",
    type: "file_changed",
    timestamp: "2026-05-11T12:00:01.000Z",
    payload: {
      path: "src/App.tsx",
      changeType: "updated",
      source: "git_status",
      gitStatus: "modified"
    }
  });

  expect(second.changedFiles).toEqual([
    {
      path: "src/App.tsx",
      changeType: "updated",
      source: "git_status",
      gitStatus: "modified",
      lastSeenAt: "2026-05-11T12:00:01.000Z"
    }
  ]);
});
```

- [ ] **Step 2: Run reducer test to verify failure**

Run:

```bash
pnpm --dir apps/web test -- src/lib/agent-events/event-reducer.test.ts
```

Expected: FAIL because `ChangedFile` does not include `source`, `gitStatus`, or `lastSeenAt`.

- [ ] **Step 3: Extend Web API types and clients**

Modify `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export type WorkspaceGitFileStatus = "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";

export interface WorkspaceGitStatusFile {
  path: string;
  status: WorkspaceGitFileStatus;
  staged: boolean;
  unstaged: boolean;
}

export interface WorkspaceGitStatus {
  sessionId: string;
  workspacePath: string;
  git: {
    available: boolean;
    isRepo: boolean;
    branch: string | null;
    head: string | null;
    clean: boolean;
  };
  files: WorkspaceGitStatusFile[];
  refreshedAt: string;
}

export interface WorkspaceChangedFile {
  path: string;
  changeType: "created" | "updated" | "deleted";
  source: "provider" | "observer" | "git_status";
  gitStatus?: WorkspaceGitFileStatus;
  sizeBytes?: number;
  modifiedAt?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
}

export interface WorkspaceChanges {
  sessionId: string;
  workspacePath: string;
  changes: WorkspaceChangedFile[];
  refreshedAt: string;
}
```

Add functions:

```ts
export async function getWorkspaceGitStatus(input: {
  agentDialogBaseUrl: string;
  agentDialogSessionId: string;
  accessToken?: string;
}): Promise<WorkspaceGitStatus> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/status`,
    authInit(input.accessToken),
  );
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(body?.error?.message ?? `git status 读取失败：HTTP ${response.status}`);
  }
  return response.json() as Promise<WorkspaceGitStatus>;
}

export async function listWorkspaceChanges(input: {
  agentDialogBaseUrl: string;
  agentDialogSessionId: string;
  accessToken?: string;
}): Promise<WorkspaceChanges> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/changes`,
    authInit(input.accessToken),
  );
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(body?.error?.message ?? `workspace 变更读取失败：HTTP ${response.status}`);
  }
  return response.json() as Promise<WorkspaceChanges>;
}
```

- [ ] **Step 4: Extend event payload and reducer**

Modify `apps/web/src/lib/agent-events/event-types.ts`:

```ts
export interface FileChangedPayload {
  path?: string;
  changeType?: "created" | "updated" | "deleted";
  source?: "provider" | "observer" | "git_status";
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
}
```

Modify `ChangedFile` in `event-reducer.ts`:

```ts
export interface ChangedFile {
  path: string;
  changeType: "created" | "updated" | "deleted";
  source?: "provider" | "observer" | "git_status";
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
  lastSeenAt?: string;
}
```

Update `appendChangedFile()`:

```ts
return [
  {
    path: payload.path,
    changeType: payload.changeType ?? "updated",
    source: payload.source,
    gitStatus: payload.gitStatus,
    sizeBytes: payload.sizeBytes,
    modifiedAt: payload.modifiedAt,
    lastSeenAt: event.timestamp,
  },
  ...changedFiles.filter((file) => file.path !== payload.path),
].slice(0, 20)
```

- [ ] **Step 5: Create changed files list component**

Create `apps/web/src/components/files/changed-files-list.tsx`:

```tsx
import { FileClock, FilePlus2, FileX2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChangedFile } from "@/lib/agent-events/event-reducer";

interface ChangedFilesListProps {
  changedFiles: ChangedFile[];
  onOpenFile: (path: string) => void;
}

export function ChangedFilesList({ changedFiles, onOpenFile }: ChangedFilesListProps) {
  if (changedFiles.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="text-xs font-medium text-muted-foreground">最近变更</div>
      {changedFiles.map((file) => {
        const deleted = file.changeType === "deleted";
        const Icon = iconForChange(file.changeType);
        return (
          <Button
            key={file.path}
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2 px-3 py-2 text-left"
            onClick={() => onOpenFile(file.path)}
          >
            <Icon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{file.path}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {labelForChange(file.changeType)}
                {file.gitStatus ? ` · ${file.gitStatus}` : ""}
                {deleted ? " · 文件可能已删除" : ""}
              </span>
            </span>
          </Button>
        );
      })}
    </div>
  );
}

function iconForChange(changeType: ChangedFile["changeType"]) {
  if (changeType === "created") return FilePlus2;
  if (changeType === "deleted") return FileX2;
  if (changeType === "updated") return Pencil;
  return FileClock;
}

function labelForChange(changeType: ChangedFile["changeType"]) {
  if (changeType === "created") return "新增";
  if (changeType === "deleted") return "删除";
  return "修改";
}
```

- [ ] **Step 6: Add changed files list test**

Create `apps/web/src/components/files/changed-files-list.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChangedFilesList } from "./changed-files-list";

describe("ChangedFilesList", () => {
  it("renders changed files and opens the selected path", () => {
    const onOpenFile = vi.fn();
    render(
      <ChangedFilesList
        changedFiles={[
          { path: "src/App.tsx", changeType: "updated", source: "git_status", gitStatus: "modified" },
          { path: "old.txt", changeType: "deleted", source: "observer" }
        ]}
        onOpenFile={onOpenFile}
      />,
    );

    expect(screen.getByText("src/App.tsx")).toBeInTheDocument();
    expect(screen.getByText(/modified/)).toBeInTheDocument();
    expect(screen.getByText("old.txt")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /src\\/App.tsx/ }));
    expect(onOpenFile).toHaveBeenCalledWith("src/App.tsx");
  });
});
```

- [ ] **Step 7: Load workspace changes in the project hook**

Modify `apps/web/src/hooks/use-project-workspace-session.ts` imports:

```ts
import { listWorkspaceChanges, listWorkspaceFiles } from "@/lib/api/agent-dialog-client";
```

Add query:

```ts
const changesQuery = useQuery({
  queryKey: ["project-workspace-changes", projectId, sessionQuery.data?.session.agentDialogSessionId],
  queryFn: () =>
    listWorkspaceChanges({
      agentDialogBaseUrl: sessionQuery.data!.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionQuery.data!.session.agentDialogSessionId,
      accessToken: sessionQuery.data!.runtimeAccess.accessToken ?? undefined,
    }),
  enabled: sessionQuery.isSuccess,
});
```

Return `changesQuery`.

- [ ] **Step 8: Merge API and SSE changed files in workspace page**

Modify `apps/web/src/pages/project-workspace-page.tsx`:

```tsx
const { projectQuery, sessionQuery, filesQuery, previewQuery, changesQuery } = useProjectWorkspaceSession(projectId);
const changedFiles = mergeChangedFiles(changesQuery.data?.changes ?? [], runtimeState.changedFiles);
```

Use `changedFiles={changedFiles}` for both `WorkspaceFilesPanel` instances.

Add helper at bottom:

```tsx
function mergeChangedFiles(
  apiChanges: Array<{ path: string; changeType: "created" | "updated" | "deleted"; source?: "provider" | "observer" | "git_status"; gitStatus?: string; lastSeenAt?: string }>,
  streamChanges: Array<{ path: string; changeType: "created" | "updated" | "deleted"; source?: "provider" | "observer" | "git_status"; gitStatus?: string; lastSeenAt?: string }>,
) {
  const byPath = new Map<string, (typeof streamChanges)[number]>();
  for (const change of apiChanges) byPath.set(change.path, change);
  for (const change of streamChanges) byPath.set(change.path, change);
  return [...byPath.values()].slice(0, 20);
}
```

Optionally add a small `useEffect`:

```tsx
useEffect(() => {
  if (runtimeState.changedFiles.length > 0) {
    void filesQuery.refetch();
    void changesQuery.refetch();
  }
}, [runtimeState.changedFiles.length]);
```

Import `useEffect` if this refresh hook is added.

- [ ] **Step 9: Use ChangedFilesList in workspace panel**

Modify `apps/web/src/components/files/workspace-files-panel.tsx`:

```tsx
import { ChangedFilesList } from "./changed-files-list";
```

Replace the inline recent changes block with:

```tsx
{!reading ? <ChangedFilesList changedFiles={changedFiles} onOpenFile={(path) => void onSelectFile(path)} /> : null}
```

Deleted files will call `readWorkspaceFile` and surface the existing read error through `onFileOpen`.

- [ ] **Step 10: Run Web tests**

Run:

```bash
pnpm --dir apps/web test -- src/lib/agent-events/event-reducer.test.ts src/components/files/changed-files-list.test.tsx src/components/files/workspace-files-panel.test.tsx
```

Expected: PASS.

- [ ] **Step 11: Commit Web UI**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts \
  apps/web/src/lib/agent-events/event-types.ts \
  apps/web/src/lib/agent-events/event-reducer.ts \
  apps/web/src/lib/agent-events/event-reducer.test.ts \
  apps/web/src/hooks/use-project-workspace-session.ts \
  apps/web/src/pages/project-workspace-page.tsx \
  apps/web/src/components/files/changed-files-list.tsx \
  apps/web/src/components/files/changed-files-list.test.tsx \
  apps/web/src/components/files/workspace-files-panel.tsx \
  apps/web/src/components/files/workspace-files-panel.test.tsx
git commit -m "feat: show workspace changed files"
```

---

### Task 6: Docs, Smoke, And Full Verification

**Files:**
- Create: `docs/runbooks/workspace-observability-smoke.md`
- Modify: `README.md`
- Modify: `docs/.ai/doc-index.yaml`
- Modify: `docs/modules/agent-dialog/FLOWS.md`
- Modify: `docs/modules/web/FLOWS.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/runbooks/README.md`
- Modify: `docs/superpowers/plans/2026-05-11-agent-dialog-workspace-observability-plan.md`

- [ ] **Step 1: Add smoke runbook**

Create `docs/runbooks/workspace-observability-smoke.md`:

````md
# Workspace Observability Smoke

日期：2026-05-11  
状态：当前事实

## 前置条件

启动 `agent-dialog`、`control-plane` 和 `web`：

```bash
./scripts/dev/start-agent-dialog.sh
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
./scripts/dev/start-web.sh
```

## API 验收

1. 创建或恢复一个项目 session。
2. 在 workspace 内创建 git repo，修改、新增、删除文件。
3. 调用：

```bash
curl -s http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/workspace/git/status
curl -s http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/workspace/changes
```

预期：

- git repo 返回 `git.isRepo=true`。
- 修改文件返回 `status=modified`。
- 新文件返回 `status=untracked`。
- `.git`、`.agent-state`、`node_modules` 不出现在 `files` 或 `changes`。

## Web 验收

1. 打开 `http://127.0.0.1:5173`。
2. 进入项目工作台。
3. 让 agent 修改或创建一个文件。
4. 文件面板应显示“最近变更”。
5. 点击仍存在的 changed file，应在 preview 文件 tab 打开内容。
6. 刷新页面后，最近变更仍从 `/workspace/changes` 恢复。
````

- [ ] **Step 2: Update docs indexes**

Update:

```md
README.md
docs/.ai/doc-index.yaml
docs/runbooks/README.md
docs/protocols/README.md
```

Required entries:

```md
- `docs/runbooks/workspace-observability-smoke.md`：workspace observability 专项 smoke，覆盖 git status、changed files 和 Web 最近变更面板。
```

In `docs/.ai/doc-index.yaml`, add the runbook under `runbooks.docs`.

- [ ] **Step 3: Update module flows**

In `docs/modules/agent-dialog/FLOWS.md`, add a “Workspace 观测” section:

```md
## Workspace 观测

1. Web 调用 `/workspace/git/status` 读取 git repo 状态。
2. `agent-dialog` 使用受限 git 命令解析 porcelain 输出，并过滤隐藏路径。
3. provider 或 observer 发现文件变化时，`DialogProcess` 记录到 `WorkspaceObservationStore`。
4. `WorkspaceObservationStore` 写入 `<stateRoot>/workspace-observation.json`。
5. Web 可通过 `/workspace/changes` 恢复最近变更。
```

In `docs/modules/web/FLOWS.md`, extend “Workspace 文件面板”:

```md
6. `useProjectWorkspaceSession` 同时读取 `/workspace/changes`。
7. SSE `file_changed` 与 API changes 按 path 合并。
8. `ChangedFilesList` 展示最近变更并复用文件读取 API 打开文件。
```

- [ ] **Step 4: Run full verification**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
git diff --check
```

Expected: all commands PASS.

- [ ] **Step 5: Mark completed plan checkboxes**

After every implementation step passes, update this plan by replacing completed task checkboxes with `[x]`.

Verify only the header example remains unchecked if needed:

```bash
rg -n -- "- \\[ \\]" docs/superpowers/plans/2026-05-11-agent-dialog-workspace-observability-plan.md
```

- [ ] **Step 6: Commit docs and plan status**

```bash
git add README.md docs/.ai/doc-index.yaml docs/modules/agent-dialog/FLOWS.md docs/modules/web/FLOWS.md \
  docs/protocols/README.md docs/runbooks/README.md docs/runbooks/workspace-observability-smoke.md \
  docs/superpowers/plans/2026-05-11-agent-dialog-workspace-observability-plan.md
git commit -m "docs: document workspace observability smoke"
```

---

## Verification Matrix

| Area | Command |
|---|---|
| agent-dialog workspace core | `pnpm --dir apps/agent-dialog test -- tests/workspace-git-status.test.ts tests/workspace-observation.test.ts tests/workspace-files.test.ts` |
| agent-dialog routes/process | `pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts tests/sessions/dialog-process.test.ts` |
| agent-dialog full | `pnpm --dir apps/agent-dialog test && pnpm --dir apps/agent-dialog typecheck` |
| Web focused | `pnpm --dir apps/web test -- src/lib/agent-events/event-reducer.test.ts src/components/files/changed-files-list.test.tsx src/components/files/workspace-files-panel.test.tsx` |
| Web full | `pnpm --dir apps/web test && pnpm --dir apps/web typecheck && pnpm --dir apps/web lint && pnpm --dir apps/web build` |
| Diff hygiene | `git diff --check` |

## Plan Self-Review

Spec coverage:

- Git status API: Task 1 and Task 3.
- Changed files API and persisted cache: Task 2 and Task 3.
- Enhanced `file_changed` payload: Task 4 and Task 5.
- Ignore rules: Task 1 and Task 2.
- Web changed files panel: Task 5.
- Runbook and indexes: Task 6.
- No control-plane proxy: all APIs stay under `agent-dialog` routes.

Placeholder scan:

- No placeholder markers or incomplete implementation slots are intentionally left in this plan.

Type consistency:

- `WorkspaceChangedFile`, `WorkspaceGitStatusFile`, `FileChangedPayload`, and Web `ChangedFile` use the same status and source names.
