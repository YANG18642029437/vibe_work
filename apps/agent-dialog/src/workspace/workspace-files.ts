import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, relative, sep } from "node:path";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";

const DEFAULT_MAX_DEPTH = 8;
const DEFAULT_MAX_ENTRIES = 1000;
const DEFAULT_MAX_BYTES = 256 * 1024;

export interface WorkspaceFileEntry {
  path: string;
  name: string;
  type: "file" | "directory";
  sizeBytes: number;
  modifiedAt: string;
  depth: number;
}

export interface WorkspaceFileList {
  workspacePath: string;
  entries: WorkspaceFileEntry[];
  refreshedAt: string;
}

export interface WorkspaceFileRead {
  path: string;
  content: string;
  encoding: "utf-8" | "binary";
  truncated: boolean;
  sizeBytes: number;
  mimeType: string;
  isBinary: boolean;
}

export interface WorkspaceRawFile {
  path: string;
  name: string;
  mimeType: string;
  content: Buffer;
  sizeBytes: number;
  inline: boolean;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".json": "application/json",
  ".xml": "application/xml",
  ".html": "text/html",
  ".js": "text/javascript",
  ".ts": "text/typescript",
  ".tsx": "text/typescript",
  ".jsx": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

const FORCE_BINARY_EXTENSIONS = new Set<string>([
  ".pdf",
  ".xlsx",
  ".xls",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".zip",
  ".gz",
  ".tar",
  ".7z",
  ".rar",
  ".bin"
]);

export function listWorkspaceFiles(input: { workspacePath: string; maxDepth?: number; maxEntries?: number }): WorkspaceFileList {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const entries: WorkspaceFileEntry[] = [];
  const maxDepth = input.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxEntries = input.maxEntries ?? DEFAULT_MAX_ENTRIES;
  if (!existsSync(root)) {
    return {
      workspacePath: root,
      entries,
      refreshedAt: new Date().toISOString()
    };
  }

  function walk(current: string, depth: number): void {
    if (depth > maxDepth || entries.length >= maxEntries) {
      return;
    }
    for (const child of readdirSync(current, { withFileTypes: true })) {
      const absolute = join(current, child.name);
      const rel = relative(root, absolute).split(sep).join("/");
      if (!isWorkspaceObservablePath(rel)) {
        continue;
      }
      const stat = statSync(absolute);
      entries.push({
        path: rel,
        name: basename(absolute),
        type: child.isDirectory() ? "directory" : "file",
        sizeBytes: child.isDirectory() ? 0 : stat.size,
        modifiedAt: stat.mtime.toISOString(),
        depth
      });

      if (child.isDirectory()) {
        walk(absolute, depth + 1);
      }
      if (entries.length >= maxEntries) {
        return;
      }
    }
  }

  walk(root, 1);
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return {
    workspacePath: root,
    entries,
    refreshedAt: new Date().toISOString()
  };
}

export function readWorkspaceFile(input: { workspacePath: string; path: string; maxBytes?: number }): WorkspaceFileRead {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (!isWorkspaceObservablePath(resolved.relativePath)) {
    throw new Error("INVALID_FILE_PATH");
  }
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_BYTES;
  const file = readFileSync(resolved.target);
  const truncated = file.length > maxBytes;
  const mimeType = detectMimeType(resolved.relativePath);
  const isBinary = shouldTreatAsBinary(resolved.relativePath, file);
  if (isBinary) {
    return {
      path: resolved.relativePath,
      content: "",
      encoding: "binary",
      truncated,
      sizeBytes: file.length,
      mimeType,
      isBinary: true
    };
  }

  return {
    path: resolved.relativePath,
    content: file.subarray(0, maxBytes).toString("utf8"),
    encoding: "utf-8",
    truncated,
    sizeBytes: file.length,
    mimeType,
    isBinary: false
  };
}

export function readWorkspaceRawFile(input: { workspacePath: string; path: string }): WorkspaceRawFile {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (!isWorkspaceObservablePath(resolved.relativePath)) {
    throw new Error("INVALID_FILE_PATH");
  }
  const content = readFileSync(resolved.target);
  const mimeType = detectMimeType(resolved.relativePath);
  return {
    path: resolved.relativePath,
    name: basename(resolved.relativePath),
    mimeType,
    content,
    sizeBytes: content.length,
    inline: supportsInlinePreview(mimeType)
  };
}

function detectMimeType(path: string): string {
  const extension = extname(path).toLowerCase();
  return MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
}

function supportsInlinePreview(mimeType: string): boolean {
  return mimeType === "application/pdf" || mimeType.startsWith("image/") || mimeType.startsWith("text/");
}

function shouldTreatAsBinary(path: string, bytes: Buffer): boolean {
  const extension = extname(path).toLowerCase();
  if (FORCE_BINARY_EXTENSIONS.has(extension)) {
    return true;
  }
  return containsBinaryOctet(bytes);
}

function containsBinaryOctet(bytes: Buffer): boolean {
  const sampleSize = Math.min(bytes.length, 1024);
  let controlCount = 0;
  for (let index = 0; index < sampleSize; index += 1) {
    const value = bytes[index];
    if (value === 0) {
      return true;
    }
    const isControl = value < 9 || (value > 13 && value < 32);
    if (isControl) {
      controlCount += 1;
    }
  }
  return sampleSize > 0 && controlCount / sampleSize > 0.1;
}
