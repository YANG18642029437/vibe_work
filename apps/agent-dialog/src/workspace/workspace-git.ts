import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { getWorkspaceGitStatus, type WorkspaceGitStatus } from "./workspace-git-status";
import { resolveWorkspacePath } from "./workspace-path";

const execFileAsync = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 3000;
const MAX_DIFF_BYTES = 256 * 1024;
const MANAGED_IGNORE_RULES = [".agent-state/", "node_modules/", "dist/", "build/", ".DS_Store"];
const MANAGED_IGNORE_BLOCK = ["# vibe_work managed", ...MANAGED_IGNORE_RULES, "# vibe_work managed end"].join("\n");

export interface WorkspaceGitDiff {
  path: string;
  status: "unknown";
  diff: string;
  truncated: boolean;
  maxBytes: number;
}

export interface WorkspaceGitLog {
  commits: Array<{
    hash: string;
    authorName: string;
    authorEmail: string;
    committedAt: string;
    message: string;
  }>;
}

export interface WorkspaceGitCommitDiff {
  hash: string;
  files: Array<{
    path: string;
    status: string;
  }>;
  diff: string;
  truncated: boolean;
  maxBytes: number;
}

export async function ensureWorkspaceGitRepository(input: {
  workspacePath: string;
  timeoutMs?: number;
}): Promise<WorkspaceGitStatus> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const status = await getWorkspaceGitStatus({ workspacePath: root, timeoutMs });
  if (!status.git.isRepo) {
    await execGit(root, ["init", "-b", "main"], timeoutMs).catch(async () => {
      await execGit(root, ["init"], timeoutMs);
      await execGit(root, ["branch", "-M", "main"], timeoutMs).catch(() => undefined);
    });
  }
  await ensureGitignore(root);
  return getWorkspaceGitStatus({ workspacePath: root, timeoutMs });
}

export async function getWorkspaceGitDiff(input: {
  workspacePath: string;
  path: string;
  timeoutMs?: number;
  maxBytes?: number;
}): Promise<WorkspaceGitDiff> {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  const maxBytes = input.maxBytes ?? MAX_DIFF_BYTES;
  const { stdout } = await execFileAsync("git", ["diff", "--", input.path], {
    cwd: resolved.workspaceRoot,
    timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxBuffer: maxBytes + 4096
  });
  const diff = stdout.length > maxBytes ? stdout.slice(0, maxBytes) : stdout;
  return {
    path: input.path,
    status: "unknown",
    diff,
    truncated: stdout.length > maxBytes,
    maxBytes
  };
}

export async function getWorkspaceGitLog(input: {
  workspacePath: string;
  limit?: number;
  timeoutMs?: number;
}): Promise<WorkspaceGitLog> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
  const format = "%h%x1f%an%x1f%ae%x1f%aI%x1f%s";
  const result = await execFileAsync("git", ["log", `-${limit}`, `--pretty=format:${format}`], {
    cwd: root,
    timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }).catch(() => ({ stdout: "" }));
  return {
    commits: result.stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [hash, authorName, authorEmail, committedAt, message] = line.split("\u001f");
        return { hash, authorName, authorEmail, committedAt, message };
      })
  };
}

export async function getWorkspaceGitCommitDiff(input: {
  workspacePath: string;
  hash: string;
  timeoutMs?: number;
  maxBytes?: number;
}): Promise<WorkspaceGitCommitDiff> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const hash = normalizeCommitHash(input.hash);
  const maxBytes = input.maxBytes ?? MAX_DIFF_BYTES;
  const [nameStatus, patch] = await Promise.all([
    execFileAsync("git", ["show", "--format=", "--name-status", hash], {
      cwd: root,
      timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS
    }).catch(() => ({ stdout: "" })),
    execFileAsync("git", ["show", "--format=", "--patch", "--find-renames", hash], {
      cwd: root,
      timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxBuffer: maxBytes + 4096
    })
  ]);
  const diff = patch.stdout.length > maxBytes ? patch.stdout.slice(0, maxBytes) : patch.stdout;
  return {
    hash,
    files: nameStatus.stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [status, path, renamedPath] = line.split(/\t+/);
        return { status, path: renamedPath ?? path };
      }),
    diff,
    truncated: patch.stdout.length > maxBytes,
    maxBytes
  };
}

export async function writeGitRemoteState(input: {
  workspacePath: string;
  remoteName: string;
  remoteUrl: string;
  credentialRef?: string | null;
  credentialType?: string | null;
  secretInjected: boolean;
}) {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const stateRoot = join(root, ".agent-state");
  await mkdir(stateRoot, { recursive: true });
  await writeFile(
    join(stateRoot, "git-remote.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        remoteName: input.remoteName,
        remoteUrl: input.remoteUrl,
        credentialRef: input.credentialRef ?? null,
        credentialType: input.credentialType ?? "none",
        secretInjected: input.secretInjected,
        injectedAt: new Date().toISOString()
      },
      null,
      2
    ),
    "utf8"
  );
}

async function ensureGitignore(root: string) {
  const file = join(root, ".gitignore");
  const current = await readFile(file, "utf8").catch(() => "");
  const lines = current.split(/\r?\n/);
  const missing = MANAGED_IGNORE_RULES.filter((rule) => !lines.includes(rule));
  if (missing.length === 0) {
    return;
  }
  const prefix = current.endsWith("\n") || current.length === 0 ? "" : "\n";
  await writeFile(file, `${current}${prefix}${MANAGED_IGNORE_BLOCK}\n`, "utf8");
}

async function execGit(cwd: string, args: string[], timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, timeout: timeoutMs });
  return stdout;
}

function normalizeCommitHash(hash: string) {
  if (!/^[0-9a-fA-F]{4,40}$/.test(hash)) {
    throw new Error("INVALID_GIT_COMMIT_HASH");
  }
  return hash;
}
