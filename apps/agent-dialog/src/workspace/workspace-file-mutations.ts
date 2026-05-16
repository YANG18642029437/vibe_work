import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";

export const MAX_WORKSPACE_TEXT_WRITE_BYTES = 512 * 1024;
const WEB_PROTECTED_WORKSPACE_ROOTS = new Set([".agent-state", ".skills"]);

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
  if (statSync(resolved.target).isDirectory()) {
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
  if (!existsSync(parent) || !statSync(parent).isDirectory()) {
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
  const parent = dirname(to.target);
  if (!existsSync(parent) || !statSync(parent).isDirectory()) {
    throw new Error("PARENT_DIRECTORY_NOT_FOUND");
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

export function saveWorkspaceUpload(input: {
  workspacePath: string;
  directory?: string;
  fileName: string;
  bytes: Buffer;
  overwrite?: boolean;
  includeHidden?: boolean;
}): WorkspaceMutationResult {
  const safeName = sanitizeWorkspaceUploadFileName(input.fileName);
  const targetPath = input.directory ? join(input.directory, safeName).replaceAll("\\", "/") : safeName;
  const resolved = resolveMutableWorkspacePath(input.workspacePath, targetPath, input.includeHidden);
  const parent = dirname(resolved.target);
  if (!existsSync(parent) || !statSync(parent).isDirectory()) {
    throw new Error("PARENT_DIRECTORY_NOT_FOUND");
  }
  if (existsSync(resolved.target) && !input.overwrite) {
    throw new Error("WORKSPACE_FILE_EXISTS");
  }
  writeFileSync(resolved.target, input.bytes);
  return mutationResult(resolved.relativePath, resolved.target);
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
  if (isWebProtectedWorkspacePath(resolved.relativePath)) {
    throw new Error("WORKSPACE_WEB_MUTATION_FORBIDDEN");
  }
  return resolved;
}

export function isWebProtectedWorkspacePath(path: string): boolean {
  const firstSegment = path.replaceAll("\\", "/").replace(/^\/+/, "").split("/").filter(Boolean)[0];
  return firstSegment ? WEB_PROTECTED_WORKSPACE_ROOTS.has(firstSegment) : false;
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

function sanitizeWorkspaceUploadFileName(fileName: string): string {
  const safe = fileName.split(/[\\/]/).filter(Boolean).at(-1)?.replace(/[^\w.\-@() ]+/g, "-").trim();
  return safe && safe.length > 0 ? safe : `upload-${Date.now()}`;
}
