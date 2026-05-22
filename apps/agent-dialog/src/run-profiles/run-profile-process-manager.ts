import { execFile, spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createConnection } from "node:net";
import { basename, dirname, relative, resolve } from "node:path";
import { RunProfileStore } from "./run-profile-store";
import type { RunProfile, RunProfileRuntimeState, RunProfileRuntimeStateRecord } from "./run-profile-types";

interface StartRunProfileInput {
  sessionId: string;
  workspacePath: string;
  stateRoot: string;
  profile: RunProfile;
}

type ManagedRunProfile = RunProfileRuntimeStateRecord & {
  child: ChildProcessWithoutNullStreams;
  stateRoot: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
};

interface RunProfileProcessManagerOptions {
  stopGraceMs?: number;
}

interface StopRunProfileOptions {
  stateRoot?: string;
}

export class RunProfileProcessManager {
  private readonly processes = new Map<string, ManagedRunProfile>();

  constructor(private readonly options: RunProfileProcessManagerOptions = {}) {}

  async start(input: StartRunProfileInput): Promise<RunProfileRuntimeStateRecord> {
    await this.stop(input.sessionId, input.profile.profileId, { stateRoot: input.stateRoot }).catch(() => undefined);
    const cwd = resolveProfileCwd(input.workspacePath, input.profile.cwd);
    const startedAt = new Date().toISOString();
    const env = {
      ...process.env,
      ...Object.fromEntries((input.profile.env ?? []).filter((item) => !item.secret && item.value).map((item) => [item.name, item.value!]))
    };
    const child = spawn(input.profile.startCommand, {
      cwd,
      shell: true,
      detached: process.platform !== "win32",
      env
    });
    const logs: string[] = [];
    const record: ManagedRunProfile = {
      profileId: input.profile.profileId,
      status: "starting",
      pid: child.pid,
      startedAt,
      updatedAt: startedAt,
      url: firstPreviewUrl(input.profile),
      logs,
      child,
      stateRoot: input.stateRoot,
      cwd,
      env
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
      this.processes.delete(key(input.sessionId, input.profile.profileId));
      void (async () => {
        if (exitCode !== 0 && await checkHealth(input.profile, cwd, env)) {
          record.status = "running";
          record.pid = await findListeningPid(input.profile) ?? record.pid;
          record.exitCode = null;
          record.signal = null;
          record.stoppedAt = undefined;
          record.error = null;
          record.updatedAt = new Date().toISOString();
          await new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
          return;
        }

        record.status = exitCode === 0 ? "stopped" : "failed";
        record.exitCode = exitCode;
        record.signal = signal;
        record.stoppedAt = new Date().toISOString();
        record.updatedAt = record.stoppedAt;
        await new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
      })();
    });

    if (await checkHealth(input.profile, cwd, env)) {
      record.status = "running";
      record.updatedAt = new Date().toISOString();
      await new RunProfileStore(input.stateRoot).upsertRuntimeState(input.profile.profileId, toPublicRecord(record));
      return toPublicRecord(record);
    }

    void this.monitorHealth(input.sessionId, input.profile, record);
    return toPublicRecord(record);
  }

  getState(sessionId: string, profileId: string): RunProfileRuntimeStateRecord | undefined {
    const record = this.processes.get(key(sessionId, profileId));
    return record ? toPublicRecord(record) : undefined;
  }

  async getRuntimeState(sessionId: string, stateRoot: string): Promise<RunProfileRuntimeState> {
    const store = new RunProfileStore(stateRoot);
    const runtimeState = await store.getRuntimeState();
    const nextProfiles: RunProfileRuntimeState["profiles"] = { ...runtimeState.profiles };

    for (const [profileId, persisted] of Object.entries(runtimeState.profiles)) {
      const managed = this.processes.get(key(sessionId, profileId));
      if (managed) {
        nextProfiles[profileId] = await store.upsertRuntimeState(profileId, toPublicRecord(managed));
        continue;
      }

      const profile = (await store.getIndex()).profiles.find((item) => item.profileId === profileId);
      const processExists = Boolean(persisted.pid && profileProcessExists(persisted.pid));
      if (profile) {
        const workspacePath = workspacePathFromStateRoot(stateRoot);
        const cwd = resolveProfileCwd(workspacePath, profile.cwd);
        const env = runtimeEnvForProfile(profile);
        if (await checkHealth(profile, cwd, env)) {
          const adoptedPid = processExists ? persisted.pid : await findListeningPid(profile);
          nextProfiles[profileId] = await store.upsertRuntimeState(profileId, {
            ...persisted,
            status: "running",
            pid: adoptedPid ?? persisted.pid,
            stoppedAt: undefined,
            exitCode: null,
            signal: null,
            updatedAt: new Date().toISOString(),
            error: null
          });
          continue;
        }
      }

      if (!isActiveStatus(persisted.status)) {
        continue;
      }

      if (processExists) {
        continue;
      }

      nextProfiles[profileId] = await store.upsertRuntimeState(profileId, {
        ...persisted,
        status: "stopped",
        stoppedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        error: persisted.pid ? "RUN_PROFILE_PROCESS_NOT_FOUND" : "RUN_PROFILE_PROCESS_PID_MISSING"
      });
    }

    return {
      schemaVersion: 1,
      updatedAt: Object.values(nextProfiles).reduce((latest, item) => item.updatedAt > latest ? item.updatedAt : latest, runtimeState.updatedAt),
      profiles: nextProfiles
    };
  }

  async stop(sessionId: string, profileId: string, options: StopRunProfileOptions = {}): Promise<RunProfileRuntimeStateRecord> {
    const processKey = key(sessionId, profileId);
    const record = this.processes.get(processKey);
    if (!record) {
      if (!options.stateRoot) {
        throw new Error("RUN_PROFILE_NOT_RUNNING");
      }
      return this.stopPersistedProfile(profileId, options.stateRoot);
    }
    this.processes.delete(processKey);
    terminateManagedProcess(record.child, "SIGTERM");
    const terminated = await waitForExit(record.child, this.options.stopGraceMs ?? 3000);
    if (!terminated) {
      terminateManagedProcess(record.child, "SIGKILL");
      await waitForExit(record.child, this.options.stopGraceMs ?? 3000);
    }
    record.status = "stopped";
    record.stoppedAt = new Date().toISOString();
    record.updatedAt = record.stoppedAt;
    await new RunProfileStore(record.stateRoot).upsertRuntimeState(profileId, toPublicRecord(record));
    return toPublicRecord(record);
  }

  private async stopPersistedProfile(profileId: string, stateRoot: string): Promise<RunProfileRuntimeStateRecord> {
    const store = new RunProfileStore(stateRoot);
    const persisted = (await store.getRuntimeState()).profiles[profileId];
    const profile = (await store.getIndex()).profiles.find((item) => item.profileId === profileId);
    const persistedPidExists = Boolean(persisted?.pid && profileProcessExists(persisted.pid));
    const adoptedPid = persistedPidExists ? persisted?.pid : profile ? await findListeningPid(profile) : undefined;
    if (!persisted || (!isActiveStatus(persisted.status) && !adoptedPid)) {
      throw new Error("RUN_PROFILE_NOT_RUNNING");
    }

    if (adoptedPid) {
      terminateProcessGroupByPid(adoptedPid, "SIGTERM");
      const terminated = await waitForProcessGroupExit(adoptedPid, this.options.stopGraceMs ?? 3000);
      if (!terminated) {
        terminateProcessGroupByPid(adoptedPid, "SIGKILL");
        await waitForProcessGroupExit(adoptedPid, this.options.stopGraceMs ?? 3000);
      }
    }

    const stoppedAt = new Date().toISOString();
    return store.upsertRuntimeState(profileId, {
      ...persisted,
      status: "stopped",
      pid: adoptedPid ?? persisted.pid,
      stoppedAt,
      updatedAt: stoppedAt,
      error: adoptedPid || persisted.pid ? null : "RUN_PROFILE_PROCESS_PID_MISSING"
    });
  }

  private async monitorHealth(sessionId: string, profile: RunProfile, record: ManagedRunProfile): Promise<void> {
    const threshold = Math.max(profile.healthCheck.failureThreshold ?? 3, 1);
    const intervalMs = Math.max((profile.healthCheck.intervalSeconds ?? 1) * 1000, 100);
    let failures = 0;
    while (this.processes.get(key(sessionId, profile.profileId))?.child === record.child) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, 500)));
      if (record.status !== "starting" && record.error !== "RUN_PROFILE_HEALTH_CHECK_FAILED") {
        return;
      }
      if (await checkHealth(profile, record.cwd, record.env)) {
        record.status = "running";
        record.error = null;
        record.updatedAt = new Date().toISOString();
        await new RunProfileStore(record.stateRoot).upsertRuntimeState(profile.profileId, toPublicRecord(record));
        return;
      }
      failures += 1;
      if (failures >= threshold) {
        record.status = "failed";
        record.error = "RUN_PROFILE_HEALTH_CHECK_FAILED";
        record.updatedAt = new Date().toISOString();
        await new RunProfileStore(record.stateRoot).upsertRuntimeState(profile.profileId, toPublicRecord(record));
      }
    }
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

function runtimeEnvForProfile(profile: RunProfile): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...Object.fromEntries((profile.env ?? []).filter((item) => !item.secret && item.value).map((item) => [item.name, item.value!]))
  };
}

function workspacePathFromStateRoot(stateRoot: string): string {
  return basename(stateRoot) === ".agent-state" ? dirname(stateRoot) : stateRoot;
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

function terminateProcessGroupByPid(pid: number, signal: NodeJS.Signals): void {
  if (process.platform !== "win32") {
    try {
      process.kill(-pid, signal);
      return;
    } catch (error) {
      try {
        process.kill(pid, signal);
      } catch (fallbackError) {
        const code = (fallbackError as NodeJS.ErrnoException).code;
        if (code !== "ESRCH") {
          throw fallbackError;
        }
      }
      return;
    }
  }
  process.kill(pid, signal);
}

function profileProcessExists(pid: number): boolean {
  return processGroupExists(pid) || processIdExists(pid);
}

function processGroupExists(pid: number): boolean {
  try {
    process.kill(process.platform !== "win32" ? -pid : pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
}

function processIdExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
}

async function checkHealth(profile: RunProfile, cwd: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  if (profile.healthCheck.type === "command" && profile.healthCheck.command) {
    return runHealthCommand(profile.healthCheck.command, cwd, env);
  }
  if (profile.healthCheck.type === "tcp") {
    const port = profile.ports[0]?.containerPort;
    return port ? checkTcpPort(port) : false;
  }
  if ((profile.healthCheck.type === "http" || profile.healthCheck.type === "https") && profile.healthCheck.url) {
    return checkHttpUrl(profile.healthCheck.url, profile.healthCheck.expectedStatus);
  }
  return true;
}

async function checkHttpUrl(url: string, expectedStatus?: number): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return expectedStatus ? response.status === expectedStatus : response.status >= 200 && response.status < 400;
  } catch {
    return false;
  }
}

async function checkTcpPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const finish = (ok: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1000);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function runHealthCommand(command: string, cwd: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, { cwd, env, shell: true, stdio: "ignore" });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(false);
    }, 1000);
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
    child.once("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

async function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return true;
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off("exit", onExit);
      resolve(false);
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    child.once("exit", onExit);
  });
}

async function waitForProcessGroupExit(pid: number, timeoutMs: number): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (!profileProcessExists(pid)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return !profileProcessExists(pid);
}

async function findListeningPid(profile: RunProfile): Promise<number | undefined> {
  const port = profile.ports.find((item) => item.preview)?.containerPort ?? profile.ports[0]?.containerPort;
  if (!port || process.platform === "win32") {
    return undefined;
  }

  const output = await execFileText("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"]).catch(() => "");
  const pid = output
    .split(/\s+/)
    .map((value) => Number.parseInt(value, 10))
    .find((value) => Number.isInteger(value) && value > 0);
  return pid;
}

function execFileText(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, { timeout: 1000 }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(stdout);
    });
    child.on("error", reject);
  });
}

function isActiveStatus(status: RunProfileRuntimeStateRecord["status"]): boolean {
  return status === "starting" || status === "running";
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
