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
