# Workspace File Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 在工作台文件树中支持 workspace 文件编辑、新建、上传、重命名、复制路径、删除和引用到对话。

**Architecture:** agent-dialog 继续作为 sandbox workspace 的唯一文件读写入口，新增文件 mutation 服务并复用现有 `resolveWorkspacePath` 与可观测路径规则。Web 通过 agent-dialog client 调用 mutation API，文件树负责菜单和目录刷新，文件预览负责文本编辑保存，页面层负责打开文件 tab、刷新 changed files 和把文件引用写入对话输入。

**Tech Stack:** TypeScript + Fastify + @fastify/multipart + Vitest、React + TanStack Query + shadcn/ui + lucide-react。

---

日期：2026-05-16  
状态：已实施（2026-05-16）  
关联设计：

- `docs/superpowers/specs/2026-05-16-workspace-file-management-design.md`

---

## 1. File Structure

### 1.1 agent-dialog 文件 mutation

- Create: `apps/agent-dialog/src/workspace/workspace-file-mutations.ts`
  - 提供文本写入、新建文件、新建目录、移动/重命名、删除、上传保存函数。
  - 统一处理路径安全、隐藏文件策略、`.git/` 禁止、大小限制和错误码。
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
  - 增加 `PUT /workspace/files`、`POST /workspace/files`、`POST /workspace/directories`、`PATCH /workspace/files/move`、`DELETE /workspace/files`、`POST /workspace/files/upload`。
  - 将 mutation 结果转换为稳定 JSON 响应和 HTTP 错误。
- Test: `apps/agent-dialog/tests/workspace-file-mutations.test.ts`
  - 覆盖服务层路径安全和文件操作。
- Test: `apps/agent-dialog/tests/session-routes.test.ts`
  - 覆盖路由成功、冲突、隐藏文件、越界和上传。

### 1.2 Web API client

- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - 增加 workspace mutation 类型和请求函数。
  - 统一解析 agent-dialog error body。
- Test: `apps/web/src/lib/api/agent-dialog-client.test.ts`
  - 若已有 fetch client 测试则追加；若没有，新增最小 fetch mock 测试。

### 1.3 Web 文件树操作

- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
  - 增加顶部工具栏按钮。
  - 增加文件/目录右键菜单。
  - 增加创建、重命名、删除、上传操作入口。
  - 增加复制路径和引用到对话回调。
- Test: `apps/web/tests/components/files/workspace-files-panel.test.tsx`
  - 覆盖菜单项、目录目标、复制路径、引用到对话和操作后刷新。

### 1.4 Web 文件编辑

- Modify: `apps/web/src/components/preview/workspace-file-preview.tsx`
  - 增加文本类文件编辑态、保存、取消、保存失败保留内容。
- Test: `apps/web/tests/components/preview/workspace-file-preview.test.tsx`
  - 覆盖 code/text/markdown 编辑保存。

### 1.5 页面联动与对话引用

- Modify: `apps/web/src/pages/project-workspace-page.tsx`
  - 实现保存后刷新 workspace facts。
  - 实现重命名/删除当前打开文件的 tab 同步。
  - 将“引用到对话”传给 `AgentDialogPanel`。
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - 支持外部插入文本到 composer。
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`
  - 覆盖保存刷新、引用到对话和删除当前 tab。

### 1.6 文档

- Modify: `docs/protocols/workspace-file-preview.md`
  - 增补 workspace file mutation API。
- Modify: `docs/runbooks/workspace-observability-smoke.md` 或新增 `docs/runbooks/workspace-file-management-smoke.md`
  - 记录手工验收步骤。
- Modify: `docs/INDEX.md`
  - 登记本执行计划和 runbook。
- Modify: `docs/modules/web/TASKS.md`
  - 实施完成后标记任务验证结果。

---

## 2. Implementation Tasks

### Task 1: 修正需求文档示例并建立 mutation 服务骨架

**Files:**
- Modify: `docs/superpowers/specs/2026-05-16-workspace-file-management-design.md`
- Create: `apps/agent-dialog/src/workspace/workspace-file-mutations.ts`
- Test: `apps/agent-dialog/tests/workspace-file-mutations.test.ts`

- [x] **Step 1: 修正文档中的 DELETE JSON 示例**

把 `recursive` 示例改成合法 JSON：

```json
{
  "path": "src/old.ts",
  "recursive": false
}
```

- [x] **Step 2: 写 mutation 服务失败测试**

在 `apps/agent-dialog/tests/workspace-file-mutations.test.ts` 新增测试，先覆盖目标 API：

```ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  createWorkspaceDirectory,
  createWorkspaceFile,
  deleteWorkspaceEntry,
  moveWorkspaceEntry,
  writeWorkspaceTextFile
} from "../src/workspace/workspace-file-mutations";

function createWorkspace() {
  const workspace = mkdtempSync(join(tmpdir(), "vibe-work-file-mutation-"));
  mkdirSync(join(workspace, "src"), { recursive: true });
  writeFileSync(join(workspace, "src", "App.tsx"), "export const App = () => null\n", "utf8");
  return workspace;
}

describe("workspace file mutations", () => {
  it("writes utf-8 text files inside the workspace", () => {
    const workspace = createWorkspace();
    const result = writeWorkspaceTextFile({
      workspacePath: workspace,
      path: "src/App.tsx",
      content: "export const App = () => <main />\n"
    });

    expect(result).toMatchObject({ path: "src/App.tsx", type: "file" });
    expect(readFileSync(join(workspace, "src", "App.tsx"), "utf8")).toContain("<main />");
  });

  it("creates files and directories without overwriting by default", () => {
    const workspace = createWorkspace();
    createWorkspaceDirectory({ workspacePath: workspace, path: "src/components" });
    createWorkspaceFile({ workspacePath: workspace, path: "src/components/Button.tsx", content: "export {}\n" });

    expect(existsSync(join(workspace, "src", "components", "Button.tsx"))).toBe(true);
    expect(() => createWorkspaceFile({ workspacePath: workspace, path: "src/components/Button.tsx", content: "" })).toThrow("WORKSPACE_FILE_EXISTS");
  });

  it("moves and deletes workspace entries", () => {
    const workspace = createWorkspace();
    moveWorkspaceEntry({ workspacePath: workspace, fromPath: "src/App.tsx", toPath: "src/Main.tsx" });
    expect(existsSync(join(workspace, "src", "Main.tsx"))).toBe(true);
    expect(existsSync(join(workspace, "src", "App.tsx"))).toBe(false);

    deleteWorkspaceEntry({ workspacePath: workspace, path: "src/Main.tsx" });
    expect(existsSync(join(workspace, "src", "Main.tsx"))).toBe(false);
  });

  it("rejects traversal and .git paths", () => {
    const workspace = createWorkspace();
    expect(() => writeWorkspaceTextFile({ workspacePath: workspace, path: "../secret.txt", content: "x" })).toThrow("INVALID_FILE_PATH");
    expect(() => writeWorkspaceTextFile({ workspacePath: workspace, path: ".git/config", content: "x", includeHidden: true })).toThrow("INVALID_FILE_PATH");
  });
});
```

- [x] **Step 3: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- workspace-file-mutations
```

Expected: FAIL，模块 `workspace-file-mutations` 不存在。

- [x] **Step 4: 创建 mutation 服务最小实现**

在 `apps/agent-dialog/src/workspace/workspace-file-mutations.ts` 创建：

```ts
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";

export const MAX_WORKSPACE_TEXT_WRITE_BYTES = 512 * 1024;

export interface WorkspaceMutationResult {
  path: string;
  name: string;
  type: "file" | "directory";
  sizeBytes: number;
  modifiedAt: string;
}

export function writeWorkspaceTextFile(input: {
  workspacePath: string;
  path: string;
  content: string;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const resolved = resolveMutableWorkspacePath(input.workspacePath, input.path, input.includeHidden);
  if (!existsSync(resolved.target)) {
    throw new Error("FILE_NOT_FOUND");
  }
  const stat = statSync(resolved.target);
  if (stat.isDirectory()) {
    throw new Error("WORKSPACE_TARGET_IS_DIRECTORY");
  }
  assertTextSize(input.content);
  writeFileSync(resolved.target, input.content, "utf8");
  return mutationResult(resolved.relativePath, resolved.target);
}

export function createWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  content?: string;
  overwrite?: boolean;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const resolved = resolveMutableWorkspacePath(input.workspacePath, input.path, input.includeHidden);
  const parent = dirname(resolved.target);
  if (!existsSync(parent)) {
    throw new Error("PARENT_DIRECTORY_NOT_FOUND");
  }
  if (existsSync(resolved.target) && !input.overwrite) {
    throw new Error("WORKSPACE_FILE_EXISTS");
  }
  assertTextSize(input.content ?? "");
  writeFileSync(resolved.target, input.content ?? "", "utf8");
  return mutationResult(resolved.relativePath, resolved.target);
}

export function createWorkspaceDirectory(input: {
  workspacePath: string;
  path: string;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const resolved = resolveMutableWorkspacePath(input.workspacePath, input.path, input.includeHidden);
  if (existsSync(resolved.target)) {
    throw new Error("WORKSPACE_FILE_EXISTS");
  }
  mkdirSync(resolved.target, { recursive: true });
  return mutationResult(resolved.relativePath, resolved.target);
}

export function moveWorkspaceEntry(input: {
  workspacePath: string;
  fromPath: string;
  toPath: string;
  overwrite?: boolean;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const from = resolveMutableWorkspacePath(input.workspacePath, input.fromPath, input.includeHidden);
  const to = resolveMutableWorkspacePath(input.workspacePath, input.toPath, input.includeHidden);
  if (!existsSync(from.target)) {
    throw new Error("FILE_NOT_FOUND");
  }
  if (existsSync(to.target) && !input.overwrite) {
    throw new Error("WORKSPACE_FILE_EXISTS");
  }
  renameSync(from.target, to.target);
  return mutationResult(to.relativePath, to.target);
}

export function deleteWorkspaceEntry(input: {
  workspacePath: string;
  path: string;
  recursive?: boolean;
  includeHidden?: boolean;
}): { path: string; deleted: true } {
  const resolved = resolveMutableWorkspacePath(input.workspacePath, input.path, input.includeHidden);
  if (!resolved.relativePath) {
    throw new Error("WORKSPACE_ROOT_DELETE_FORBIDDEN");
  }
  if (!existsSync(resolved.target)) {
    throw new Error("FILE_NOT_FOUND");
  }
  rmSync(resolved.target, { recursive: Boolean(input.recursive), force: false });
  return { path: resolved.relativePath, deleted: true };
}

function resolveMutableWorkspacePath(workspacePath: string, path: string, includeHidden?: boolean) {
  const resolved = resolveWorkspacePath(workspacePath, path);
  if (
    !isWorkspaceObservablePath(resolved.relativePath, {
      includeHidden,
      includeAgentState: includeHidden,
      includeGeneratedDirs: true
    })
  ) {
    throw new Error("INVALID_FILE_PATH");
  }
  return resolved;
}

function assertTextSize(content: string) {
  if (Buffer.byteLength(content, "utf8") > MAX_WORKSPACE_TEXT_WRITE_BYTES) {
    throw new Error("WORKSPACE_FILE_TOO_LARGE");
  }
}

function mutationResult(path: string, target: string): WorkspaceMutationResult {
  const stat = statSync(target);
  return {
    path,
    name: basename(path),
    type: stat.isDirectory() ? "directory" : "file",
    sizeBytes: stat.isDirectory() ? 0 : stat.size,
    modifiedAt: stat.mtime.toISOString()
  };
}
```

- [x] **Step 5: 运行 mutation 测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- workspace-file-mutations
```

Expected: PASS。

### Task 2: agent-dialog 路由接入文件 mutation API

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 1: 写路由测试**

在 `apps/agent-dialog/tests/session-routes.test.ts` 的 workspace files 测试区域追加：

```ts
it("mutates workspace files through session routes", async () => {
  const { app, created, workspacePath } = await createSessionRouteFixture();

  const createFile = await app.inject({
    method: "POST",
    url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
    payload: { path: "src/NewFile.ts", content: "export const value = 1\n" }
  });
  expect(createFile.statusCode).toBe(200);
  expect(createFile.json()).toMatchObject({ path: "src/NewFile.ts", type: "file" });

  const save = await app.inject({
    method: "PUT",
    url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
    payload: { path: "src/NewFile.ts", content: "export const value = 2\n" }
  });
  expect(save.statusCode).toBe(200);
  expect(readFileSync(join(workspacePath, "src", "NewFile.ts"), "utf8")).toContain("2");

  const move = await app.inject({
    method: "PATCH",
    url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/move`,
    payload: { fromPath: "src/NewFile.ts", toPath: "src/RenamedFile.ts" }
  });
  expect(move.statusCode).toBe(200);

  const remove = await app.inject({
    method: "DELETE",
    url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
    payload: { path: "src/RenamedFile.ts" }
  });
  expect(remove.statusCode).toBe(200);
  expect(remove.json()).toEqual({ path: "src/RenamedFile.ts", deleted: true });
});
```

- [x] **Step 2: 运行测试确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- session-routes
```

Expected: FAIL，路由不存在返回 404。

- [x] **Step 3: 添加 zod schema 和路由**

在 `apps/agent-dialog/src/routes/session-routes.ts` import 新函数：

```ts
import {
  createWorkspaceDirectory,
  createWorkspaceFile,
  deleteWorkspaceEntry,
  moveWorkspaceEntry,
  writeWorkspaceTextFile
} from "../workspace/workspace-file-mutations";
```

在 visibility schema 附近添加：

```ts
const workspaceTextFileWriteSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  encoding: z.literal("utf-8").optional()
});

const workspaceFileCreateSchema = workspaceTextFileWriteSchema.extend({
  overwrite: z.boolean().optional()
});

const workspaceDirectoryCreateSchema = z.object({
  path: z.string().min(1)
});

const workspaceFileMoveSchema = z.object({
  fromPath: z.string().min(1),
  toPath: z.string().min(1),
  overwrite: z.boolean().optional()
});

const workspaceFileDeleteSchema = z.object({
  path: z.string().min(1),
  recursive: z.boolean().optional()
});
```

在现有 read/preview/raw 路由前后加入 mutation 路由：

```ts
app.put("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
  const params = sessionParamsSchema.parse(request.params);
  const query = workspaceFileVisibilityQuerySchema.parse(request.query);
  try {
    const process = options.supervisor.requireProcess(params.sessionId);
    const body = workspaceTextFileWriteSchema.parse(request.body);
    return writeWorkspaceTextFile({
      workspacePath: process.view.workspacePath,
      path: body.path,
      content: body.content,
      includeHidden: toIncludeHidden(query)
    });
  } catch (error) {
    return sendWorkspaceMutationError(reply, error, "write workspace file failed");
  }
});
```

再按相同模式添加 `POST /workspace/files`、`POST /workspace/directories`、`PATCH /workspace/files/move`、`DELETE /workspace/files`。

- [x] **Step 4: 添加统一错误映射**

在 `session-routes.ts` 底部添加：

```ts
function sendWorkspaceMutationError(reply: { code: (statusCode: number) => { send: (body: unknown) => unknown } }, error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  const statusCode =
    message === "SESSION_NOT_FOUND" || message === "FILE_NOT_FOUND" ? 404 :
    message === "WORKSPACE_FILE_EXISTS" || message === "ENOTEMPTY" ? 409 :
    message === "WORKSPACE_FILE_TOO_LARGE" ? 413 :
    message === "INVALID_FILE_PATH" || message === "WORKSPACE_ROOT_DELETE_FORBIDDEN" ? 400 :
    400;
  return reply.code(statusCode).send({ error: { code: message, message } });
}
```

- [x] **Step 5: 运行路由测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- session-routes
```

Expected: PASS。

### Task 3: agent-dialog 支持上传到 workspace

**Files:**
- Modify: `apps/agent-dialog/src/workspace/workspace-file-mutations.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 1: 写上传路由测试**

在 `session-routes.test.ts` 追加 multipart 上传测试，复用现有 `upload-routes.test.ts` 中的 `multipartPayload` helper 形式：

```ts
it("uploads files into a workspace directory", async () => {
  const { app, created, workspacePath } = await createSessionRouteFixture();
  const response = await app.inject({
    method: "POST",
    url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/upload?directory=src`,
    ...multipartPayload("files", "notes.md", "# Notes\n", "text/markdown")
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().files[0]).toMatchObject({ path: "src/notes.md", type: "file" });
  expect(readFileSync(join(workspacePath, "src", "notes.md"), "utf8")).toBe("# Notes\n");
});
```

- [x] **Step 2: 实现上传保存函数**

在 `workspace-file-mutations.ts` 增加：

```ts
export function saveWorkspaceUpload(input: {
  workspacePath: string;
  directory: string;
  fileName: string;
  bytes: Buffer;
  overwrite?: boolean;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const safeName = input.fileName.split(/[\\/]/).filter(Boolean).at(-1) ?? "upload";
  const targetPath = input.directory ? `${input.directory}/${safeName}` : safeName;
  const resolved = resolveMutableWorkspacePath(input.workspacePath, targetPath, input.includeHidden);
  if (existsSync(resolved.target) && !input.overwrite) {
    throw new Error("WORKSPACE_FILE_EXISTS");
  }
  writeFileSync(resolved.target, input.bytes);
  return mutationResult(resolved.relativePath, resolved.target);
}
```

- [x] **Step 3: 添加上传路由**

在 `session-routes.ts` 添加：

```ts
app.post("/v1/sessions/:sessionId/workspace/files/upload", async (request, reply) => {
  const params = sessionParamsSchema.parse(request.params);
  const query = workspaceFileVisibilityQuerySchema.extend({
    directory: z.string().optional(),
    overwrite: z.enum(["true", "false"]).optional()
  }).parse(request.query);
  try {
    const process = options.supervisor.requireProcess(params.sessionId);
    const files = [];
    for await (const part of request.files()) {
      const chunks = [];
      for await (const chunk of part.file) {
        chunks.push(chunk);
      }
      files.push(saveWorkspaceUpload({
        workspacePath: process.view.workspacePath,
        directory: query.directory ?? "",
        fileName: part.filename,
        bytes: Buffer.concat(chunks),
        overwrite: query.overwrite === "true",
        includeHidden: toIncludeHidden(query)
      }));
    }
    return { files };
  } catch (error) {
    return sendWorkspaceMutationError(reply, error, "upload workspace files failed");
  }
});
```

- [x] **Step 4: 运行上传相关测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- session-routes upload-routes
```

Expected: PASS。

### Task 4: Web API client 增加 workspace mutation 方法

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`

- [x] **Step 1: 增加类型**

在 workspace file 类型附近添加：

```ts
export interface WorkspaceMutationResult {
  path: string
  name: string
  type: "file" | "directory"
  sizeBytes: number
  modifiedAt: string
}

export interface WorkspaceDeleteResult {
  path: string
  deleted: true
}

export interface WorkspaceUploadResult {
  files: WorkspaceMutationResult[]
}
```

- [x] **Step 2: 增加请求函数**

在 `previewWorkspaceFile` 后添加：

```ts
export async function writeWorkspaceTextFile(input: WorkspaceMutationRequest & { content: string }): Promise<WorkspaceMutationResult> {
  const url = workspaceFilesUrl(input)
  const response = await fetch(url, jsonAuthInit("PUT", input.accessToken, { path: input.path, content: input.content, encoding: "utf-8" }))
  return parseWorkspaceMutationResponse(response, "文件保存失败")
}
```

并补齐 `createWorkspaceFile`、`createWorkspaceDirectory`、`moveWorkspaceEntry`、`deleteWorkspaceEntry`、`uploadWorkspaceFiles`。所有函数都传递 `showHidden=true`。

- [x] **Step 3: 增加 shared helper**

添加：

```ts
interface WorkspaceMutationRequest {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  showHiddenFiles?: boolean
  path: string
}

function workspaceFilesUrl(input: Pick<WorkspaceMutationRequest, "agentDialogBaseUrl" | "agentDialogSessionId" | "showHiddenFiles">) {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files`)
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  return url
}

function jsonAuthInit(method: string, accessToken: string | undefined, body: unknown): RequestInit {
  return {
    ...authInit(accessToken),
    method,
    headers: {
      ...(authInit(accessToken).headers ?? {}),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  }
}
```

- [x] **Step 4: 运行 Web typecheck**

Run:

```bash
pnpm --dir apps/web typecheck
```

Expected: PASS。

### Task 5: 文件预览支持文本编辑保存

**Files:**
- Modify: `apps/web/src/components/preview/workspace-file-preview.tsx`
- Test: `apps/web/tests/components/preview/workspace-file-preview.test.tsx`

- [x] **Step 1: 写编辑保存测试**

在 preview 测试中追加：

```tsx
it("edits and saves text-like workspace files", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<WorkspaceFilePreview file={{ path: "src/Main.java", status: "ready", preview: codePreview }} onSave={onSave} />);

  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  fireEvent.change(screen.getByRole("textbox", { name: "文件内容" }), { target: { value: "class Main { int value = 1; }\n" } });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("src/Main.java", "class Main { int value = 1; }\n"));
});
```

- [x] **Step 2: 修改组件 props**

把组件签名改为：

```ts
export function WorkspaceFilePreview({
  file,
  onSave
}: {
  file: OpenedPreviewFile
  onSave?: (path: string, content: string) => Promise<void>
}) {
```

- [x] **Step 3: 实现编辑态**

在 `body.type === "code" || body.type === "text" || body.type === "markdown"` 分支前加入 state：

```ts
const [editing, setEditing] = useState(false)
const [draft, setDraft] = useState("")
const [saving, setSaving] = useState(false)
const [saveError, setSaveError] = useState<string | null>(null)
```

文本类文件渲染时提供按钮和 textarea：

```tsx
{editing ? (
  <div className="flex h-full min-h-0 flex-col">
    <div className="flex items-center justify-end gap-2 border-b px-3 py-2">
      <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>取消</Button>
      <Button size="sm" onClick={() => void saveDraft()} disabled={saving}>保存</Button>
    </div>
    {saveError ? <div className="px-3 py-2 text-sm text-destructive">{saveError}</div> : null}
    <textarea aria-label="文件内容" className="min-h-0 flex-1 resize-none bg-background p-3 font-mono text-sm outline-none" value={draft} onChange={(event) => setDraft(event.target.value)} />
  </div>
) : (
  <div className="flex h-full min-h-0 flex-col">
    <div className="flex items-center justify-end border-b px-3 py-2">
      <Button variant="ghost" size="sm" onClick={() => { setDraft(body.content); setEditing(true); }}>编辑</Button>
    </div>
    {body.type === "markdown" ? <MarkdownFilePreview content={body.content} truncated={file.preview.truncated} /> : <CodeFilePreview content={body.content} language={file.preview.language} truncated={file.preview.truncated} />}
  </div>
)}
```

- [x] **Step 4: 实现保存函数**

```ts
async function saveDraft() {
  if (!onSave) {
    return
  }
  setSaving(true)
  setSaveError(null)
  try {
    await onSave(file.path, draft)
    setEditing(false)
  } catch (error) {
    setSaveError(error instanceof Error ? error.message : "文件保存失败")
  } finally {
    setSaving(false)
  }
}
```

- [x] **Step 5: 运行 preview 测试**

Run:

```bash
pnpm --dir apps/web test -- workspace-file-preview
```

Expected: PASS。

### Task 6: 页面层接入保存并刷新 workspace facts

**Files:**
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`

- [x] **Step 1: 在页面导入保存 API**

在 `agent-dialog-client` import 中加入：

```ts
previewWorkspaceFile,
writeWorkspaceTextFile,
```

- [x] **Step 2: 实现 `saveWorkspaceFile`**

在 `onFileOpen` 附近添加：

```ts
async function saveWorkspaceFile(path: string, content: string) {
  if (!sessionView) {
    throw new Error("session 尚未就绪")
  }
  const request = {
    agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionView.session.agentDialogSessionId,
    accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    showHiddenFiles,
  }
  await writeWorkspaceTextFile({ ...request, path, content })
  const preview = await previewWorkspaceFile({ ...request, path })
  setOpenedFiles((previous) => previous.map((file) => file.path === path ? { ...file, status: "ready", preview } : file))
  await refreshWorkspaceFacts()
}
```

- [x] **Step 3: 透传到 preview 面板**

给 `RuntimePreviewPanel` 增加 `onSaveFile` prop，并传给 `WorkspaceFilePreview`：

```tsx
<WorkspaceFilePreview file={activeFile} onSave={onSaveFile} />
```

页面调用：

```tsx
<RuntimePreviewPanel
  ...
  openedFiles={openedFiles}
  onCloseFile={onCloseFile}
  onSaveFile={saveWorkspaceFile}
/>
```

- [x] **Step 4: 运行页面/预览测试**

Run:

```bash
pnpm --dir apps/web test -- project-workspace-page runtime-preview-panel workspace-file-preview
```

Expected: PASS。

### Task 7: 文件树顶部工具栏和右键菜单

**Files:**
- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
- Test: `apps/web/tests/components/files/workspace-files-panel.test.tsx`

- [x] **Step 1: 扩展 props**

新增回调：

```ts
onCreateFile?: (directoryPath: string) => Promise<void>
onCreateDirectory?: (directoryPath: string) => Promise<void>
onUploadFiles?: (directoryPath: string, files: File[]) => Promise<void>
onRenameEntry?: (path: string, type: "file" | "directory") => Promise<void>
onDeleteEntry?: (path: string, type: "file" | "directory") => Promise<void>
onCopyPath?: (path: string) => Promise<void> | void
onReferencePath?: (path: string, type: "file" | "directory") => void
```

- [x] **Step 2: 添加工具栏按钮**

在头部按钮区增加 lucide 图标：`Upload`、`FilePlus2`、`FolderPlus`、`RefreshCcw`、`Minimize2`。按钮 aria-label 分别为 `上传文件`、`新建文件`、`新建文件夹`、`刷新文件`、`全部折叠`。

- [x] **Step 3: 添加右键菜单状态**

添加：

```ts
const [menuTarget, setMenuTarget] = useState<WorkspaceFileEntry | null>(null)
const selectedDirectoryPath = menuTarget?.type === "directory" ? menuTarget.path : getParentWorkspacePath(menuTarget?.path ?? "") ?? ""
```

使用项目已有 shadcn menu 组件；如果没有对应组件，先用原生绝对定位菜单实现，并在后续 UI 规范任务替换。

- [x] **Step 4: 写菜单测试**

覆盖：

```tsx
fireEvent.contextMenu(screen.getByRole("button", { name: "src" }))
expect(screen.getByRole("menuitem", { name: "新建文件" })).toBeInTheDocument()
expect(screen.getByRole("menuitem", { name: "上传" })).toBeInTheDocument()
expect(screen.getByRole("menuitem", { name: "删除" })).toBeInTheDocument()
```

- [x] **Step 5: 运行文件树测试**

Run:

```bash
pnpm --dir apps/web test -- workspace-files-panel
```

Expected: PASS。

### Task 8: 页面层实现新建、重命名、删除、上传和复制路径

**Files:**
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`

- [x] **Step 1: 页面导入 mutation API**

导入：

```ts
createWorkspaceFile,
createWorkspaceDirectory,
deleteWorkspaceEntry,
moveWorkspaceEntry,
uploadWorkspaceFiles,
```

- [x] **Step 2: 增加统一 request helper**

```ts
function workspaceMutationRequest() {
  if (!sessionView) {
    throw new Error("session 尚未就绪")
  }
  return {
    agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionView.session.agentDialogSessionId,
    accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    showHiddenFiles,
  }
}
```

- [x] **Step 3: 实现操作函数**

第一版使用 `window.prompt` 和 `window.confirm` 控制范围，后续 UI polish 再换成统一 Dialog：

```ts
async function createWorkspaceFileFromPanel(directoryPath: string) {
  const name = window.prompt("新建文件名")
  if (!name) return
  await createWorkspaceFile({ ...workspaceMutationRequest(), path: joinWorkspacePath(directoryPath, name), content: "" })
  await refreshWorkspaceFacts()
}
```

同样实现目录、重命名、删除和上传。删除目录时传 `recursive: true` 前必须 `window.confirm("确认删除该目录及其全部内容？")`。

- [x] **Step 4: 当前打开 tab 联动**

重命名当前打开文件后：

```ts
setOpenedFiles((previous) => previous.map((file) => file.path === fromPath ? { ...file, path: toPath } : file))
setActivePreviewTab((previous) => previous === fileTabId(fromPath) ? fileTabId(toPath) : previous)
```

删除当前打开文件后：

```ts
setOpenedFiles((previous) => previous.filter((file) => file.path !== path && !file.path.startsWith(`${path}/`)))
```

- [x] **Step 5: 传给 `WorkspaceFilesPanel`**

在两个布局中的 `WorkspaceFilesPanel` 都传入 mutation callbacks。

- [x] **Step 6: 运行页面测试**

Run:

```bash
pnpm --dir apps/web test -- project-workspace-page workspace-files-panel
```

Expected: PASS。

### Task 9: 引用文件到对话输入

**Files:**
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`

- [x] **Step 1: 给 `AgentDialogPanel` 增加外部 draft prop**

新增 prop：

```ts
externalDraftAppend?: string | null
onExternalDraftAppendConsumed?: () => void
```

在组件内添加 effect：

```ts
useEffect(() => {
  if (!externalDraftAppend) {
    return
  }
  setText((current) => current ? `${current}\n${externalDraftAppend}` : externalDraftAppend)
  onExternalDraftAppendConsumed?.()
}, [externalDraftAppend, onExternalDraftAppendConsumed])
```

- [x] **Step 2: 页面状态和引用格式**

在页面增加：

```ts
const [draftAppend, setDraftAppend] = useState<string | null>(null)

function referenceWorkspacePath(path: string, type: "file" | "directory") {
  setDraftAppend(type === "directory" ? `引用目录：${path}` : `引用文件：${path}`)
}
```

- [x] **Step 3: 传给文件树和对话面板**

`WorkspaceFilesPanel`：

```tsx
onReferencePath={referenceWorkspacePath}
```

`AgentDialogPanel`：

```tsx
externalDraftAppend={draftAppend}
onExternalDraftAppendConsumed={() => setDraftAppend(null)}
```

- [x] **Step 4: 运行引用测试**

Run:

```bash
pnpm --dir apps/web test -- project-workspace-page
```

Expected: PASS。

### Task 10: 协议文档和 smoke runbook

**Files:**
- Modify: `docs/protocols/workspace-file-preview.md`
- Add: `docs/runbooks/workspace-file-management-smoke.md`
- Modify: `docs/runbooks/README.md`
- Modify: `docs/INDEX.md`
- Modify: `docs/modules/web/TASKS.md`

- [x] **Step 1: 更新协议文档**

在 `docs/protocols/workspace-file-preview.md` 增加“Workspace File Mutation API”章节，记录本 plan 中新增接口、隐藏文件规则、错误码。

- [x] **Step 2: 新增 smoke runbook**

创建 `docs/runbooks/workspace-file-management-smoke.md`，包含：

```md
# Workspace 文件管理 Smoke

1. 打开项目工作台。
2. 展开 `src/`，确认目录默认关闭且文件夹优先展示。
3. 新建 `src/smoke-file.txt`。
4. 打开文件，编辑内容并保存。
5. 右键复制路径，确认剪贴板为 `src/smoke-file.txt`。
6. 右键引用到对话，确认输入框出现 `引用文件：src/smoke-file.txt`。
7. 重命名为 `src/smoke-file-renamed.txt`。
8. 删除该文件，确认文件树和打开 tab 更新。
9. 开启隐藏文件展示，确认 `.agent-state/` 可见，`.git/` 不可见。
```

- [x] **Step 3: 登记索引**

在 `docs/INDEX.md` 和 `docs/runbooks/README.md` 登记 runbook；在 `docs/modules/web/TASKS.md` 的任务行补充验证命令。

### Task 11: 全量验证

**Files:**
- No source changes unless verification reveals a bug.

- [x] **Step 1: agent-dialog 测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- workspace-files workspace-file-preview workspace-file-mutations session-routes upload-routes
```

Expected: PASS。

- [x] **Step 2: agent-dialog typecheck**

Run:

```bash
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS。

- [x] **Step 3: Web 测试**

Run:

```bash
pnpm --dir apps/web test -- workspace-files-panel workspace-file-preview project-workspace-page runtime-preview-panel
```

Expected: PASS。

- [x] **Step 4: Web typecheck and lint**

Run:

```bash
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS。

- [x] **Step 5: diff 检查**

Run:

```bash
git diff --check
```

Expected: no output。

---

## 3. Self-Review

### Spec Coverage

- 文件树默认折叠、文件夹优先：Task 7 和现有文件树测试覆盖。
- 顶部工具栏：Task 7。
- 右键菜单：Task 7。
- 文本编辑保存：Task 5 和 Task 6。
- 新建文件/文件夹、上传、重命名、删除：Task 1、Task 2、Task 3、Task 8。
- 复制路径：Task 8。
- 引用到对话：Task 9。
- 隐藏文件和 `.git/` 边界：Task 1、Task 2、Task 10。
- 操作后刷新文件树和 changed files：Task 6、Task 8。

### Placeholder Scan

本文档不包含未决占位项；每个任务都有明确文件、命令和期望结果。

### Type Consistency

计划统一使用：

- `WorkspaceMutationResult`
- `writeWorkspaceTextFile`
- `createWorkspaceFile`
- `createWorkspaceDirectory`
- `moveWorkspaceEntry`
- `deleteWorkspaceEntry`
- `uploadWorkspaceFiles`

这些名称在 agent-dialog 服务、Web client 和页面层保持一致。
