const HARD_IGNORED_SEGMENTS = new Set([
  ".git",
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

export function isWorkspaceObservablePath(
  path: string,
  options: { includeHidden?: boolean; includeAgentState?: boolean } = {}
): boolean {
  const normalized = normalizeWorkspaceRelativePath(path);
  if (normalized.length === 0 || normalized.includes("\u0000")) {
    return false;
  }
  const segments = normalized.split("/").filter(Boolean);
  if (segments.includes("..")) {
    return false;
  }
  if (segments.some((segment) => HARD_IGNORED_SEGMENTS.has(segment))) {
    return false;
  }
  if (segments[0] === ".agent-state" && !options.includeAgentState) {
    return false;
  }
  if (!options.includeHidden && segments.some((segment) => segment.startsWith("."))) {
    return false;
  }
  return true;
}
