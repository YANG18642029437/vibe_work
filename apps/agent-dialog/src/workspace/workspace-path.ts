import { relative, resolve, sep } from "node:path";

const HIDDEN_SEGMENTS = new Set([".git", "node_modules", ".agent-state"]);

export interface ResolvedWorkspacePath {
  workspaceRoot: string;
  target: string;
  relativePath: string;
}

export function resolveWorkspacePath(workspacePath: string, requestedPath = ""): ResolvedWorkspacePath {
  if (requestedPath.includes("\0") || /^[a-zA-Z]:/.test(requestedPath)) {
    throw new Error("INVALID_FILE_PATH");
  }
  if (requestedPath.startsWith("/") || requestedPath.startsWith("\\")) {
    throw new Error("INVALID_FILE_PATH");
  }

  const workspaceRoot = resolve(workspacePath);
  const target = resolve(workspaceRoot, requestedPath);
  const rel = relative(workspaceRoot, target);
  if (rel.startsWith("..") || rel === ".." || rel.includes(`..${sep}`)) {
    throw new Error("INVALID_FILE_PATH");
  }
  return {
    workspaceRoot,
    target,
    relativePath: rel === "" ? "" : rel.split(sep).join("/")
  };
}

export function isHiddenWorkspacePath(relativePath: string): boolean {
  if (!relativePath) {
    return false;
  }
  return relativePath.split("/").some((part) => HIDDEN_SEGMENTS.has(part));
}
