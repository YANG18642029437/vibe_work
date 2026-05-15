import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";

const execFileAsync = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 3000;

export type WorkspaceGitFileStatus =
  | "modified"
  | "added"
  | "deleted"
  | "renamed"
  | "copied"
  | "untracked"
  | "unknown";

export interface WorkspaceGitStatusFile {
  path: string;
  status: WorkspaceGitFileStatus;
  staged: boolean;
  unstaged: boolean;
}

export interface WorkspaceGitStatus {
  workspacePath: string;
  git: {
    available: boolean;
    isRepo: boolean;
    branch: string | null;
    head: string | null;
    clean: boolean;
  };
  files: WorkspaceGitStatusFile[];
  refreshedAt: string;
}

export async function getWorkspaceGitStatus(input: { workspacePath: string; timeoutMs?: number }): Promise<WorkspaceGitStatus> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const refreshedAt = new Date().toISOString();

  try {
    await execGit(root, ["rev-parse", "--is-inside-work-tree"], timeoutMs);
  } catch (error) {
    if (isCommandMissing(error)) {
      return emptyStatus(root, refreshedAt, false, false);
    }
    return emptyStatus(root, refreshedAt, true, false);
  }

  const [branch, head, porcelain] = await Promise.all([
    execGit(root, ["rev-parse", "--abbrev-ref", "HEAD"], timeoutMs)
      .then((value) => value.trim())
      .catch(() => null),
    execGit(root, ["rev-parse", "--short", "HEAD"], timeoutMs)
      .then((value) => value.trim())
      .catch(() => null),
    execGit(root, ["status", "--porcelain=v1", "-z"], timeoutMs)
  ]);
  const files = parseGitStatusPorcelain(porcelain);
  return {
    workspacePath: root,
    git: {
      available: true,
      isRepo: true,
      branch,
      head,
      clean: files.length === 0
    },
    files,
    refreshedAt
  };
}

export function parseGitStatusPorcelain(output: string): WorkspaceGitStatusFile[] {
  return output
    .split("\u0000")
    .filter(Boolean)
    .map((entry) => {
      const indexStatus = entry[0] ?? " ";
      const workTreeStatus = entry[1] ?? " ";
      const rawPath = entry.slice(3);
      const path = rawPath.includes(" -> ") ? rawPath.split(" -> ").at(-1)! : rawPath;
      return {
        path,
        status: mapGitStatus(indexStatus, workTreeStatus),
        staged: indexStatus !== " " && indexStatus !== "?",
        unstaged: workTreeStatus !== " " || indexStatus === "?"
      };
    })
    .filter((file) => isWorkspaceObservablePath(file.path, { includeHidden: true }));
}

async function execGit(cwd: string, args: string[], timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, timeout: timeoutMs });
  return stdout;
}

function emptyStatus(workspacePath: string, refreshedAt: string, available: boolean, isRepo: boolean): WorkspaceGitStatus {
  return {
    workspacePath,
    git: {
      available,
      isRepo,
      branch: null,
      head: null,
      clean: true
    },
    files: [],
    refreshedAt
  };
}

function mapGitStatus(indexStatus: string, workTreeStatus: string): WorkspaceGitFileStatus {
  const code = indexStatus === " " ? workTreeStatus : indexStatus;
  if (indexStatus === "?" && workTreeStatus === "?") return "untracked";
  if (code === "M") return "modified";
  if (code === "A") return "added";
  if (code === "D") return "deleted";
  if (code === "R") return "renamed";
  if (code === "C") return "copied";
  return "unknown";
}

function isCommandMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT";
}
