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

export function listWorkspaceFiles(input: {
  workspacePath: string;
  maxDepth?: number;
  maxEntries?: number;
  includeHidden?: boolean;
}): WorkspaceFileList {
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

  const directories: Array<{ absolute: string; depth: number }> = [{ absolute: root, depth: 0 }];
  for (let directoryIndex = 0; directoryIndex < directories.length && entries.length < maxEntries; directoryIndex += 1) {
    const current = directories[directoryIndex];
    const childDepth = current.depth + 1;
    if (childDepth > maxDepth) {
      continue;
    }

    const children = readdirSync(current.absolute, { withFileTypes: true }).sort((left, right) =>
      compareWorkspaceChildEntries({
        root,
        current: current.absolute,
        leftName: left.name,
        rightName: right.name
      })
    );

    for (const child of children) {
      const absolute = join(current.absolute, child.name);
      const rel = relative(root, absolute).split(sep).join("/");
      if (
        !isWorkspaceObservablePath(rel, {
          includeHidden: input.includeHidden,
          includeAgentState: input.includeHidden
        })
      ) {
        continue;
      }
      const stat = statSync(absolute);
      entries.push({
        path: rel,
        name: basename(absolute),
        type: child.isDirectory() ? "directory" : "file",
        sizeBytes: child.isDirectory() ? 0 : stat.size,
        modifiedAt: stat.mtime.toISOString(),
        depth: childDepth
      });

      if (child.isDirectory() && childDepth < maxDepth) {
        directories.push({ absolute, depth: childDepth });
      }
      if (entries.length >= maxEntries) {
        break;
      }
    }
  }

  return {
    workspacePath: root,
    entries,
    refreshedAt: new Date().toISOString()
  };
}

function compareWorkspaceFileEntries(left: WorkspaceFileEntry, right: WorkspaceFileEntry): number {
  const leftHidden = isHiddenWorkspacePath(left.path);
  const rightHidden = isHiddenWorkspacePath(right.path);
  if (leftHidden !== rightHidden) {
    return leftHidden ? 1 : -1;
  }
  return left.path.localeCompare(right.path);
}

function compareWorkspaceChildEntries(input: {
  root: string;
  current: string;
  leftName: string;
  rightName: string;
}): number {
  const leftPath = relative(input.root, join(input.current, input.leftName)).split(sep).join("/");
  const rightPath = relative(input.root, join(input.current, input.rightName)).split(sep).join("/");
  const leftHidden = isHiddenWorkspacePath(leftPath);
  const rightHidden = isHiddenWorkspacePath(rightPath);
  if (leftHidden !== rightHidden) {
    return leftHidden ? 1 : -1;
  }
  return leftPath.localeCompare(rightPath);
}

function isHiddenWorkspacePath(path: string): boolean {
  return path.split("/").some((segment) => segment.startsWith("."));
}

export function readWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  maxBytes?: number;
  includeHidden?: boolean;
}): WorkspaceFileRead {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (
    !isWorkspaceObservablePath(resolved.relativePath, {
      includeHidden: input.includeHidden,
      includeAgentState: input.includeHidden
    })
  ) {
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

export function readWorkspaceRawFile(input: { workspacePath: string; path: string; includeHidden?: boolean }): WorkspaceRawFile {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (
    !isWorkspaceObservablePath(resolved.relativePath, {
      includeHidden: input.includeHidden,
      includeAgentState: input.includeHidden
    })
  ) {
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
