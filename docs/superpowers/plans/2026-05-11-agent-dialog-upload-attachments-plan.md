# Agent Dialog Upload / Attachments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first upload / attachments loop so Web can upload session-scoped files, send them with messages, and providers receive safe readable file references.

**Architecture:** `agent-dialog` owns upload storage under `<stateRoot>/uploads`, validates every `UploadedFile` reference before queuing a message, and passes resolved attachment paths to providers. Web uploads files before message send, keeps only returned `UploadedFile` objects in composer state, and sends them through the existing message API.

**Tech Stack:** TypeScript, Fastify 5, `@fastify/multipart`, Zod, Vitest, React 19, React Testing Library, shadcn/ui primitives, lucide-react.

---

## File Structure

Create:

- `apps/agent-dialog/src/uploads/uploaded-file.ts`：`UploadedFile` schema、文件名清理、路径解析、hash 校验和 prompt 摘要格式化。
- `apps/agent-dialog/src/uploads/upload-service.ts`：multipart 文件落盘服务，负责大小、数量、扩展名和 sha256。
- `apps/agent-dialog/src/routes/upload-routes.ts`：`POST /v1/sessions/:sessionId/uploads`。
- `apps/agent-dialog/tests/uploads/uploaded-file.test.ts`：附件协议和路径安全测试。
- `apps/agent-dialog/tests/upload-routes.test.ts`：multipart upload route 测试。
- `apps/web/src/components/chat/attachment-chip-list.tsx`：composer 附件 chip 列表。
- `apps/web/src/components/chat/attachment-chip-list.test.tsx`：附件 chip 行为测试。
- `docs/protocols/upload-attachment.md`：跨模块上传附件协议。

Modify:

- `apps/agent-dialog/package.json`：添加 `@fastify/multipart`。
- `apps/agent-dialog/src/server.ts`：注册 multipart 插件和 upload route。
- `apps/agent-dialog/src/routes/session-routes.ts`：把 message `attachments` 从 `unknown[]` 收敛为 `UploadedFile[]`。
- `apps/agent-dialog/src/providers/provider-adapter.ts`：provider 输入使用已解析附件类型。
- `apps/agent-dialog/src/providers/codex-app-server-provider.ts`：prompt 使用附件路径摘要。
- `apps/agent-dialog/src/providers/claude-provider.ts`：prompt 使用附件路径摘要。
- `apps/agent-dialog/src/providers/fake-provider.ts`：fake 输出包含附件路径摘要，便于 smoke。
- `apps/agent-dialog/src/providers/provider-catalog.ts`：`attachments=true`。
- `apps/agent-dialog/tests/provider-catalog.test.ts`：更新 capability 断言。
- `apps/agent-dialog/tests/session-routes.test.ts`：补充合法/非法附件消息。
- `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`：断言 Codex prompt 包含附件路径。
- `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`：断言 Claude prompt 包含附件路径。
- `apps/web/src/lib/api/agent-dialog-client.ts`：新增 `UploadedFile` 类型和 `uploadSessionFiles()`。
- `apps/web/src/components/chat/agent-dialog-panel.tsx`：接入 file input、上传状态、附件 chips 和发送 attachments。
- `apps/web/src/components/chat/agent-dialog-panel.test.tsx`：补充上传成功、发送包含附件、上传失败测试。
- `docs/protocols/README.md`、`docs/.ai/doc-index.yaml`、`docs/modules/agent-dialog/FLOWS.md`、`docs/modules/web/FLOWS.md`、`README.md`：登记当前事实。

---

### Task 1: Agent Dialog Attachment Protocol

**Files:**
- Create: `apps/agent-dialog/src/uploads/uploaded-file.ts`
- Create: `apps/agent-dialog/tests/uploads/uploaded-file.test.ts`
- Modify: `apps/agent-dialog/src/providers/provider-adapter.ts`

- [ ] **Step 1: Write failing protocol tests**

Create `apps/agent-dialog/tests/uploads/uploaded-file.test.ts`:

```ts
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendAttachmentContext,
  computeFileSha256,
  resolveUploadedFiles,
  sanitizeUploadFileName
} from "../../src/uploads/uploaded-file";

describe("uploaded file protocol", () => {
  it("sanitizes user controlled file names to a basename", () => {
    expect(sanitizeUploadFileName("../secret.md")).toBe("secret.md");
    expect(sanitizeUploadFileName("nested/path/需求.md")).toBe("需求.md");
    expect(sanitizeUploadFileName("\u0000bad name.md")).toBe("bad name.md");
    expect(sanitizeUploadFileName("")).toMatch(/^upload-/);
  });

  it("resolves uploaded files only inside stateRoot uploads", async () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-upload-protocol-"));
    const stateRoot = join(root, ".agent-state");
    const filePath = join(stateRoot, "uploads", "upload_demo", "requirements.md");
    mkdirSync(join(stateRoot, "uploads", "upload_demo"), { recursive: true });
    writeFileSync(filePath, "# Requirements\n", "utf8");
    const sha256 = await computeFileSha256(filePath);

    const resolved = await resolveUploadedFiles(stateRoot, [
      {
        uploadId: "upload_demo",
        fileName: "requirements.md",
        mimeType: "text/markdown",
        sizeBytes: 15,
        sha256,
        storage: {
          kind: "agent_state",
          relativePath: "uploads/upload_demo/requirements.md"
        },
        createdAt: "2026-05-11T12:00:00.000Z"
      }
    ]);

    expect(resolved[0]).toMatchObject({
      uploadId: "upload_demo",
      absolutePath: filePath
    });
    rmSync(root, { recursive: true, force: true });
  });

  it("rejects traversal relative paths before provider execution", async () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-upload-traversal-"));
    await expect(
      resolveUploadedFiles(join(root, ".agent-state"), [
        {
          uploadId: "upload_bad",
          fileName: "secret.md",
          mimeType: "text/markdown",
          sizeBytes: 1,
          sha256: "abc",
          storage: {
            kind: "agent_state",
            relativePath: "uploads/upload_bad/../../secret.md"
          },
          createdAt: "2026-05-11T12:00:00.000Z"
        }
      ])
    ).rejects.toThrow("UPLOAD_INVALID_PATH");
    rmSync(root, { recursive: true, force: true });
  });

  it("formats a provider-readable attachment context", () => {
    const text = appendAttachmentContext("请读取附件", [
      {
        uploadId: "upload_demo",
        fileName: "requirements.md",
        mimeType: "text/markdown",
        sizeBytes: 15,
        sha256: "abc",
        absolutePath: "/workspace/.agent-state/uploads/upload_demo/requirements.md",
        storage: {
          kind: "agent_state",
          relativePath: "uploads/upload_demo/requirements.md"
        },
        createdAt: "2026-05-11T12:00:00.000Z"
      }
    ]);

    expect(text).toContain("请读取附件");
    expect(text).toContain("User attached files:");
    expect(text).toContain("requirements.md (text/markdown, 15 bytes)");
    expect(text).toContain("/workspace/.agent-state/uploads/upload_demo/requirements.md");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/uploads/uploaded-file.test.ts
```

Expected: FAIL because `src/uploads/uploaded-file.ts` does not exist.

- [ ] **Step 3: Implement attachment protocol helpers**

Create `apps/agent-dialog/src/uploads/uploaded-file.ts`:

```ts
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { basename, join, normalize, resolve } from "node:path";
import { z } from "zod";

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_FILES_PER_REQUEST = 5;
export const UPLOADS_DIR_NAME = "uploads";

export const uploadedFileSchema = z.object({
  uploadId: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().min(1),
  storage: z.object({
    kind: z.literal("agent_state"),
    relativePath: z.string().min(1)
  }),
  createdAt: z.string().min(1)
});

export type UploadedFile = z.infer<typeof uploadedFileSchema>;

export interface ResolvedUploadedFile extends UploadedFile {
  absolutePath: string;
}

export function sanitizeUploadFileName(input: string | undefined): string {
  const raw = basename((input ?? "").replaceAll("\\", "/"));
  const safe = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return safe.length > 0 ? safe : `upload-${Date.now()}`;
}

export function uploadRootForState(stateRoot: string): string {
  return join(stateRoot, UPLOADS_DIR_NAME);
}

export async function computeFileSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await new Promise<void>((resolvePromise, reject) => {
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolvePromise());
  });
  return hash.digest("hex");
}

export async function resolveUploadedFiles(stateRoot: string, attachments: UploadedFile[]): Promise<ResolvedUploadedFile[]> {
  const uploadRoot = resolve(uploadRootForState(stateRoot));
  const resolvedFiles: ResolvedUploadedFile[] = [];

  for (const attachment of attachments) {
    const parsed = uploadedFileSchema.parse(attachment);
    const normalizedRelativePath = normalize(parsed.storage.relativePath);
    if (!normalizedRelativePath.startsWith(`${UPLOADS_DIR_NAME}/`) || normalizedRelativePath.includes("..")) {
      throw new Error("UPLOAD_INVALID_PATH");
    }
    const absolutePath = resolve(stateRoot, normalizedRelativePath);
    if (absolutePath !== uploadRoot && !absolutePath.startsWith(`${uploadRoot}/`)) {
      throw new Error("UPLOAD_INVALID_PATH");
    }
    const fileStat = await stat(absolutePath);
    if (!fileStat.isFile() || fileStat.size !== parsed.sizeBytes) {
      throw new Error("UPLOAD_FILE_NOT_FOUND");
    }
    const sha256 = await computeFileSha256(absolutePath);
    if (sha256 !== parsed.sha256) {
      throw new Error("UPLOAD_HASH_MISMATCH");
    }
    resolvedFiles.push({
      ...parsed,
      absolutePath
    });
  }

  return resolvedFiles;
}

export function appendAttachmentContext(text: string, attachments: ResolvedUploadedFile[] | undefined): string {
  if (!attachments || attachments.length === 0) {
    return text;
  }
  const lines = attachments.map(
    (attachment) =>
      `- ${attachment.fileName} (${attachment.mimeType}, ${attachment.sizeBytes} bytes): ${attachment.absolutePath}`
  );
  return `${text}\n\nUser attached files:\n${lines.join("\n")}`;
}
```

Modify `apps/agent-dialog/src/providers/provider-adapter.ts`:

```ts
import type { AgentEventEnvelope } from "../events/agent-event";
import type { ResolvedUploadedFile } from "../uploads/uploaded-file";
```

Then change `ProviderUserMessage`:

```ts
attachments?: ResolvedUploadedFile[];
```

- [ ] **Step 4: Run protocol tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/uploads/uploaded-file.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/agent-dialog/src/uploads/uploaded-file.ts apps/agent-dialog/tests/uploads/uploaded-file.test.ts apps/agent-dialog/src/providers/provider-adapter.ts
git commit -m "feat: add uploaded file protocol"
```

---

### Task 2: Agent Dialog Upload API

**Files:**
- Create: `apps/agent-dialog/src/uploads/upload-service.ts`
- Create: `apps/agent-dialog/src/routes/upload-routes.ts`
- Create: `apps/agent-dialog/tests/upload-routes.test.ts`
- Modify: `apps/agent-dialog/package.json`
- Modify: `apps/agent-dialog/src/server.ts`

- [ ] **Step 1: Add multipart dependency**

Run:

```bash
pnpm --dir apps/agent-dialog add @fastify/multipart
```

Expected: `apps/agent-dialog/package.json` and lockfile update with `@fastify/multipart`.

- [ ] **Step 2: Write failing upload route tests**

Create `apps/agent-dialog/tests/upload-routes.test.ts`:

```ts
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("upload routes", () => {
  it("uploads a file into session stateRoot uploads", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-route-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "requirements.md", "# Requirements\n", "text/markdown")
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.sessionId).toBe(sessionId);
    expect(body.uploads[0]).toMatchObject({
      fileName: "requirements.md",
      mimeType: "text/markdown",
      sizeBytes: 15,
      storage: {
        kind: "agent_state"
      }
    });
    const storedPath = join(stateRoot, body.uploads[0].storage.relativePath);
    expect(existsSync(storedPath)).toBe(true);
    expect(readFileSync(storedPath, "utf8")).toBe("# Requirements\n");

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("sanitizes uploaded file names", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-name-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "../secret.md", "secret", "text/markdown")
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().uploads[0].fileName).toBe("secret.md");
    expect(response.json().uploads[0].storage.relativePath).not.toContain("..");

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("rejects uploads for missing sessions", async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: "POST",
      url: "/v1/sessions/adlg_missing/uploads",
      ...multipartPayload("file", "requirements.md", "# Requirements\n", "text/markdown")
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: {
        code: "SESSION_NOT_FOUND"
      }
    });
    await app.close();
  });

  it("rejects empty files", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-empty-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "empty.md", "", "text/markdown")
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: "UPLOAD_FILE_EMPTY"
      }
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

async function createFakeSession(app: Awaited<ReturnType<typeof buildServer>>, workspaceDir: string, stateRoot: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: "project_upload",
      agentSessionId: "as_upload",
      provider: "fake",
      runnerMode: "fake",
      workspacePath: workspaceDir,
      stateRoot,
      defaults: {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId as string;
}

function multipartPayload(fieldName: string, fileName: string, content: string, mimeType: string) {
  const boundary = "----vibe-work-test-boundary";
  const payload = Buffer.from(
    [
      `--${boundary}`,
      `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"`,
      `Content-Type: ${mimeType}`,
      "",
      content,
      `--${boundary}--`,
      ""
    ].join("\r\n")
  );
  return {
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`
    },
    payload
  };
}
```

- [ ] **Step 3: Run upload tests to verify they fail**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/upload-routes.test.ts
```

Expected: FAIL because `/v1/sessions/:sessionId/uploads` is not registered.

- [ ] **Step 4: Implement upload service**

Create `apps/agent-dialog/src/uploads/upload-service.ts`:

```ts
import type { MultipartFile } from "@fastify/multipart";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { nanoid } from "nanoid";
import {
  MAX_UPLOAD_FILE_BYTES,
  sanitizeUploadFileName,
  type UploadedFile,
  uploadRootForState
} from "./uploaded-file";

const REJECTED_EXTENSIONS = new Set([".app", ".bat", ".cmd", ".com", ".exe", ".msi", ".scr", ".sh"]);

export async function storeUploadedPart(input: {
  stateRoot: string;
  part: MultipartFile;
}): Promise<UploadedFile> {
  const fileName = sanitizeUploadFileName(input.part.filename);
  rejectExecutableFileName(fileName);
  const uploadId = `upload_${nanoid(12)}`;
  const relativePath = `uploads/${uploadId}/${fileName}`;
  const targetDir = join(uploadRootForState(input.stateRoot), uploadId);
  const targetPath = join(input.stateRoot, relativePath);
  await mkdir(targetDir, { recursive: true });

  const hash = createHash("sha256");
  let sizeBytes = 0;

  try {
    await new Promise<void>((resolvePromise, reject) => {
      const output = createWriteStream(targetPath, { flags: "wx" });
      input.part.file.on("data", (chunk: Buffer) => {
        sizeBytes += chunk.length;
        if (sizeBytes > MAX_UPLOAD_FILE_BYTES) {
          input.part.file.destroy(new Error("UPLOAD_FILE_TOO_LARGE"));
          return;
        }
        hash.update(chunk);
      });
      input.part.file.on("error", reject);
      output.on("error", reject);
      output.on("finish", () => resolvePromise());
      input.part.file.pipe(output);
    });
  } catch (error) {
    await rm(targetDir, { recursive: true, force: true });
    throw error;
  }

  if (sizeBytes === 0) {
    await rm(targetDir, { recursive: true, force: true });
    throw new Error("UPLOAD_FILE_EMPTY");
  }

  return {
    uploadId,
    fileName,
    mimeType: input.part.mimetype || "application/octet-stream",
    sizeBytes,
    sha256: hash.digest("hex"),
    storage: {
      kind: "agent_state",
      relativePath
    },
    createdAt: new Date().toISOString()
  };
}

function rejectExecutableFileName(fileName: string) {
  const lower = fileName.toLowerCase();
  for (const extension of REJECTED_EXTENSIONS) {
    if (lower.endsWith(extension)) {
      throw new Error("UPLOAD_FILE_TYPE_REJECTED");
    }
  }
}
```

- [ ] **Step 5: Implement upload route and server registration**

Create `apps/agent-dialog/src/routes/upload-routes.ts`:

```ts
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MAX_UPLOAD_FILES_PER_REQUEST } from "../uploads/uploaded-file";
import { storeUploadedPart } from "../uploads/upload-service";
import type { SessionSupervisor } from "../sessions/session-supervisor";

export interface UploadRouteOptions {
  supervisor: SessionSupervisor;
}

export async function registerUploadRoutes(app: FastifyInstance, options: UploadRouteOptions) {
  app.post("/v1/sessions/:sessionId/uploads", async (request, reply) => {
    const params = z.object({ sessionId: z.string().min(1) }).parse(request.params);
    let process;
    try {
      process = options.supervisor.requireProcess(params.sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "SESSION_NOT_FOUND";
      return reply.code(404).send({ error: { code: message, message } });
    }

    try {
      const uploads = [];
      for await (const part of request.files()) {
        if (part.type !== "file") {
          continue;
        }
        if (uploads.length >= MAX_UPLOAD_FILES_PER_REQUEST) {
          throw new Error("UPLOAD_TOO_MANY_FILES");
        }
        uploads.push(await storeUploadedPart({
          stateRoot: process.view.stateRoot,
          part
        }));
      }
      if (uploads.length === 0) {
        throw new Error("UPLOAD_FILE_REQUIRED");
      }
      return {
        sessionId: params.sessionId,
        uploads
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "UPLOAD_WRITE_FAILED";
      const statusCode = message === "UPLOAD_WRITE_FAILED" ? 500 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });
}
```

Modify `apps/agent-dialog/src/server.ts`:

```ts
import multipart from "@fastify/multipart";
import { registerUploadRoutes } from "./routes/upload-routes";
import { MAX_UPLOAD_FILE_BYTES } from "./uploads/uploaded-file";
```

Register before routes that need `request.files()`:

```ts
  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_FILE_BYTES,
      files: 5
    }
  });
```

Register upload route with the same supervisor:

```ts
  await registerUploadRoutes(app, {
    supervisor
  });
```

- [ ] **Step 6: Run upload route tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/upload-routes.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/agent-dialog/package.json pnpm-lock.yaml apps/agent-dialog/src/server.ts apps/agent-dialog/src/routes/upload-routes.ts apps/agent-dialog/src/uploads/upload-service.ts apps/agent-dialog/tests/upload-routes.test.ts
git commit -m "feat: add session upload route"
```

---

### Task 3: Message Attachment Validation And Provider Prompt Context

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Modify: `apps/agent-dialog/src/providers/fake-provider.ts`
- Modify: `apps/agent-dialog/src/providers/provider-catalog.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`
- Modify: `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- Modify: `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`
- Modify: `apps/agent-dialog/tests/provider-catalog.test.ts`

- [ ] **Step 1: Write failing message validation test**

Append this case to `apps/agent-dialog/tests/session-routes.test.ts`:

```ts
  it("rejects message attachments that point outside stateRoot uploads", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-attachment-message-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_attachment",
        agentSessionId: "as_attachment",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "default",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    const sessionId = createResponse.json().agentDialogSessionId;

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/messages`,
      payload: {
        input: {
          text: "read it",
          attachments: [
            {
              uploadId: "upload_bad",
              fileName: "secret.md",
              mimeType: "text/markdown",
              sizeBytes: 1,
              sha256: "abc",
              storage: {
                kind: "agent_state",
                relativePath: "uploads/upload_bad/../../secret.md"
              },
              createdAt: "2026-05-11T12:00:00.000Z"
            }
          ]
        }
      }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: "UPLOAD_INVALID_PATH"
      }
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
```

- [ ] **Step 2: Write failing provider prompt tests**

Add a test to `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`:

```ts
  it("passes uploaded file paths in the codex prompt", async () => {
    const calls: Array<{ prompt: string }> = [];
    const provider = new CodexAppServerProvider({
      runner: {
        async *run(input) {
          calls.push({ prompt: input.prompt });
          yield { type: "turn/completed", params: {} };
        }
      }
    });

    for await (const _event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      text: "请读取附件",
      sessionId: "adlg_1",
      workspacePath: "/workspace/project",
      attachments: [
        {
          uploadId: "upload_demo",
          fileName: "requirements.md",
          mimeType: "text/markdown",
          sizeBytes: 15,
          sha256: "abc",
          absolutePath: "/workspace/project/.agent-state/uploads/upload_demo/requirements.md",
          storage: {
            kind: "agent_state",
            relativePath: "uploads/upload_demo/requirements.md"
          },
          createdAt: "2026-05-11T12:00:00.000Z"
        }
      ]
    })) {
      // consume generator
    }

    expect(calls[0].prompt).toContain("User attached files:");
    expect(calls[0].prompt).toContain("/workspace/project/.agent-state/uploads/upload_demo/requirements.md");
  });
```

Add the same assertion style to `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`, using its existing `queryFactory` capture:

```ts
expect(calls[0].prompt).toContain("User attached files:");
expect(calls[0].prompt).toContain("/workspace/project/.agent-state/uploads/upload_demo/requirements.md");
```

- [ ] **Step 3: Run targeted tests to verify they fail**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts tests/providers/codex-app-server-provider-contract.test.ts tests/providers/claude-provider-contract.test.ts
```

Expected: FAIL because message attachments are still `unknown[]` and provider prompts still use raw `input.text`.

- [ ] **Step 4: Validate and resolve attachments before queueing**

Modify `apps/agent-dialog/src/routes/session-routes.ts`:

```ts
import { uploadedFileSchema } from "../uploads/uploaded-file";
```

Change message schema:

```ts
const messageSchema = z.object({
  messageId: z.string().optional(),
  input: z.object({
    text: z.string().min(1),
    attachments: z.array(uploadedFileSchema).optional()
  }),
  overrides: z.object({
    model: z.string().min(1).optional(),
    permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]).optional(),
    thinkingEnabled: z.boolean().optional()
  }).optional(),
  client: z.object({
    browserClientId: z.string().min(1).optional()
  }).optional()
});
```

Modify `apps/agent-dialog/src/sessions/dialog-process.ts`:

```ts
import { resolveUploadedFiles, type UploadedFile } from "../uploads/uploaded-file";
```

Change `QueueMessageInput`:

```ts
input: {
  text: string;
  attachments?: UploadedFile[];
};
```

Resolve before persisting and queueing:

```ts
  async queueMessage(input: QueueMessageInput) {
    const attachments = await resolveUploadedFiles(this.view.stateRoot, input.input.attachments ?? []);
    const effective = applyOverrides(this.defaults, input.overrides);
    const queued = {
      ...input,
      input: {
        ...input.input,
        attachments
      },
      messageId: input.messageId ?? `msg_${nanoid(10)}`,
      runId: `run_${nanoid(10)}`,
      effective
    };
```

Persist attachment protocol objects without `absolutePath`:

```ts
attachments: queued.input.attachments.map(({ absolutePath: _absolutePath, ...attachment }) => attachment),
```

- [ ] **Step 5: Add provider prompt context**

Modify `apps/agent-dialog/src/providers/codex-app-server-provider.ts`:

```ts
import { appendAttachmentContext } from "../uploads/uploaded-file";
```

Before `runner.run`:

```ts
    const prompt = appendAttachmentContext(input.text, input.attachments);
```

Use `prompt`:

```ts
      prompt,
```

Modify `apps/agent-dialog/src/providers/claude-provider.ts`:

```ts
import { appendAttachmentContext } from "../uploads/uploaded-file";
```

In `createQuery`:

```ts
    const prompt = appendAttachmentContext(input.text, input.attachments);
```

Use `prompt` in both `queryFactory` and SDK `query`:

```ts
prompt,
```

Modify `apps/agent-dialog/src/providers/fake-provider.ts`:

```ts
import { appendAttachmentContext } from "../uploads/uploaded-file";
```

Use in final response:

```ts
const effectiveText = appendAttachmentContext(input.text, input.attachments);
```

Then:

```ts
text: `Fake provider 已接收请求：「${effectiveText}」。`
```

- [ ] **Step 6: Update provider catalog attachment capability**

Modify `apps/agent-dialog/src/providers/provider-catalog.ts` so `codex`、`claude`、`fake` capabilities all use:

```ts
attachments: true
```

Update `apps/agent-dialog/tests/provider-catalog.test.ts` expected values from `attachments: false` to `attachments: true`.

- [ ] **Step 7: Run agent-dialog tests**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-dialog/src/routes/session-routes.ts apps/agent-dialog/src/sessions/dialog-process.ts apps/agent-dialog/src/sessions/runtime-state-store.ts apps/agent-dialog/src/providers apps/agent-dialog/tests
git commit -m "feat: send uploaded attachments to providers"
```

---

### Task 4: Web Upload Composer

**Files:**
- Create: `apps/web/src/components/chat/attachment-chip-list.tsx`
- Create: `apps/web/src/components/chat/attachment-chip-list.test.tsx`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [ ] **Step 1: Write failing API client test by adding mock expectations to panel test**

Replace the hoisted mocks in `apps/web/src/components/chat/agent-dialog-panel.test.tsx` with:

```ts
const { sendAgentMessageMock, resolveApprovalMock, setAgentPermissionModeMock, setAgentModelMock, uploadSessionFilesMock } =
  vi.hoisted(() => ({
    sendAgentMessageMock: vi.fn(),
    resolveApprovalMock: vi.fn(),
    setAgentPermissionModeMock: vi.fn(),
    setAgentModelMock: vi.fn(),
    uploadSessionFilesMock: vi.fn(),
  }));
```

Update the mock module to use the hoisted send and upload mocks:

```ts
sendAgentMessage: sendAgentMessageMock,
uploadSessionFiles: uploadSessionFilesMock,
```

Add this test:

```ts
  it("uploads selected files and sends uploaded attachments with the message", async () => {
    uploadSessionFilesMock.mockResolvedValueOnce({
      sessionId: "adlg_1",
      uploads: [
        {
          uploadId: "upload_demo",
          fileName: "requirements.md",
          mimeType: "text/markdown",
          sizeBytes: 15,
          sha256: "abc",
          storage: {
            kind: "agent_state",
            relativePath: "uploads/upload_demo/requirements.md"
          },
          createdAt: "2026-05-11T12:00:00.000Z"
        }
      ]
    });

    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        providerCapabilities={{
          approval: true,
          interrupt: true,
          thinking: true,
          dynamicModel: true,
          slashCommands: false,
          attachments: true,
        }}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "idle",
        }}
      />,
    );

    const fileInput = screen.getByLabelText("选择附件") as HTMLInputElement;
    const file = new File(["# Requirements\n"], "requirements.md", { type: "text/markdown" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText("requirements.md")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("发送一条消息以恢复会话..."), {
      target: { value: "请读取附件" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => {
      expect(uploadSessionFilesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          agentDialogSessionId: "adlg_1",
          files: [file],
        }),
      );
      expect(sendAgentMessageMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.objectContaining({
            input: expect.objectContaining({
              attachments: [
                expect.objectContaining({
                  uploadId: "upload_demo",
                  fileName: "requirements.md",
                }),
              ],
            }),
          }),
        }),
      );
    });
  });
```

- [ ] **Step 2: Run web panel test to verify it fails**

Run:

```bash
pnpm --dir apps/web test -- src/components/chat/agent-dialog-panel.test.tsx
```

Expected: FAIL because `uploadSessionFiles` and the hidden file input do not exist.

- [ ] **Step 3: Add upload client types and function**

Modify `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export interface UploadedFile {
  uploadId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  sha256: string
  storage: {
    kind: "agent_state"
    relativePath: string
  }
  createdAt: string
}

export interface UploadSessionFilesResult {
  sessionId: string
  uploads: UploadedFile[]
}
```

Change `SendAgentMessageInput`:

```ts
attachments?: UploadedFile[]
```

Add:

```ts
export async function uploadSessionFiles(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  files: File[]
  accessToken?: string
}): Promise<UploadSessionFilesResult> {
  const formData = new FormData()
  for (const file of input.files) {
    formData.append("file", file)
  }
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/uploads`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      body: formData,
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `附件上传失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<UploadSessionFilesResult>
}
```

- [ ] **Step 4: Add attachment chip list component**

Create `apps/web/src/components/chat/attachment-chip-list.tsx`:

```tsx
import { FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { UploadedFile } from "@/lib/api/agent-dialog-client"

export function AttachmentChipList({
  attachments,
  onRemove,
}: {
  attachments: UploadedFile[]
  onRemove: (uploadId: string) => void
}) {
  if (attachments.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-1.5" aria-label="已选择附件">
      {attachments.map((attachment) => (
        <span
          key={attachment.uploadId}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted/50 px-2 py-1 text-xs text-foreground"
        >
          <FileText className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="max-w-48 truncate">{attachment.fileName}</span>
          <span className="shrink-0 text-muted-foreground">{formatBytes(attachment.sizeBytes)}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-5"
            aria-label={`移除附件 ${attachment.fileName}`}
            onClick={() => onRemove(attachment.uploadId)}
          >
            <X className="size-3" />
          </Button>
        </span>
      ))}
    </div>
  )
}

function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
```

Create `apps/web/src/components/chat/attachment-chip-list.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AttachmentChipList } from "./attachment-chip-list"

describe("AttachmentChipList", () => {
  it("renders uploaded attachments and removes by upload id", () => {
    const onRemove = vi.fn()
    render(
      <AttachmentChipList
        attachments={[
          {
            uploadId: "upload_demo",
            fileName: "requirements.md",
            mimeType: "text/markdown",
            sizeBytes: 2048,
            sha256: "abc",
            storage: {
              kind: "agent_state",
              relativePath: "uploads/upload_demo/requirements.md",
            },
            createdAt: "2026-05-11T12:00:00.000Z",
          },
        ]}
        onRemove={onRemove}
      />,
    )

    expect(screen.getByText("requirements.md")).toBeInTheDocument()
    expect(screen.getByText("2 KB")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "移除附件 requirements.md" }))
    expect(onRemove).toHaveBeenCalledWith("upload_demo")
  })
})
```

- [ ] **Step 5: Wire upload UI into AgentDialogPanel**

Modify imports in `apps/web/src/components/chat/agent-dialog-panel.tsx`:

```ts
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react"
```

Add API imports:

```ts
  uploadSessionFiles,
  type UploadedFile,
```

Add component import:

```ts
import { AttachmentChipList } from "@/components/chat/attachment-chip-list"
```

Add state and ref:

```ts
  const [attachments, setAttachments] = useState<UploadedFile[]>([])
  const [uploadingAttachments, setUploadingAttachments] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
```

Add handlers:

```ts
  async function onAttachmentFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length === 0 || !sessionView) {
      return
    }
    setUploadingAttachments(true)
    try {
      const result = await uploadSessionFiles({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        files,
      })
      setAttachments((current) => [...current, ...result.uploads])
    } catch (error) {
      toast.error(toRuntimeErrorMessage(error, "附件上传失败"))
    } finally {
      setUploadingAttachments(false)
    }
  }

  function removeAttachment(uploadId: string) {
    setAttachments((current) => current.filter((attachment) => attachment.uploadId !== uploadId))
  }
```

Change submit body:

```ts
attachments,
```

Clear attachments after successful send:

```ts
setAttachments([])
```

Set send disabled:

```ts
const sendDisabled = composerUnavailable || sending || uploadingAttachments
```

Add hidden input near the form:

```tsx
<input
  ref={fileInputRef}
  className="sr-only"
  type="file"
  aria-label="选择附件"
  multiple
  onChange={onAttachmentFilesSelected}
/>
```

Render chips above the toolbar:

```tsx
<AttachmentChipList attachments={attachments} onRemove={removeAttachment} />
```

Change toolbar attachment click:

```tsx
onAttachmentClick={() => fileInputRef.current?.click()}
```

- [ ] **Step 6: Run web tests**

Run:

```bash
pnpm --dir apps/web test -- src/components/chat/attachment-chip-list.test.tsx src/components/chat/agent-dialog-panel.test.tsx
pnpm --dir apps/web typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/components/chat/agent-dialog-panel.tsx apps/web/src/components/chat/agent-dialog-panel.test.tsx apps/web/src/components/chat/attachment-chip-list.tsx apps/web/src/components/chat/attachment-chip-list.test.tsx
git commit -m "feat: upload attachments from web composer"
```

---

### Task 5: Protocol Docs, Indexes, And Full Verification

**Files:**
- Create: `docs/protocols/upload-attachment.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/.ai/doc-index.yaml`
- Modify: `docs/modules/agent-dialog/FLOWS.md`
- Modify: `docs/modules/web/FLOWS.md`
- Modify: `README.md`

- [ ] **Step 1: Write protocol document**

Create `docs/protocols/upload-attachment.md`:

````md
# Upload Attachment 协议

日期：2026-05-11  
状态：当前事实

## 作用

Upload Attachment 协议定义 Web、agent-dialog 和 provider 之间的 session 级附件上传契约。control-plane 不代理上传，上传文件由 sandbox 内 `agent-dialog` 写入当前 session 的 `stateRoot`。

## API

`POST /v1/sessions/:sessionId/uploads`

请求为 `multipart/form-data`，字段名为 `file`，可重复出现。第一版限制单文件最大 10 MiB，单次最多 5 个文件。

响应：

```json
{
  "sessionId": "adlg_123",
  "uploads": [
    {
      "uploadId": "upload_abc",
      "fileName": "requirements.md",
      "mimeType": "text/markdown",
      "sizeBytes": 2048,
      "sha256": "abc",
      "storage": {
        "kind": "agent_state",
        "relativePath": "uploads/upload_abc/requirements.md"
      },
      "createdAt": "2026-05-11T12:00:00.000Z"
    }
  ]
}
```

## UploadedFile

`UploadedFile` 是消息引用附件时唯一允许传递的对象。Web 不拼接路径，只回传 upload API 返回的对象。

```ts
interface UploadedFile {
  uploadId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storage: {
    kind: "agent_state";
    relativePath: string;
  };
  createdAt: string;
}
```

## Message Attachments

`POST /v1/sessions/:sessionId/messages` 的 `input.attachments` 接收 `UploadedFile[]`。`agent-dialog` 会在入队前验证：

1. `storage.kind` 是 `agent_state`。
2. `relativePath` 位于 `uploads/` 下。
3. 归一化后的路径仍位于 `<stateRoot>/uploads`。
4. 文件存在，大小和 sha256 与 `UploadedFile` 一致。

校验失败时消息返回 400，不进入 provider queue。

## Provider 输入

第一版 provider 通过路径引用读取附件。`agent-dialog` 会在用户 prompt 后追加：

```text
User attached files:
- requirements.md (text/markdown, 2048 bytes): /workspace/project/.agent-state/uploads/upload_abc/requirements.md
```

## 安全边界

上传文件只写入 `<stateRoot>/uploads/<uploadId>/<safeFileName>`。客户端文件名只保留安全 basename，消息引用不能提供绝对路径。
````

- [ ] **Step 2: Register protocol and module flow docs**

Modify `docs/protocols/README.md` current protocol table:

```md
| Upload Attachment | `upload-attachment.md` | `agent-dialog`, `web`（session 级上传、`UploadedFile` 和 provider 路径引用） |
```

Modify `docs/.ai/doc-index.yaml` protocol docs:

```yaml
      - docs/protocols/upload-attachment.md
```

Append to `docs/modules/agent-dialog/FLOWS.md`:

```md
## Upload / Attachments

1. Web 对当前 `agentDialogSessionId` 调用 `POST /v1/sessions/:sessionId/uploads`。
2. `agent-dialog` 使用 session 的 `stateRoot` 写入 `.agent-state/uploads/<uploadId>/<safeFileName>`。
3. upload API 返回 `UploadedFile[]`，不暴露宿主机路径。
4. Web 发送消息时把 `UploadedFile[]` 放入 `input.attachments`。
5. `DialogProcess` 入队前校验路径、大小和 sha256。
6. provider 收到已解析附件路径，并在 prompt 中看到附件摘要。
```

Append to `docs/modules/web/FLOWS.md`:

```md
## 附件上传和发送

1. Web 根据 provider catalog 的 `capabilities.attachments` 展示附件按钮。
2. 用户选择文件后，Web 立即调用 `uploadSessionFiles()`。
3. 上传成功后 composer 展示附件 chip。
4. 发送消息时，Web 把 chip 对应的 `UploadedFile[]` 作为 `input.attachments` 发送。
5. 消息发送成功后清空当前 composer 附件列表。
```

Modify `README.md` current content list:

```md
- `docs/protocols/upload-attachment.md`：Upload Attachment 协议，记录 session 级 multipart 上传、`UploadedFile`、消息附件引用和 provider 路径摘要。
```

- [ ] **Step 3: Run full verification**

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

- [ ] **Step 4: Commit docs and verification fixes**

```bash
git add docs/protocols/upload-attachment.md docs/protocols/README.md docs/.ai/doc-index.yaml docs/modules/agent-dialog/FLOWS.md docs/modules/web/FLOWS.md README.md
git commit -m "docs: document upload attachment protocol"
```

---

## Self-Review

Spec coverage:

- Upload API, `.agent-state/uploads` storage, file limits, MIME/extension rejection, safe filenames, and cleanup policy are covered by Tasks 1 and 2.
- `UploadedFile` protocol and message attachment validation are covered by Tasks 1 and 3.
- Provider path summary conversion is covered by Task 3.
- Web file selection, upload, chips, send payload, and failure handling are covered by Task 4.
- Provider Catalog `attachments=true` and docs/index updates are covered by Tasks 3 and 5.

Type consistency:

- `UploadedFile` is the public protocol object.
- `ResolvedUploadedFile` extends `UploadedFile` with `absolutePath` and is only used inside `agent-dialog`.
- Web sends `UploadedFile[]`; providers receive `ResolvedUploadedFile[]`.

Verification:

- Each implementation task has a failing test step before code changes.
- Full repo verification is centralized in Task 5.
