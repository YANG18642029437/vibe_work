import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { resolveWorkspacePath } from "./workspace-path";
import type { WorkspaceGitFileStatus, WorkspaceGitStatusFile } from "./workspace-git-status";

const OBSERVATION_FILE_NAME = "workspace-observation.json";
const DEFAULT_MAX_CHANGES = 50;
const DEFAULT_MAX_DEPTH = 8;
const DEFAULT_MAX_ENTRIES = 2000;

export type WorkspaceChangeType = "created" | "updated" | "deleted";
export type WorkspaceChangeSource = "provider" | "observer" | "git_status";

export interface WorkspaceChangedFile {
  path: string;
  changeType: WorkspaceChangeType;
  source: WorkspaceChangeSource;
  gitStatus?: WorkspaceGitFileStatus;
  sizeBytes?: number;
  modifiedAt?: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface WorkspaceChangesList {
  workspacePath: string;
  changes: WorkspaceChangedFile[];
  refreshedAt: string;
}

interface WorkspaceSnapshotEntry {
  path: string;
  sizeBytes: number;
  modifiedAtMs: number;
}

interface PersistedWorkspaceObservation {
  version: 1;
  workspacePath: string;
  changes: WorkspaceChangedFile[];
  lastSnapshotAt?: string;
}

export class WorkspaceObservationStore {
  private readonly workspaceRoot: string;
  private readonly stateFile: string;
  private readonly maxChanges: number;
  private changes: WorkspaceChangedFile[];
  private snapshot: Map<string, WorkspaceSnapshotEntry> | null = null;

  constructor(private readonly options: { workspacePath: string; stateRoot: string; maxChanges?: number }) {
    this.workspaceRoot = resolveWorkspacePath(options.workspacePath).workspaceRoot;
    this.stateFile = join(options.stateRoot, OBSERVATION_FILE_NAME);
    this.maxChanges = options.maxChanges ?? DEFAULT_MAX_CHANGES;
    this.changes = this.loadPersistedChanges();
  }

  listChanges(): WorkspaceChangesList {
    return {
      workspacePath: this.workspaceRoot,
      changes: this.changes,
      refreshedAt: new Date().toISOString()
    };
  }

  recordFileChange(input: Omit<WorkspaceChangedFile, "firstSeenAt" | "lastSeenAt">): WorkspaceChangedFile | null {
    if (!isWorkspaceObservablePath(input.path, { includeHidden: input.source === "git_status" })) {
      return null;
    }
    const now = new Date().toISOString();
    const previous = this.changes.find((change) => change.path === input.path);
    const next: WorkspaceChangedFile = {
      ...input,
      firstSeenAt: previous?.firstSeenAt ?? now,
      lastSeenAt: now
    };
    this.changes = [next, ...this.changes.filter((change) => change.path !== input.path)].slice(0, this.maxChanges);
    this.persist();
    return next;
  }

  recordGitStatus(files: WorkspaceGitStatusFile[]): WorkspaceChangedFile[] {
    const changes: WorkspaceChangedFile[] = [];
    for (const file of files) {
      const change = this.recordFileChange({
        path: file.path,
        changeType: changeTypeForGitStatus(file.status),
        source: "git_status",
        gitStatus: file.status
      });
      if (change) {
        changes.push(change);
      }
    }
    return changes;
  }

  refreshSnapshot(): WorkspaceChangedFile[] {
    const nextSnapshot = scanWorkspace(this.workspaceRoot);
    if (!this.snapshot) {
      this.snapshot = nextSnapshot;
      return [];
    }

    const detected: Array<Omit<WorkspaceChangedFile, "firstSeenAt" | "lastSeenAt">> = [];
    for (const [path, next] of nextSnapshot) {
      const previous = this.snapshot.get(path);
      if (!previous) {
        detected.push(snapshotChange(next, "created"));
      } else if (previous.sizeBytes !== next.sizeBytes || previous.modifiedAtMs !== next.modifiedAtMs) {
        detected.push(snapshotChange(next, "updated"));
      }
    }
    for (const [path, previous] of this.snapshot) {
      if (!nextSnapshot.has(path)) {
        detected.push(snapshotChange(previous, "deleted"));
      }
    }
    this.snapshot = nextSnapshot;
    return detected
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((change) => this.recordFileChange(change))
      .filter((change): change is WorkspaceChangedFile => change !== null);
  }

  private loadPersistedChanges(): WorkspaceChangedFile[] {
    if (!existsSync(this.stateFile)) {
      return [];
    }
    try {
      const parsed = JSON.parse(readFileSync(this.stateFile, "utf8")) as Partial<PersistedWorkspaceObservation>;
      return Array.isArray(parsed.changes) ? parsed.changes.filter(isWorkspaceChangedFile).slice(0, this.maxChanges) : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    const payload: PersistedWorkspaceObservation = {
      version: 1,
      workspacePath: this.workspaceRoot,
      changes: this.changes,
      lastSnapshotAt: new Date().toISOString()
    };
    mkdirSync(dirname(this.stateFile), { recursive: true });
    writeFileSync(this.stateFile, JSON.stringify(payload, null, 2), "utf8");
  }
}

function scanWorkspace(workspaceRoot: string): Map<string, WorkspaceSnapshotEntry> {
  const entries = new Map<string, WorkspaceSnapshotEntry>();
  if (!existsSync(workspaceRoot)) {
    return entries;
  }

  function walk(current: string, depth: number): void {
    if (depth > DEFAULT_MAX_DEPTH || entries.size >= DEFAULT_MAX_ENTRIES) {
      return;
    }
    for (const child of readdirSync(current, { withFileTypes: true })) {
      const absolute = join(current, child.name);
      const path = relative(workspaceRoot, absolute).split(sep).join("/");
      if (!isWorkspaceObservablePath(path)) {
        continue;
      }
      const stat = statSync(absolute);
      if (child.isDirectory()) {
        walk(absolute, depth + 1);
      } else if (child.isFile()) {
        entries.set(path, {
          path,
          sizeBytes: stat.size,
          modifiedAtMs: stat.mtimeMs
        });
      }
      if (entries.size >= DEFAULT_MAX_ENTRIES) {
        return;
      }
    }
  }

  walk(workspaceRoot, 1);
  return entries;
}

function snapshotChange(
  entry: WorkspaceSnapshotEntry,
  changeType: WorkspaceChangeType
): Omit<WorkspaceChangedFile, "firstSeenAt" | "lastSeenAt"> {
  return {
    path: entry.path,
    changeType,
    source: "observer",
    sizeBytes: entry.sizeBytes,
    modifiedAt: new Date(entry.modifiedAtMs).toISOString()
  };
}

function changeTypeForGitStatus(status: WorkspaceGitFileStatus): WorkspaceChangeType {
  if (status === "added" || status === "untracked" || status === "copied") {
    return "created";
  }
  if (status === "deleted") {
    return "deleted";
  }
  return "updated";
}

function isWorkspaceChangedFile(input: unknown): input is WorkspaceChangedFile {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const value = input as Partial<WorkspaceChangedFile>;
  return (
    typeof value.path === "string" &&
    (value.changeType === "created" || value.changeType === "updated" || value.changeType === "deleted") &&
    (value.source === "provider" || value.source === "observer" || value.source === "git_status") &&
    typeof value.firstSeenAt === "string" &&
    typeof value.lastSeenAt === "string"
  );
}
