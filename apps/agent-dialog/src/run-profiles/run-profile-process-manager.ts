import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { relative, resolve } from "node:path";
import { RunProfileStore } from "./run-profile-store";
import type { RunProfile, RunProfileRuntimeStateRecord } from "./run-profile-types";

interface StartRunProfileInput {
  sessionId: string;
  workspacePath: string;
  stateRoot: string;
  profile: RunProfile;
}

type ManagedRunProfile = RunProfileRuntimeStateRecord & {
  child: ChildProcessWithoutNullStreams;
  stateRoot: string;
};

export class RunProfileProcessManager {
  private readonly processes = new Map<string, ManagedRunProfile>();

  async start(input: StartRunProfileInput): Promise<RunProfileRuntimeStateRecord> {
    await this.stop(input.sessionId, input.profile.profileId).catch(() => undefined);
    const cwd = resolveProfileCwd(input.workspacePath, input.profile.cwd);
    const startedAt = new Date().toISOString();
    const child = spawn(input.profile.startCommand, {
      cwd,
      shell: true,
      detached: process.platform !== "win32",
      env: {
        ...process.env,
        ...Object.fromEntries((input.profile.env ?? []).filter((item) => !item.secret && item.value).map((item) => [item.name, item.value!]))
      }
    });
    const logs: string[] = [];
    const record: ManagedRunProfile = {
      profileId: input.profile.profileId,
      status: "running",
      pid: child.pid,
      startedAt,
      updatedAt: startedAt,
      url: firstPreviewUrl(input.profile),
      logs,
      child,
      stateRoot: input.stateRoot
    };
    this.processes.set(key(input.sessionId, input.profile.profileId), record);
    await new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));

    const appendLog = (chunk: Buffer) => {
      const text = chunk.toString();
      logs.push(...text.split(/\r?\n/).filter(Boolean));
      if (logs.length > (input.profile.logRetentionLines ?? 1000)) {
        logs.splice(0, logs.length - (input.profile.logRetentionLines ?? 1000));
      }
      record.updatedAt = new Date().toISOString();
      void new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
    };

    child.stdout.on("data", appendLog);
    child.stderr.on("data", appendLog);
    child.on("error", (error) => {
      record.status = "failed";
      record.error = error.message;
      record.updatedAt = new Date().toISOString();
      void new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
    });
    child.on("exit", (exitCode, signal) => {
      const current = this.processes.get(key(input.sessionId, input.profile.profileId));
      if (!current || current.child !== child) {
        return;
      }
      record.status = exitCode === 0 ? "stopped" : "failed";
      record.exitCode = exitCode;
      record.signal = signal;
      record.stoppedAt = new Date().toISOString();
      record.updatedAt = record.stoppedAt;
      this.processes.delete(key(input.sessionId, input.profile.profileId));
      void new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
    });

    return toPublicRecord(record);
  }

  getState(sessionId: string, profileId: string): RunProfileRuntimeStateRecord | undefined {
    const record = this.processes.get(key(sessionId, profileId));
    return record ? toPublicRecord(record) : undefined;
  }

  async stop(sessionId: string, profileId: string): Promise<RunProfileRuntimeStateRecord> {
    const processKey = key(sessionId, profileId);
    const record = this.processes.get(processKey);
    if (!record) {
      throw new Error("RUN_PROFILE_NOT_RUNNING");
    }
    this.processes.delete(processKey);
    terminateManagedProcess(record.child, "SIGTERM");
    record.status = "stopped";
    record.stoppedAt = new Date().toISOString();
    record.updatedAt = record.stoppedAt;
    await new RunProfileStore(record.stateRoot).upsertRuntimeState(profileId, toPublicRecord(record));
    return toPublicRecord(record);
  }
}

function resolveProfileCwd(workspacePath: string, cwd: string): string {
  const resolved = resolve(workspacePath, cwd || ".");
  const relation = relative(workspacePath, resolved);
  if (relation.startsWith("..") || resolve(relation) === relation) {
    throw new Error("INVALID_RUN_PROFILE_CWD");
  }
  return resolved;
}

function firstPreviewUrl(profile: RunProfile): string | null {
  const port = profile.ports.find((item) => item.preview && (item.protocol === "http" || item.protocol === "https"));
  if (!port) {
    return null;
  }
  const path = port.path?.startsWith("/") ? port.path : `/${port.path ?? ""}`;
  return `${port.protocol}://127.0.0.1:${port.containerPort}${path}`;
}

function key(sessionId: string, profileId: string): string {
  return `${sessionId}:${profileId}`;
}

function terminateManagedProcess(child: ChildProcessWithoutNullStreams, signal: NodeJS.Signals): void {
  if (process.platform !== "win32" && child.pid) {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ESRCH") {
        child.kill(signal);
      }
      return;
    }
  }
  child.kill(signal);
}

function toPublicRecord(record: ManagedRunProfile): RunProfileRuntimeStateRecord {
  return {
    profileId: record.profileId,
    status: record.status,
    pid: record.pid,
    startedAt: record.startedAt,
    stoppedAt: record.stoppedAt,
    updatedAt: record.updatedAt,
    exitCode: record.exitCode,
    signal: record.signal,
    url: record.url,
    error: record.error,
    logs: [...record.logs]
  };
}
