import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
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
  encoding: "utf-8";
  truncated: boolean;
  sizeBytes: number;
}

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
  return {
    path: resolved.relativePath,
    content: file.subarray(0, maxBytes).toString("utf8"),
    encoding: "utf-8",
    truncated,
    sizeBytes: file.length
  };
}
