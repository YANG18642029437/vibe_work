import { spawn as spawnChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, relative, resolve, sep } from "node:path";
import { nanoid } from "nanoid";
import { TerminalSession, type PtyProcess } from "./terminal-session";

interface CreateManagedTerminalInput {
  sessionId: string;
  workspacePath: string;
  cwd?: string;
  cols?: number;
  rows?: number;
}

interface BuildTerminalEnvironmentInput {
  baseEnv?: NodeJS.ProcessEnv;
  workspacePath: string;
}

export interface TerminalManagerOptions {
  maxBufferBytes?: number;
}

export class TerminalManager {
  private readonly sessions = new Map<string, TerminalSession>();
  private readonly sessionTerminalIds = new Map<string, string>();
  private readonly maxBufferBytes: number;

  constructor(options: TerminalManagerOptions = {}) {
    this.maxBufferBytes = options.maxBufferBytes ?? Number(process.env.TERMINAL_MAX_OUTPUT_BUFFER_BYTES ?? 1_048_576);
  }

  async createTerminal(input: CreateManagedTerminalInput) {
    const existingId = this.sessionTerminalIds.get(input.sessionId);
    if (existingId) {
      const existing = this.sessions.get(existingId);
      if (existing && existing.snapshot().status === "running") {
        return existing;
      }
      this.sessions.delete(existingId);
      this.sessionTerminalIds.delete(input.sessionId);
    }

    const cwd = resolveTerminalCwd(input.workspacePath, input.cwd);
    const cols = clampNumber(input.cols, 20, 300, 120);
    const rows = clampNumber(input.rows, 8, 120, 30);
    const terminalId = `term_${nanoid(10)}`;
    const pty = await spawnTerminalProcess({ cwd, cols, rows, workspacePath: input.workspacePath });
    const session = new TerminalSession({
      terminalId,
      sessionId: input.sessionId,
      cwd,
      cols,
      rows,
      maxBufferBytes: this.maxBufferBytes,
      pty
    });

    this.sessions.set(terminalId, session);
    this.sessionTerminalIds.set(input.sessionId, terminalId);
    session.on("frame", () => {
      const snapshot = session.snapshot();
      if (snapshot.status === "exited" || snapshot.status === "killed" || snapshot.status === "failed") {
        this.sessionTerminalIds.delete(input.sessionId);
      }
    });
    return session;
  }

  getTerminal(sessionId: string, terminalId: string) {
    const session = this.sessions.get(terminalId);
    if (!session || session.snapshot().sessionId !== sessionId) {
      throw new Error("TERMINAL_NOT_FOUND");
    }
    return session;
  }

  deleteTerminal(sessionId: string, terminalId: string) {
    const session = this.getTerminal(sessionId, terminalId);
    session.close();
    this.sessions.delete(terminalId);
    this.sessionTerminalIds.delete(sessionId);
  }
}

export function buildTerminalEnvironment(input: BuildTerminalEnvironmentInput): NodeJS.ProcessEnv {
  const workspacePath = resolve(input.workspacePath);
  const updateCwdCommand = [
    'case "$PWD" in',
    '"$VIBE_WORK_TERMINAL_WORKSPACE_PATH") VIBE_WORK_TERMINAL_CWD="~/project" ;;',
    '"$VIBE_WORK_TERMINAL_WORKSPACE_PATH"/*) VIBE_WORK_TERMINAL_CWD="~/project/${PWD#"$VIBE_WORK_TERMINAL_WORKSPACE_PATH"/}" ;;',
    '"$HOME"/*) VIBE_WORK_TERMINAL_CWD="~/${PWD#"$HOME"/}" ;;',
    '*) VIBE_WORK_TERMINAL_CWD="$PWD" ;;',
    "esac"
  ].join(" ");
  const existingPromptCommand = input.baseEnv?.PROMPT_COMMAND?.trim();

  return {
    ...input.baseEnv,
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    VIBE_WORK_TERMINAL_WORKSPACE_PATH: workspacePath,
    VIBE_WORK_TERMINAL_CWD: "~/project",
    PROMPT_COMMAND: existingPromptCommand ? `${updateCwdCommand}; ${existingPromptCommand}` : updateCwdCommand,
    PS1: "\\[\\e[1;32m\\]vibe-work\\[\\e[0m\\] \\[\\e[36m\\]${VIBE_WORK_TERMINAL_CWD}\\[\\e[0m\\] \\$ "
  };
}

export function buildTerminalShellArgs(shell: string) {
  const shellName = basename(shell);
  if (shellName === "bash") {
    return ["--noprofile", "--norc", "-i"];
  }
  return ["-i"];
}

async function spawnTerminalProcess(input: { cwd: string; cols: number; rows: number; workspacePath: string }): Promise<PtyProcess> {
  const shell = resolveShell();
  const shellArgs = buildTerminalShellArgs(shell);
  const env = buildTerminalEnvironment({ baseEnv: process.env, workspacePath: input.workspacePath });
  try {
    const nodePty = await import("node-pty");
    const child = nodePty.spawn(shell, shellArgs, {
      name: "xterm-256color",
      cols: input.cols,
      rows: input.rows,
      cwd: input.cwd,
      env
    });
    return {
      pid: child.pid,
      write: (data) => child.write(data),
      resize: (cols, rows) => child.resize(cols, rows),
      kill: (signal) => child.kill(signal),
      onData: (listener) => {
        child.onData(listener);
      },
      onExit: (listener) => {
        child.onExit((event) => listener({ exitCode: event.exitCode, signal: event.signal?.toString() }));
      }
    };
  } catch (error) {
    console.warn("[terminal] node-pty unavailable, falling back to stdio shell", error);
    const child = spawnChildProcess(shell, shellArgs, {
      cwd: input.cwd,
      env,
      stdio: "pipe"
    });
    return {
      pid: child.pid ?? 0,
      write: (data) => {
        child.stdin?.write(data);
      },
      resize: () => undefined,
      kill: (signal) => child.kill(signal as NodeJS.Signals | undefined),
      onData: (listener) => {
        child.stdout.on("data", (chunk) => listener(chunk.toString("utf8")));
        child.stderr.on("data", (chunk) => listener(chunk.toString("utf8")));
      },
      onExit: (listener) => {
        child.on("exit", (exitCode, signal) => listener({ exitCode: exitCode ?? 0, signal: signal ?? undefined }));
      }
    };
  }
}

function resolveShell() {
  if (process.env.SHELL && existsSync(process.env.SHELL)) {
    return process.env.SHELL;
  }
  if (existsSync("/bin/bash")) {
    return "/bin/bash";
  }
  return "/bin/sh";
}

function resolveTerminalCwd(workspacePath: string, requestedCwd?: string) {
  const workspaceRoot = resolve(workspacePath);
  const target = requestedCwd ? resolve(workspaceRoot, requestedCwd) : workspaceRoot;
  const rel = relative(workspaceRoot, target);
  if (rel.startsWith("..") || rel === ".." || rel.includes(`..${sep}`)) {
    throw new Error("INVALID_TERMINAL_CWD");
  }
  return target;
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.floor(value as number)));
}
