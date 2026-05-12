# Workspace File Preview Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lightweight read-only workspace file preview system with code highlighting, Markdown preview, PDF/image raw preview, and basic CSV/XLSX/DOCX previews.

**Architecture:** Web keeps owning the workspace file tree and preview tabs, while `agent-dialog` owns path validation, file type detection, raw file serving, and server-side document summarization. Existing `readWorkspaceFile` stays available, but file tabs move to the new `previewWorkspaceFile` API.

**Tech Stack:** TypeScript, Fastify, React, Vitest, Testing Library, `highlight.js`, `react-markdown`, `remark-gfm`, `rehype-highlight`, `xlsx`, `mammoth`.

## 当前执行状态（2026-05-12）

- [x] agent-dialog 已新增 `workspace-file-types.ts` 和 `workspace-file-preview.ts`，支持源码/Markdown/文本、PDF/图片 raw URL、CSV/XLSX 表格摘要、DOCX 文本摘要和 unsupported 状态。
- [x] agent-dialog 已新增 `/workspace/files/preview` 和 `/workspace/files/raw` route，路径仍经过 workspace root 校验。
- [x] Web 已从 `readWorkspaceFile` 切到 `previewWorkspaceFile`，文件 tab 改为按 preview 类型渲染。
- [x] Web 已支持 PDF 内嵌预览、图片预览、源码行号展示、Markdown 预览/源码切换、表格摘要展示和二进制降级提示。
- [x] 已新增 `docs/protocols/workspace-file-preview.md` 并登记到协议和模块文档。
- [ ] 待用户本地页面 smoke：在 `claude-cliproxy-smoke` 项目中点击 `test-pdf.pdf` 和 `test-excel.xlsx`，确认 PDF 不再显示源码文本、Excel 不再出现乱码/解析失败。

---

## Source Spec

- `docs/superpowers/specs/2026-05-12-workspace-file-preview-optimization-design.md`

## File Structure

### Agent-dialog

- Create `apps/agent-dialog/src/workspace/workspace-file-types.ts`
  - Maps extensions to preview kind, language, and MIME type.
  - Exposes helpers used by preview and raw endpoints.
- Create `apps/agent-dialog/src/workspace/workspace-file-preview.ts`
  - Builds `WorkspaceFilePreview` responses.
  - Reads text/code/Markdown safely.
  - Parses CSV directly.
  - Uses optional XLSX/DOCX parser helpers.
  - Returns `unsupported` instead of throwing for unsupported formats.
- Create `apps/agent-dialog/src/workspace/workspace-raw-files.ts`
  - Reads PDF/image files for inline browser preview.
  - Enforces path and file size limits.
  - Produces content type and byte payload for Fastify replies.
- Modify `apps/agent-dialog/src/routes/session-routes.ts`
  - Add `/workspace/files/preview` and `/workspace/files/raw`.
- Modify `apps/agent-dialog/package.json`
  - Add `xlsx` and `mammoth` dependencies.
- Test `apps/agent-dialog/tests/workspace-file-preview.test.ts`
  - Unit coverage for type detection, text preview, CSV preview, unsupported binary, path rejection.
- Test `apps/agent-dialog/tests/session-routes.test.ts`
  - Route coverage for preview/raw endpoints.

### Web

- Modify `apps/web/src/lib/api/agent-dialog-client.ts`
  - Add `WorkspaceFilePreview` union types.
  - Add `previewWorkspaceFile`.
- Modify `apps/web/src/components/files/workspace-files-panel.tsx`
  - Replace direct `readWorkspaceFile` use with `previewWorkspaceFile`.
  - Emit loading/ready/failed file tab state.
- Modify `apps/web/src/pages/project-workspace-page.tsx`
  - Store upgraded `OpenedPreviewFile` tab state.
  - Refresh existing tab when the same file is clicked.
- Modify `apps/web/src/components/preview/runtime-preview-panel.tsx`
  - Keep runtime preview tab.
  - Delegate file tab body to `WorkspaceFilePreview`.
- Create `apps/web/src/components/preview/workspace-file-preview.tsx`
  - Dispatches preview kinds to dedicated renderers.
- Create `apps/web/src/components/preview/code-file-preview.tsx`
  - Code/text viewer with language label, line numbers, copy, and truncation badge.
- Create `apps/web/src/components/preview/markdown-file-preview.tsx`
  - Markdown preview/source switch.
- Create `apps/web/src/components/preview/document-file-preview.tsx`
  - PDF iframe/object, image preview, spreadsheet table, document text, unsupported states.
- Test `apps/web/src/components/files/workspace-files-panel.test.tsx`
  - Update expectations from `readWorkspaceFile` to `previewWorkspaceFile`.
- Test `apps/web/src/components/preview/workspace-file-preview.test.tsx`
  - Coverage for code, Markdown, PDF, spreadsheet, document, unsupported, and failed states.
- Test `apps/web/src/components/preview/runtime-preview-panel.test.tsx`
  - Regression for runtime preview tab and file tab delegation.

### Docs

- Create `docs/protocols/workspace-file-preview.md`
  - Records the new preview/raw API contract as current protocol after implementation.
- Modify `docs/protocols/README.md`
  - Add workspace file preview protocol.
- Modify `docs/modules/agent-dialog/README.md`
  - Add preview/raw capability to responsibilities and read-next list.
- Modify `docs/modules/web/README.md`
  - Add file preview renderer responsibility.
- Modify `README.md`
  - Register the implementation plan and protocol once implementation lands.

---

## Task 1: Agent-dialog Preview Types and Text/CSV Preview

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-file-types.ts`
- Create: `apps/agent-dialog/src/workspace/workspace-file-preview.ts`
- Test: `apps/agent-dialog/tests/workspace-file-preview.test.ts`

- [ ] **Step 1: Write failing tests for type detection and preview basics**

Create `apps/agent-dialog/tests/workspace-file-preview.test.ts` with:

```ts
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectWorkspaceFileType } from "../src/workspace/workspace-file-types";
import { previewWorkspaceFile } from "../src/workspace/workspace-file-preview";

function makeWorkspace(): string {
  const workspace = mkdtempSync(join(tmpdir(), "vibe-work-preview-"));
  mkdirSync(join(workspace, "src"), { recursive: true });
  return workspace;
}

describe("workspace file preview", () => {
  it("detects code, markdown, pdf, spreadsheet, document, and binary files", () => {
    expect(detectWorkspaceFileType("src/Main.java")).toMatchObject({
      kind: "code",
      language: "java",
      mimeType: "text/x-java-source"
    });
    expect(detectWorkspaceFileType("README.md")).toMatchObject({
      kind: "markdown",
      language: "markdown",
      mimeType: "text/markdown"
    });
    expect(detectWorkspaceFileType("report.pdf")).toMatchObject({
      kind: "pdf",
      mimeType: "application/pdf"
    });
    expect(detectWorkspaceFileType("data.csv")).toMatchObject({
      kind: "spreadsheet",
      mimeType: "text/csv"
    });
    expect(detectWorkspaceFileType("notes.docx")).toMatchObject({
      kind: "document",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
    expect(detectWorkspaceFileType("archive.zip")).toMatchObject({
      kind: "binary",
      mimeType: "application/zip"
    });
  });

  it("previews Java code with language metadata", () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "src", "Main.java"), "class Main {}\n", "utf8");

    const preview = previewWorkspaceFile({ workspacePath: workspace, path: "src/Main.java" });

    expect(preview).toMatchObject({
      path: "src/Main.java",
      name: "Main.java",
      extension: ".java",
      kind: "code",
      language: "java",
      truncated: false,
      preview: {
        type: "code",
        content: "class Main {}\n",
        encoding: "utf-8"
      }
    });
  });

  it("previews Markdown as markdown content", () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "README.md"), "# Hello\n\n```java\nclass Main {}\n```\n", "utf8");

    const preview = previewWorkspaceFile({ workspacePath: workspace, path: "README.md" });

    expect(preview).toMatchObject({
      kind: "markdown",
      language: "markdown",
      preview: {
        type: "markdown",
        content: expect.stringContaining("# Hello")
      }
    });
  });

  it("previews CSV with row and column limits", () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "data.csv"), "name,score\nAlice,9\nBob,8\n", "utf8");

    const preview = previewWorkspaceFile({
      workspacePath: workspace,
      path: "data.csv",
      spreadsheetLimits: { maxRows: 2, maxColumns: 2 }
    });

    expect(preview).toMatchObject({
      kind: "spreadsheet",
      preview: {
        type: "spreadsheet",
        activeSheet: "data.csv",
        maxRows: 2,
        maxColumns: 2,
        sheets: [
          {
            name: "data.csv",
            rows: [
              ["name", "score"],
              ["Alice", "9"]
            ],
            truncated: true
          }
        ]
      }
    });
  });

  it("returns unsupported preview for unknown binary files", () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "archive.zip"), Buffer.from([0x50, 0x4b, 0x03, 0x04]));

    const preview = previewWorkspaceFile({ workspacePath: workspace, path: "archive.zip" });

    expect(preview).toMatchObject({
      kind: "binary",
      preview: {
        type: "unsupported",
        reason: "binary"
      }
    });
  });

  it("rejects path traversal", () => {
    const workspace = makeWorkspace();
    expect(() => previewWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).toThrow("INVALID_FILE_PATH");
  });
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-file-preview.test.ts
```

Expected: FAIL because `workspace-file-types.ts` and `workspace-file-preview.ts` do not exist.

- [ ] **Step 3: Implement `workspace-file-types.ts`**

Create `apps/agent-dialog/src/workspace/workspace-file-types.ts`:

```ts
import { basename, extname } from "node:path";

export type WorkspacePreviewKind =
  | "code"
  | "markdown"
  | "text"
  | "image"
  | "pdf"
  | "spreadsheet"
  | "document"
  | "binary"
  | "unsupported";

export interface WorkspaceFileTypeInfo {
  extension: string;
  name: string;
  kind: WorkspacePreviewKind;
  language?: string;
  mimeType?: string;
}

const FILE_NAME_TYPES: Record<string, Omit<WorkspaceFileTypeInfo, "extension" | "name">> = {
  Dockerfile: { kind: "code", language: "dockerfile", mimeType: "text/x-dockerfile" },
  Makefile: { kind: "code", language: "makefile", mimeType: "text/x-makefile" }
};

const EXTENSION_TYPES: Record<string, Omit<WorkspaceFileTypeInfo, "extension" | "name">> = {
  ".java": { kind: "code", language: "java", mimeType: "text/x-java-source" },
  ".ts": { kind: "code", language: "typescript", mimeType: "text/typescript" },
  ".tsx": { kind: "code", language: "typescript", mimeType: "text/typescript" },
  ".js": { kind: "code", language: "javascript", mimeType: "text/javascript" },
  ".jsx": { kind: "code", language: "javascript", mimeType: "text/javascript" },
  ".json": { kind: "code", language: "json", mimeType: "application/json" },
  ".yaml": { kind: "code", language: "yaml", mimeType: "application/yaml" },
  ".yml": { kind: "code", language: "yaml", mimeType: "application/yaml" },
  ".xml": { kind: "code", language: "xml", mimeType: "application/xml" },
  ".toml": { kind: "code", language: "toml", mimeType: "application/toml" },
  ".properties": { kind: "code", language: "properties", mimeType: "text/plain" },
  ".sh": { kind: "code", language: "bash", mimeType: "text/x-shellscript" },
  ".sql": { kind: "code", language: "sql", mimeType: "application/sql" },
  ".html": { kind: "code", language: "html", mimeType: "text/html" },
  ".css": { kind: "code", language: "css", mimeType: "text/css" },
  ".md": { kind: "markdown", language: "markdown", mimeType: "text/markdown" },
  ".txt": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".log": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".csv": { kind: "spreadsheet", mimeType: "text/csv" },
  ".xlsx": {
    kind: "spreadsheet",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  },
  ".xls": { kind: "unsupported", mimeType: "application/vnd.ms-excel" },
  ".docx": {
    kind: "document",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  },
  ".doc": { kind: "unsupported", mimeType: "application/msword" },
  ".pdf": { kind: "pdf", mimeType: "application/pdf" },
  ".png": { kind: "image", mimeType: "image/png" },
  ".jpg": { kind: "image", mimeType: "image/jpeg" },
  ".jpeg": { kind: "image", mimeType: "image/jpeg" },
  ".gif": { kind: "image", mimeType: "image/gif" },
  ".webp": { kind: "image", mimeType: "image/webp" },
  ".svg": { kind: "image", mimeType: "image/svg+xml" },
  ".zip": { kind: "binary", mimeType: "application/zip" }
};

export function detectWorkspaceFileType(path: string): WorkspaceFileTypeInfo {
  const name = basename(path);
  const extension = extname(name).toLowerCase();
  const byName = FILE_NAME_TYPES[name];
  if (byName) {
    return { name, extension, ...byName };
  }
  const byExtension = EXTENSION_TYPES[extension];
  if (byExtension) {
    return { name, extension, ...byExtension };
  }
  return { name, extension, kind: "binary", mimeType: "application/octet-stream" };
}
```

- [ ] **Step 4: Implement `workspace-file-preview.ts` for code, markdown, text, CSV, and unsupported**

Create `apps/agent-dialog/src/workspace/workspace-file-preview.ts`:

```ts
import { readFileSync, statSync } from "node:fs";
import { parse as parsePath } from "node:path";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";
import { detectWorkspaceFileType, type WorkspacePreviewKind } from "./workspace-file-types";

const DEFAULT_MAX_TEXT_BYTES = 256 * 1024;
const DEFAULT_MAX_ROWS = 100;
const DEFAULT_MAX_COLUMNS = 50;

export interface WorkspaceFilePreview {
  path: string;
  name: string;
  extension: string;
  mimeType?: string;
  sizeBytes: number;
  modifiedAt: string;
  kind: WorkspacePreviewKind;
  language?: string;
  truncated: boolean;
  preview:
    | { type: "code"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "markdown"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "text"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "pdf"; url: string }
    | { type: "image"; url: string }
    | SpreadsheetPreview
    | { type: "document"; content: string; format: "docx" | "doc" | "unknown"; truncated: boolean; maxChars: number }
    | UnsupportedPreview;
}

export interface SpreadsheetPreview {
  type: "spreadsheet";
  sheets: Array<{
    name: string;
    rows: string[][];
    rowCount?: number;
    columnCount?: number;
    truncated: boolean;
  }>;
  activeSheet: string;
  maxRows: number;
  maxColumns: number;
}

export interface UnsupportedPreview {
  type: "unsupported";
  reason: "binary" | "too_large" | "unsupported_extension" | "parser_unavailable" | "parse_failed";
  message: string;
}

export function previewWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  rawUrl?: string;
  maxTextBytes?: number;
  spreadsheetLimits?: { maxRows?: number; maxColumns?: number };
}): WorkspaceFilePreview {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (!isWorkspaceObservablePath(resolved.relativePath)) {
    throw new Error("INVALID_FILE_PATH");
  }

  const stat = statSync(resolved.target);
  const detected = detectWorkspaceFileType(resolved.relativePath);
  const base = {
    path: resolved.relativePath,
    name: detected.name,
    extension: detected.extension,
    mimeType: detected.mimeType,
    sizeBytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    kind: detected.kind,
    language: detected.language
  };

  if (detected.kind === "code" || detected.kind === "markdown" || detected.kind === "text") {
    const maxBytes = input.maxTextBytes ?? DEFAULT_MAX_TEXT_BYTES;
    const file = readFileSync(resolved.target);
    const truncated = file.length > maxBytes;
    return {
      ...base,
      truncated,
      preview: {
        type: detected.kind,
        content: file.subarray(0, maxBytes).toString("utf8"),
        encoding: "utf-8",
        maxBytes
      }
    };
  }

  if (detected.kind === "spreadsheet" && detected.extension === ".csv") {
    const maxRows = input.spreadsheetLimits?.maxRows ?? DEFAULT_MAX_ROWS;
    const maxColumns = input.spreadsheetLimits?.maxColumns ?? DEFAULT_MAX_COLUMNS;
    const rows = parseCsv(readFileSync(resolved.target, "utf8"), maxRows, maxColumns);
    const rowCount = readFileSync(resolved.target, "utf8").split(/\r?\n/).filter((line) => line.length > 0).length;
    return {
      ...base,
      truncated: rowCount > rows.length,
      preview: {
        type: "spreadsheet",
        sheets: [
          {
            name: parsePath(resolved.relativePath).base,
            rows,
            rowCount,
            columnCount: Math.max(0, ...rows.map((row) => row.length)),
            truncated: rowCount > rows.length
          }
        ],
        activeSheet: parsePath(resolved.relativePath).base,
        maxRows,
        maxColumns
      }
    };
  }

  if (detected.kind === "pdf" || detected.kind === "image") {
    const rawUrl = input.rawUrl ?? `/v1/workspace/files/raw?path=${encodeURIComponent(resolved.relativePath)}`;
    return {
      ...base,
      truncated: false,
      preview: {
        type: detected.kind,
        url: rawUrl
      }
    };
  }

  return {
    ...base,
    truncated: false,
    preview: unsupportedPreview(detected.kind === "binary" ? "binary" : "unsupported_extension")
  };
}

function parseCsv(content: string, maxRows: number, maxColumns: number): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;

  function pushField(): void {
    row.push(field);
    field = "";
  }

  function pushRow(): void {
    if (rows.length < maxRows) {
      rows.push(row.slice(0, maxColumns));
    }
    row = [];
  }

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];
    if (quoted) {
      if (char === "\"" && next === "\"") {
        field += "\"";
        index += 1;
      } else if (char === "\"") {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === "\"") {
      quoted = true;
    } else if (char === ",") {
      pushField();
    } else if (char === "\n") {
      pushField();
      pushRow();
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    pushField();
    pushRow();
  }
  return rows;
}

function unsupportedPreview(reason: UnsupportedPreview["reason"]): UnsupportedPreview {
  const messages: Record<UnsupportedPreview["reason"], string> = {
    binary: "当前文件是二进制格式，不能直接预览。",
    too_large: "文件过大，不能在浏览器内预览。",
    unsupported_extension: "当前文件格式暂不支持预览。",
    parser_unavailable: "当前预览解析器不可用。",
    parse_failed: "文档解析失败。"
  };
  return { type: "unsupported", reason, message: messages[reason] };
}
```

- [ ] **Step 5: Run focused agent-dialog preview tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-file-preview.test.ts
```

Expected: PASS for type detection, code, Markdown, CSV, unsupported, and path rejection.

- [ ] **Step 6: Commit Task 1**

```bash
git add apps/agent-dialog/src/workspace/workspace-file-types.ts apps/agent-dialog/src/workspace/workspace-file-preview.ts apps/agent-dialog/tests/workspace-file-preview.test.ts
git commit -m "feat: add workspace file preview model"
```

---

## Task 2: Agent-dialog Preview and Raw Routes

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-raw-files.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Add failing route assertions to `session-routes.test.ts`**

In the existing `"creates a session and accepts a message"` test, after the current file read assertions, add:

```ts
    writeFileSync(join(workspaceDir, "README.md"), "# Preview\n", "utf8");
    writeFileSync(join(workspaceDir, "manual.pdf"), Buffer.from("%PDF-1.4\n"));

    const previewResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/preview?path=README.md`
    });
    expect(previewResponse.statusCode).toBe(200);
    expect(previewResponse.json()).toMatchObject({
      path: "README.md",
      kind: "markdown",
      preview: {
        type: "markdown",
        content: "# Preview\n"
      }
    });

    const rawResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=manual.pdf`
    });
    expect(rawResponse.statusCode).toBe(200);
    expect(rawResponse.headers["content-type"]).toContain("application/pdf");

    const rawTraversalResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=../secret.pdf`
    });
    expect(rawTraversalResponse.statusCode).toBe(400);
    expect(rawTraversalResponse.json()).toMatchObject({
      error: {
        code: "INVALID_FILE_PATH"
      }
    });
```

- [ ] **Step 2: Run route test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: FAIL with 404 for `/workspace/files/preview` or `/workspace/files/raw`.

- [ ] **Step 3: Implement raw file helper**

Create `apps/agent-dialog/src/workspace/workspace-raw-files.ts`:

```ts
import { readFileSync, statSync } from "node:fs";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";
import { detectWorkspaceFileType } from "./workspace-file-types";

const DEFAULT_MAX_RAW_BYTES = 10 * 1024 * 1024;
const RAW_ALLOWED_KINDS = new Set(["pdf", "image"]);

export interface WorkspaceRawFile {
  path: string;
  contentType: string;
  bytes: Buffer;
}

export function readWorkspaceRawFile(input: {
  workspacePath: string;
  path: string;
  maxBytes?: number;
}): WorkspaceRawFile {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (!isWorkspaceObservablePath(resolved.relativePath)) {
    throw new Error("INVALID_FILE_PATH");
  }
  const detected = detectWorkspaceFileType(resolved.relativePath);
  if (!RAW_ALLOWED_KINDS.has(detected.kind)) {
    throw new Error("UNSUPPORTED_RAW_FILE");
  }
  const stat = statSync(resolved.target);
  if (stat.size > (input.maxBytes ?? DEFAULT_MAX_RAW_BYTES)) {
    throw new Error("PREVIEW_TOO_LARGE");
  }
  return {
    path: resolved.relativePath,
    contentType: detected.mimeType ?? "application/octet-stream",
    bytes: readFileSync(resolved.target)
  };
}
```

- [ ] **Step 4: Add preview/raw routes**

Modify `apps/agent-dialog/src/routes/session-routes.ts` imports:

```ts
import { previewWorkspaceFile } from "../workspace/workspace-file-preview";
import { readWorkspaceRawFile } from "../workspace/workspace-raw-files";
```

Add routes after `/workspace/files/read`:

```ts
  app.get("/v1/sessions/:sessionId/workspace/files/preview", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({ path: z.string().min(1) }).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const rawUrl = `/v1/sessions/${params.sessionId}/workspace/files/raw?path=${encodeURIComponent(query.path)}`;
      return previewWorkspaceFile({
        workspacePath: process.view.workspacePath,
        path: query.path,
        rawUrl
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "preview workspace file failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return reply.code(404).send({ error: { code: "FILE_NOT_FOUND", message: "FILE_NOT_FOUND" } });
      }
      return reply.code(400).send({ error: { code: "WORKSPACE_FILE_PREVIEW_FAILED", message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/files/raw", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({ path: z.string().min(1) }).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const raw = readWorkspaceRawFile({
        workspacePath: process.view.workspacePath,
        path: query.path
      });
      return reply
        .header("content-type", raw.contentType)
        .header("content-disposition", `inline; filename="${encodeURIComponent(raw.path.split("/").at(-1) ?? "file")}"`)
        .send(raw.bytes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "read workspace raw file failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return reply.code(404).send({ error: { code: "FILE_NOT_FOUND", message: "FILE_NOT_FOUND" } });
      }
      if (message === "UNSUPPORTED_RAW_FILE" || message === "PREVIEW_TOO_LARGE") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      return reply.code(400).send({ error: { code: "WORKSPACE_RAW_FILE_FAILED", message } });
    }
  });
```

- [ ] **Step 5: Run route and preview tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-file-preview.test.ts tests/session-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: both test files PASS and typecheck exits 0.

- [ ] **Step 6: Commit Task 2**

```bash
git add apps/agent-dialog/src/routes/session-routes.ts apps/agent-dialog/src/workspace/workspace-raw-files.ts apps/agent-dialog/tests/session-routes.test.ts
git commit -m "feat: expose workspace file preview routes"
```

---

## Task 3: Web API Client and File Tab State

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/src/components/files/workspace-files-panel.test.tsx`

- [ ] **Step 1: Update WorkspaceFilesPanel test to expect preview API**

In `apps/web/src/components/files/workspace-files-panel.test.tsx`, replace the mock setup:

```ts
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"

const mocks = vi.hoisted(() => ({
  previewWorkspaceFile: vi.fn<() => Promise<WorkspaceFilePreview>>(),
}))

vi.mock("@/lib/api/agent-dialog-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/agent-dialog-client")>()
  return {
    ...original,
    previewWorkspaceFile: mocks.previewWorkspaceFile,
  }
})
```

Replace the first test's resolved value:

```ts
    mocks.previewWorkspaceFile.mockResolvedValue({
      path: "src/App.tsx",
      name: "App.tsx",
      extension: ".tsx",
      mimeType: "text/typescript",
      sizeBytes: 30,
      modifiedAt: "2026-05-08T00:00:00Z",
      kind: "code",
      language: "typescript",
      truncated: false,
      preview: {
        type: "code",
        content: "export const App = () => null\n",
        encoding: "utf-8",
        maxBytes: 262144,
      },
    })
```

Replace the expectation:

```ts
      expect(mocks.previewWorkspaceFile).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "src/App.tsx",
        accessToken: undefined,
      })
```

Replace `onFileOpen` expected payload:

```ts
    expect(onFileOpen).toHaveBeenCalledWith({
      path: "src/App.tsx",
      status: "ready",
      preview: expect.objectContaining({
        kind: "code",
        language: "typescript",
      }),
    })
```

Apply the same pattern to the changed-file test.

- [ ] **Step 2: Run the focused Web test to verify it fails**

Run:

```bash
pnpm --dir apps/web test -- src/components/files/workspace-files-panel.test.tsx
```

Expected: FAIL because `previewWorkspaceFile` and upgraded `OpenedWorkspaceFile` are not implemented.

- [ ] **Step 3: Add Web preview types and client function**

In `apps/web/src/lib/api/agent-dialog-client.ts`, add after `WorkspaceFileRead`:

```ts
export type WorkspaceFilePreviewKind =
  | "code"
  | "markdown"
  | "text"
  | "image"
  | "pdf"
  | "spreadsheet"
  | "document"
  | "binary"
  | "unsupported"

export interface WorkspaceFilePreview {
  path: string
  name: string
  extension: string
  mimeType?: string
  sizeBytes: number
  modifiedAt: string
  kind: WorkspaceFilePreviewKind
  language?: string
  truncated: boolean
  preview:
    | { type: "code"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "markdown"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "text"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "pdf"; url: string }
    | { type: "image"; url: string }
    | {
        type: "spreadsheet"
        sheets: Array<{
          name: string
          rows: string[][]
          rowCount?: number
          columnCount?: number
          truncated: boolean
        }>
        activeSheet: string
        maxRows: number
        maxColumns: number
      }
    | { type: "document"; content: string; format: "docx" | "doc" | "unknown"; truncated: boolean; maxChars: number }
    | {
        type: "unsupported"
        reason: "binary" | "too_large" | "unsupported_extension" | "parser_unavailable" | "parse_failed"
        message: string
      }
}
```

Add after `readWorkspaceFile`:

```ts
export async function previewWorkspaceFile(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  path: string
  accessToken?: string
}): Promise<WorkspaceFilePreview> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/preview`,
  )
  url.searchParams.set("path", input.path)
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `文件预览失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceFilePreview>
}
```

- [ ] **Step 4: Update `WorkspaceFilesPanel` to emit preview tab state**

In `apps/web/src/components/files/workspace-files-panel.tsx`, replace imports:

```ts
import { previewWorkspaceFile, type WorkspaceFileList, type WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"
```

Replace `OpenedWorkspaceFile`:

```ts
export interface OpenedWorkspaceFile {
  path: string
  status: "loading" | "ready" | "failed"
  preview?: WorkspaceFilePreview
  error?: string
}
```

Inside `onSelectFile`, before checking session readiness, emit loading:

```ts
    onFileOpen?.({ path, status: "loading" })
```

Replace `readWorkspaceFile` call:

```ts
      const result = await previewWorkspaceFile({
        agentDialogBaseUrl,
        agentDialogSessionId,
        path,
        accessToken: runtimeAccessToken,
      })
      onFileOpen?.({
        path: result.path,
        status: "ready",
        preview: result,
      })
```

Replace error payload:

```ts
      onFileOpen?.({
        path,
        status: "failed",
        error: error instanceof Error ? error.message : "文件预览失败",
      })
```

Remove `toOpenedFile`.

- [ ] **Step 5: Update page tab state type**

In `apps/web/src/pages/project-workspace-page.tsx`, keep `onFileOpen` but merge status safely:

```ts
  function onFileOpen(file: OpenedWorkspaceFile) {
    setOpenedFiles((previous) => {
      const index = previous.findIndex((item) => item.path === file.path)
      if (index < 0) {
        return [...previous, file]
      }
      return previous.map((item, current) => (current === index ? { ...item, ...file } : item))
    })
    setActivePreviewTab(fileTabId(file.path))
  }
```

Update imports so `OpenedPreviewFile` comes from `runtime-preview-panel` after Task 4 defines the same shape, or temporarily define a matching local type if TypeScript requires it.

- [ ] **Step 6: Run focused Web file-panel test**

Run:

```bash
pnpm --dir apps/web test -- src/components/files/workspace-files-panel.test.tsx
```

Expected: focused file-panel test PASS. Full Web typecheck runs in Task 4 after the preview renderers consume the upgraded file tab shape.

- [ ] **Step 7: Commit Task 3 after Task 4 compatibility is green**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/components/files/workspace-files-panel.tsx apps/web/src/pages/project-workspace-page.tsx apps/web/src/components/files/workspace-files-panel.test.tsx
git commit -m "feat: request workspace file previews from web"
```

---

## Task 4: Web Preview Renderers

**Files:**
- Create: `apps/web/src/components/preview/workspace-file-preview.tsx`
- Create: `apps/web/src/components/preview/code-file-preview.tsx`
- Create: `apps/web/src/components/preview/markdown-file-preview.tsx`
- Create: `apps/web/src/components/preview/document-file-preview.tsx`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
- Test: `apps/web/src/components/preview/workspace-file-preview.test.tsx`
- Test: `apps/web/src/components/preview/runtime-preview-panel.test.tsx`

- [ ] **Step 1: Write renderer tests**

Create `apps/web/src/components/preview/workspace-file-preview.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { WorkspaceFilePreview } from "./workspace-file-preview"

const codePreview: WorkspaceFilePreviewData = {
  path: "src/Main.java",
  name: "Main.java",
  extension: ".java",
  mimeType: "text/x-java-source",
  sizeBytes: 14,
  modifiedAt: "2026-05-12T00:00:00Z",
  kind: "code",
  language: "java",
  truncated: false,
  preview: { type: "code", content: "class Main {}\n", encoding: "utf-8", maxBytes: 262144 },
}

describe("WorkspaceFilePreview", () => {
  it("renders code preview with language and line numbers", () => {
    render(<WorkspaceFilePreview file={{ path: "src/Main.java", status: "ready", preview: codePreview }} />)
    expect(screen.getByText("java")).toBeInTheDocument()
    expect(screen.getByText("1")).toBeInTheDocument()
    expect(screen.getByText(/class Main/)).toBeInTheDocument()
  })

  it("renders markdown preview and source switch", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "README.md",
          status: "ready",
          preview: {
            ...codePreview,
            path: "README.md",
            name: "README.md",
            extension: ".md",
            kind: "markdown",
            language: "markdown",
            preview: { type: "markdown", content: "# Hello\n", encoding: "utf-8", maxBytes: 262144 },
          },
        }}
      />,
    )
    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "源码" }))
    expect(screen.getByText(/# Hello/)).toBeInTheDocument()
  })

  it("renders pdf iframe", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "manual.pdf",
          status: "ready",
          preview: {
            ...codePreview,
            path: "manual.pdf",
            name: "manual.pdf",
            extension: ".pdf",
            kind: "pdf",
            mimeType: "application/pdf",
            preview: { type: "pdf", url: "/v1/sessions/adlg_1/workspace/files/raw?path=manual.pdf" },
          },
        }}
      />,
    )
    expect(screen.getByTitle("manual.pdf")).toBeInTheDocument()
  })

  it("renders spreadsheet rows", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "data.csv",
          status: "ready",
          preview: {
            ...codePreview,
            path: "data.csv",
            name: "data.csv",
            extension: ".csv",
            kind: "spreadsheet",
            preview: {
              type: "spreadsheet",
              activeSheet: "data.csv",
              maxRows: 100,
              maxColumns: 50,
              sheets: [{ name: "data.csv", rows: [["name", "score"], ["Alice", "9"]], truncated: false }],
            },
          },
        }}
      />,
    )
    expect(screen.getByText("Alice")).toBeInTheDocument()
    expect(screen.getByText("score")).toBeInTheDocument()
  })

  it("renders failed state", () => {
    render(<WorkspaceFilePreview file={{ path: "missing.md", status: "failed", error: "FILE_NOT_FOUND" }} />)
    expect(screen.getByText("FILE_NOT_FOUND")).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run renderer tests to verify failure**

Run:

```bash
pnpm --dir apps/web test -- src/components/preview/workspace-file-preview.test.tsx
```

Expected: FAIL because renderer components do not exist.

- [ ] **Step 3: Implement `code-file-preview.tsx`**

Create `apps/web/src/components/preview/code-file-preview.tsx`:

```tsx
import hljs from "highlight.js/lib/core"
import bash from "highlight.js/lib/languages/bash"
import css from "highlight.js/lib/languages/css"
import dockerfile from "highlight.js/lib/languages/dockerfile"
import java from "highlight.js/lib/languages/java"
import javascript from "highlight.js/lib/languages/javascript"
import json from "highlight.js/lib/languages/json"
import markdown from "highlight.js/lib/languages/markdown"
import sql from "highlight.js/lib/languages/sql"
import typescript from "highlight.js/lib/languages/typescript"
import xml from "highlight.js/lib/languages/xml"
import yaml from "highlight.js/lib/languages/yaml"
import { Copy } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

hljs.registerLanguage("bash", bash)
hljs.registerLanguage("css", css)
hljs.registerLanguage("dockerfile", dockerfile)
hljs.registerLanguage("java", java)
hljs.registerLanguage("javascript", javascript)
hljs.registerLanguage("json", json)
hljs.registerLanguage("markdown", markdown)
hljs.registerLanguage("sql", sql)
hljs.registerLanguage("typescript", typescript)
hljs.registerLanguage("xml", xml)
hljs.registerLanguage("yaml", yaml)

export function CodeFilePreview({
  content,
  language,
  truncated,
}: {
  content: string
  language?: string
  truncated?: boolean
}) {
  const normalizedLanguage = language && hljs.getLanguage(language) ? language : "plaintext"
  const highlighted =
    normalizedLanguage === "plaintext"
      ? escapeHtml(content)
      : hljs.highlight(content, { language: normalizedLanguage, ignoreIllegals: true }).value
  const lines = content.length === 0 ? [""] : content.split("\n")

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{normalizedLanguage}</Badge>
          {truncated ? <Badge variant="secondary">已截断</Badge> : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void navigator.clipboard?.writeText(content)}
        >
          <Copy data-icon="inline-start" />
          复制
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] overflow-auto text-xs leading-5">
        <pre className="select-none border-r bg-muted/40 px-3 py-3 text-right text-muted-foreground">
          {lines.map((_, index) => (
            <span key={index} className="block">
              {index + 1}
            </span>
          ))}
        </pre>
        <pre className="overflow-visible p-3">
          <code dangerouslySetInnerHTML={{ __html: highlighted }} />
        </pre>
      </div>
    </div>
  )
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}
```

- [ ] **Step 4: Implement Markdown and document renderers**

Create `apps/web/src/components/preview/markdown-file-preview.tsx`:

```tsx
import { useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"
import { Button } from "@/components/ui/button"
import { CodeFilePreview } from "./code-file-preview"

export function MarkdownFilePreview({ content, truncated }: { content: string; truncated?: boolean }) {
  const [mode, setMode] = useState<"preview" | "source">("preview")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Button type="button" size="sm" variant={mode === "preview" ? "secondary" : "ghost"} onClick={() => setMode("preview")}>
          预览
        </Button>
        <Button type="button" size="sm" variant={mode === "source" ? "secondary" : "ghost"} onClick={() => setMode("source")}>
          源码
        </Button>
      </div>
      {mode === "source" ? (
        <CodeFilePreview content={content} language="markdown" truncated={truncated} />
      ) : (
        <div className="prose prose-invert min-h-0 max-w-none flex-1 overflow-auto p-4 text-sm">
          {truncated ? <p>文件已截断，以下预览不是完整内容。</p> : null}
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )
}
```

Create `apps/web/src/components/preview/document-file-preview.tsx`:

```tsx
import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"
import { CodeFilePreview } from "./code-file-preview"

export function DocumentFilePreview({ preview }: { preview: WorkspaceFilePreview }) {
  const body = preview.preview
  if (body.type === "pdf") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b px-3 py-2 text-xs">
          <span>{preview.path}</span>
          <Button asChild type="button" size="sm" variant="outline">
            <a href={body.url} target="_blank" rel="noreferrer">
              <ExternalLink data-icon="inline-start" />
              打开
            </a>
          </Button>
        </div>
        <iframe title={preview.name} src={body.url} className="min-h-0 flex-1 bg-background" />
      </div>
    )
  }
  if (body.type === "image") {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
        <img src={body.url} alt={preview.name} className="max-h-full max-w-full object-contain" />
      </div>
    )
  }
  if (body.type === "spreadsheet") {
    const sheet = body.sheets.find((item) => item.name === body.activeSheet) ?? body.sheets[0]
    return (
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {sheet?.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="border px-2 py-1 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {sheet?.truncated ? <p className="mt-2 text-xs text-muted-foreground">表格已截断。</p> : null}
      </div>
    )
  }
  if (body.type === "document") {
    return <CodeFilePreview content={body.content} language="plaintext" truncated={body.truncated} />
  }
  if (body.type === "unsupported") {
    return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">{body.message}</div>
  }
  return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">当前格式暂不支持预览。</div>
}
```

- [ ] **Step 5: Implement preview dispatcher**

Create `apps/web/src/components/preview/workspace-file-preview.tsx`:

```tsx
import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { CodeFilePreview } from "./code-file-preview"
import { DocumentFilePreview } from "./document-file-preview"
import { MarkdownFilePreview } from "./markdown-file-preview"

export interface OpenedPreviewFile {
  path: string
  status: "loading" | "ready" | "failed"
  preview?: WorkspaceFilePreviewData
  error?: string
}

export function WorkspaceFilePreview({ file }: { file: OpenedPreviewFile }) {
  if (file.status === "loading") {
    return <div className="p-3 text-sm text-muted-foreground">正在加载文件预览...</div>
  }
  if (file.status === "failed") {
    return <div className="m-3 rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">{file.error}</div>
  }
  if (!file.preview) {
    return <div className="p-3 text-sm text-muted-foreground">文件预览不存在</div>
  }

  const body = file.preview.preview
  if (body.type === "code" || body.type === "text") {
    return <CodeFilePreview content={body.content} language={file.preview.language} truncated={file.preview.truncated} />
  }
  if (body.type === "markdown") {
    return <MarkdownFilePreview content={body.content} truncated={file.preview.truncated} />
  }
  return <DocumentFilePreview preview={file.preview} />
}
```

- [ ] **Step 6: Delegate file tabs from RuntimePreviewPanel**

In `apps/web/src/components/preview/runtime-preview-panel.tsx`, remove the local `FilePreview` implementation and import:

```ts
import { WorkspaceFilePreview, type OpenedPreviewFile } from "./workspace-file-preview"
```

Keep exporting `OpenedPreviewFile` for existing imports:

```ts
export type { OpenedPreviewFile } from "./workspace-file-preview"
```

Replace:

```tsx
        <FilePreview file={activeFile} />
```

with:

```tsx
        <WorkspaceFilePreview file={activeFile} />
```

- [ ] **Step 7: Run Web preview tests and typecheck**

Run:

```bash
pnpm --dir apps/web test -- src/components/preview/workspace-file-preview.test.tsx src/components/preview/runtime-preview-panel.test.tsx src/components/files/workspace-files-panel.test.tsx
pnpm --dir apps/web typecheck
```

Expected: all listed tests PASS and typecheck exits 0.

- [ ] **Step 8: Commit Tasks 3 and 4 if not already committed**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/components/files/workspace-files-panel.tsx apps/web/src/pages/project-workspace-page.tsx apps/web/src/components/files/workspace-files-panel.test.tsx apps/web/src/components/preview/runtime-preview-panel.tsx apps/web/src/components/preview/runtime-preview-panel.test.tsx apps/web/src/components/preview/workspace-file-preview.tsx apps/web/src/components/preview/workspace-file-preview.test.tsx apps/web/src/components/preview/code-file-preview.tsx apps/web/src/components/preview/markdown-file-preview.tsx apps/web/src/components/preview/document-file-preview.tsx
git commit -m "feat: render workspace file previews"
```

---

## Task 5: XLSX and DOCX Preview

**Files:**
- Modify: `apps/agent-dialog/package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `apps/agent-dialog/src/workspace/workspace-file-preview.ts`
- Test: `apps/agent-dialog/tests/workspace-file-preview.test.ts`

- [ ] **Step 1: Install parser dependencies**

Run:

```bash
pnpm --dir apps/agent-dialog add xlsx mammoth
```

Expected: `apps/agent-dialog/package.json` and `pnpm-lock.yaml` change.

- [ ] **Step 2: Add failing XLSX/DOCX tests**

Append to `apps/agent-dialog/tests/workspace-file-preview.test.ts`:

```ts
  it("previews xlsx workbooks with bounded rows and columns", async () => {
    const XLSX = await import("xlsx");
    const workspace = makeWorkspace();
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["name", "score"],
      ["Alice", "9"],
      ["Bob", "8"]
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Scores");
    XLSX.writeFile(workbook, join(workspace, "scores.xlsx"));

    const preview = await previewWorkspaceFile({
      workspacePath: workspace,
      path: "scores.xlsx",
      spreadsheetLimits: { maxRows: 2, maxColumns: 2 }
    });

    expect(preview).toMatchObject({
      kind: "spreadsheet",
      preview: {
        type: "spreadsheet",
        activeSheet: "Scores",
        sheets: [
          {
            name: "Scores",
            rows: [
              ["name", "score"],
              ["Alice", "9"]
            ],
            truncated: true
          }
        ]
      }
    });
  });

  it("previews docx documents as text", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "notes.docx"), Buffer.from("not a real docx"));

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "notes.docx" });

    expect(preview).toMatchObject({
      kind: "document",
      preview: {
        type: "unsupported",
        reason: "parse_failed"
      }
    });
  });
```

This test uses an invalid DOCX first so the parser failure path is covered without adding a binary fixture. Add a real DOCX fixture in a later refinement only if the repository accepts binary test fixtures.

- [ ] **Step 3: Run tests to verify XLSX fails before implementation**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-file-preview.test.ts
```

Expected: FAIL because `.xlsx` currently returns unsupported preview.

- [ ] **Step 4: Convert preview function to async and implement XLSX/DOCX branches**

In `apps/agent-dialog/src/workspace/workspace-file-preview.ts`, add imports:

```ts
import mammoth from "mammoth";
import * as XLSX from "xlsx";
```

Change the exported preview function signature:

```ts
export async function previewWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  rawUrl?: string;
  maxTextBytes?: number;
  spreadsheetLimits?: { maxRows?: number; maxColumns?: number };
}): Promise<WorkspaceFilePreview> {
```

Update existing tests in `apps/agent-dialog/tests/workspace-file-preview.test.ts` so every call uses `await previewWorkspaceFile(...)`, and make the affected `it(...)` callbacks `async`.

Update the preview route in `apps/agent-dialog/src/routes/session-routes.ts`:

```ts
      return await previewWorkspaceFile({
        workspacePath: process.view.workspacePath,
        path: query.path,
        rawUrl
      });
```

Add after CSV branch:

```ts
  if (detected.kind === "spreadsheet" && detected.extension === ".xlsx") {
    const maxRows = input.spreadsheetLimits?.maxRows ?? DEFAULT_MAX_ROWS;
    const maxColumns = input.spreadsheetLimits?.maxColumns ?? DEFAULT_MAX_COLUMNS;
    try {
      const workbook = XLSX.readFile(resolved.target, { cellDates: false });
      const sheets = workbook.SheetNames.map((name) => {
        const values = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets[name], {
          header: 1,
          raw: false,
          blankrows: false
        });
        const rows = values.slice(0, maxRows).map((row) => row.slice(0, maxColumns).map((cell) => String(cell ?? "")));
        return {
          name,
          rows,
          rowCount: values.length,
          columnCount: Math.max(0, ...values.map((row) => row.length)),
          truncated: values.length > rows.length || values.some((row) => row.length > maxColumns)
        };
      });
      return {
        ...base,
        truncated: sheets.some((sheet) => sheet.truncated),
        preview: {
          type: "spreadsheet",
          sheets,
          activeSheet: sheets[0]?.name ?? detected.name,
          maxRows,
          maxColumns
        }
      };
    } catch {
      return {
        ...base,
        truncated: false,
        preview: unsupportedPreview("parse_failed")
      };
    }
  }

  if (detected.kind === "document" && detected.extension === ".docx") {
    const maxChars = 200 * 1024;
    try {
      const result = await mammoth.extractRawText({ path: resolved.target });
      const extracted = result.value;
      const content = extracted.slice(0, maxChars);
      return {
        ...base,
        truncated: extracted.length > maxChars,
        preview: {
          type: "document",
          content,
          format: "docx",
          truncated: extracted.length > maxChars,
          maxChars
        }
      };
    } catch {
      return {
        ...base,
        truncated: false,
        preview: unsupportedPreview("parse_failed")
      };
    }
  }
```

- [ ] **Step 5: Run parser tests and typecheck**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/workspace-file-preview.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: preview tests PASS and typecheck exits 0.

- [ ] **Step 6: Commit Task 5**

```bash
git add apps/agent-dialog/package.json pnpm-lock.yaml apps/agent-dialog/src/workspace/workspace-file-preview.ts apps/agent-dialog/tests/workspace-file-preview.test.ts
git commit -m "feat: preview workspace office documents"
```

---

## Task 6: Protocol Docs, Full Verification, and Final Commit

**Files:**
- Create: `docs/protocols/workspace-file-preview.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/modules/agent-dialog/README.md`
- Modify: `docs/modules/web/README.md`
- Modify: `README.md`

- [ ] **Step 1: Add protocol document**

Create `docs/protocols/workspace-file-preview.md`:

```md
# Workspace File Preview 协议

日期：2026-05-12
状态：当前事实

## 作用

Workspace File Preview 协议定义 Web 如何通过 agent-dialog 读取 workspace 文件的轻量只读预览。该协议只负责浏览器内预览，不负责文件编辑、git 操作或 runtime app 端口预览。

## API

### `GET /v1/sessions/:sessionId/workspace/files/preview`

Query:

| 字段 | 含义 |
|---|---|
| `path` | workspace 相对路径 |

响应 `kind` 允许值：

| 值 | 含义 |
|---|---|
| `code` | 源码或配置文件 |
| `markdown` | Markdown 文件 |
| `text` | 普通文本 |
| `image` | 图片 |
| `pdf` | PDF |
| `spreadsheet` | CSV 或 XLSX 表格摘要 |
| `document` | DOCX 正文摘要 |
| `binary` | 二进制，不直接预览 |
| `unsupported` | 已识别但第一版不支持 |

### `GET /v1/sessions/:sessionId/workspace/files/raw`

用于 PDF 和图片内嵌预览。只允许可观测 workspace 路径，默认返回 `Content-Disposition: inline`。

## 安全边界

- Web 只能传 workspace 相对路径。
- agent-dialog 必须使用 `resolveWorkspacePath` 防止越界。
- `.git`、`.agent-state`、`node_modules` 和构建产物不允许预览。
- raw 文件有大小限制，超限返回错误。
- 不支持格式必须返回明确 reason，不返回乱码。
```

- [ ] **Step 2: Register docs**

In `docs/protocols/README.md`, add `workspace-file-preview.md` to the protocol list.

In `docs/modules/agent-dialog/README.md`, add workspace file preview/raw to responsibilities.

In `docs/modules/web/README.md`, add code/Markdown/document preview to responsibilities and tech stack note if needed.

In `README.md`, add:

```md
- `docs/superpowers/plans/2026-05-12-workspace-file-preview-optimization-plan.md`：workspace 文件预览优化实施计划，按 agent-dialog preview/raw 协议、Web 文件 tab 渲染和文档预览分阶段推进。
- `docs/protocols/workspace-file-preview.md`：Workspace File Preview 协议，记录文件类型、preview/raw API、资源限制和安全边界。
```

- [ ] **Step 3: Run full verification**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
git diff --check
```

Expected: all commands exit 0.

- [ ] **Step 4: Manual smoke**

Start services with the repo scripts:

```bash
./scripts/dev/start-agent-dialog.sh
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
./scripts/dev/start-web.sh
```

Open `http://127.0.0.1:5173`, enter a project workspace, and ask the agent to create:

```text
创建 src/Main.java、README.md、data.csv，并在 README.md 里写一个 Java 代码块
```

Verify:

- `src/Main.java` shows language `java`, line number `1`, and highlighted code.
- `README.md` opens in Markdown preview and can switch to source.
- `data.csv` shows a table.
- Runtime preview tab still works or still shows its configured empty state.

- [ ] **Step 5: Commit Task 6**

```bash
git add README.md docs/protocols/README.md docs/protocols/workspace-file-preview.md docs/modules/agent-dialog/README.md docs/modules/web/README.md
git commit -m "docs: document workspace file preview protocol"
```

---

## Final Verification Checklist

- [ ] `pnpm --dir apps/agent-dialog test` exits 0.
- [ ] `pnpm --dir apps/agent-dialog typecheck` exits 0.
- [ ] `pnpm --dir apps/web test` exits 0.
- [ ] `pnpm --dir apps/web typecheck` exits 0.
- [ ] `git diff --check` exits 0.
- [ ] Manual smoke covers Java, Markdown, CSV, unsupported file, and runtime preview regression.

## Spec Coverage Self-Review

- Code preview with Java language, line numbers, copy, and truncation: Task 4.
- Markdown preview/source toggle: Task 4.
- PDF and image raw preview endpoint: Task 2 and Task 4.
- CSV preview: Task 1 and Task 4.
- XLSX and DOCX preview: Task 5.
- Unknown binary without乱码: Task 1 and Task 4.
- Existing runtime preview tab preserved: Task 4 tests and Task 6 smoke.
- Protocol and module docs updated: Task 6.
