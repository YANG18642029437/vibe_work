import type { AgentBridgeConfig } from "../config.js";
import type { BridgeEvent, BridgeToolResult } from "../events/bridge-event.js";
import { nowIso } from "../events/bridge-event.js";
import { MessageQueue } from "../sessions/message-queue.js";
import type { AgentProvider, ProviderSession, ProviderStartOptions, UserPrompt } from "./types.js";
import { NodeProcessRunner, type ChildProcessLike, type ProcessRunner } from "./process-runner.js";

interface CodexExecProviderOptions {
  runner?: ProcessRunner;
}

export class CodexExecProvider implements AgentProvider {
  readonly name = "codex" as const;
  private readonly runner: ProcessRunner;

  constructor(options: CodexExecProviderOptions = {}) {
    this.runner = options.runner ?? new NodeProcessRunner();
  }

  async start(options: ProviderStartOptions): Promise<ProviderSession> {
    return new CodexExecProviderSession(this.runner, options);
  }
}

class CodexExecProviderSession implements ProviderSession {
  readonly events: AsyncIterable<BridgeEvent>;
  externalSessionId?: string;
  private readonly queue = new MessageQueue<BridgeEvent>();
  private readonly runner: ProcessRunner;
  private readonly options: ProviderStartOptions;
  private activeChild: ChildProcessLike | null = null;
  private closed = false;

  constructor(runner: ProcessRunner, options: ProviderStartOptions) {
    this.runner = runner;
    this.options = options;
    this.externalSessionId = options.externalSessionId;
    this.events = this.queue.generator();
  }

  async send(message: UserPrompt): Promise<void> {
    if (this.closed) throw new Error("codex exec provider session is closed");
    if (this.activeChild) throw new Error("codex exec provider is already running a turn");

    const runId = `run-${message.messageId}`;
    this.queue.push({ type: "run_started", sessionId: this.options.sessionId, runId, timestamp: nowIso() });

    const args = this.buildArgs(message.text);
    const child = this.runner.spawn(this.options.config.codexCommand || "codex", args, {
      cwd: this.options.workspacePath,
      env: this.buildEnv(this.options.config),
      stdio: ["ignore", "pipe", "pipe"]
    });
    this.activeChild = child;
    this.consumeChild(child, runId);
  }

  async interrupt(): Promise<void> {
    this.activeChild?.kill("SIGTERM");
  }

  isAlive(): boolean {
    return !this.closed;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.activeChild?.kill("SIGTERM");
    this.queue.close();
  }

  private buildArgs(prompt: string): string[] {
    const commonOptions = ["--json", "--skip-git-repo-check"];
    if (this.options.config.defaultModel) {
      commonOptions.push("-m", this.options.config.defaultModel);
    }
    if (this.options.config.allowDangerousCodexBypass) {
      commonOptions.push("--dangerously-bypass-approvals-and-sandbox");
    }
    if (this.externalSessionId) {
      return ["exec", "resume", ...commonOptions, this.externalSessionId, prompt];
    }
    return ["exec", ...commonOptions, prompt];
  }

  private buildEnv(config: AgentBridgeConfig): NodeJS.ProcessEnv {
    return {
      ...process.env,
      ...(config.defaultModel ? { OPENAI_MODEL: config.defaultModel } : {})
    };
  }

  private consumeChild(child: ChildProcessLike, runId: string): void {
    let stdoutBuffer = "";
    let stderrBuffer = "";
    let completed = false;

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdoutBuffer += chunk.toString();
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) {
        this.handleJsonLine(line, runId, () => {
          completed = true;
        });
      }
    });

    child.stderr.on("data", (chunk: Buffer | string) => {
      stderrBuffer += chunk.toString();
    });

    child.on("error", (error) => {
      this.queue.push({
        type: "error",
        sessionId: this.options.sessionId,
        runId,
        message: error.message,
        timestamp: nowIso()
      });
    });

    child.on("close", (code) => {
      if (stdoutBuffer.trim()) {
        this.handleJsonLine(stdoutBuffer, runId, () => {
          completed = true;
        });
      }
      this.activeChild = null;
      if (!completed) {
        if (code === 0) {
          this.queue.push({ type: "complete", sessionId: this.options.sessionId, runId, externalSessionId: this.externalSessionId, timestamp: nowIso() });
        } else {
          this.queue.push({
            type: "error",
            sessionId: this.options.sessionId,
            runId,
            message: stderrBuffer.trim() || `codex exec exited with code ${code ?? "unknown"}`,
            timestamp: nowIso()
          });
        }
      }
    });
  }

  private handleJsonLine(line: string, runId: string, markCompleted: () => void): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return;
    }
    for (const event of this.mapPayload(payload, runId)) {
      if (event.type === "session_started" && event.externalSessionId) {
        this.externalSessionId = event.externalSessionId;
      }
      if (event.type === "complete") {
        markCompleted();
      }
      this.queue.push(event);
    }
  }

  private mapPayload(payload: Record<string, unknown>, runId: string): BridgeEvent[] {
    const type = stringValue(payload.type ?? payload.event ?? payload.kind)
      .toLowerCase()
      .replace(/[./-]/g, "_");
    const timestamp = stringValue(payload.timestamp) || nowIso();
    const sessionId = this.options.sessionId;

    if (type === "session_started" || type === "session" || type === "thread_started") {
      const externalSessionId = stringValue(payload.session_id ?? payload.sessionId ?? payload.thread_id ?? payload.threadId ?? payload.id);
      return [
        {
          type: "session_started",
          sessionId,
          provider: "codex",
          runnerMode: "codex_exec_resume",
          externalSessionId: externalSessionId || undefined,
          timestamp
        }
      ];
    }

    if (type === "assistant_message" || type === "agent_message" || type === "message") {
      const text = stringValue(payload.text ?? payload.message ?? payload.content);
      return text ? [{ type: "assistant_message", sessionId, runId, text, timestamp }] : [];
    }

    if (type === "assistant_delta" || type === "delta") {
      const text = stringValue(payload.text ?? payload.delta ?? payload.content);
      return text ? [{ type: "assistant_delta", sessionId, runId, text, timestamp }] : [];
    }

    if (type === "reasoning" || type === "thinking") {
      const text = stringValue(payload.text ?? payload.reasoning ?? payload.thinking ?? payload.content);
      return text ? [{ type: "reasoning", sessionId, runId, text, timestamp }] : [];
    }

    if (type === "tool_started" || type === "command_started" || type === "tool_use") {
      return [
        {
          type: "tool_started",
          sessionId,
          runId,
          toolCallId: toolCallId(payload),
          toolName: toolName(payload),
          input: payload.input ?? payload.arguments ?? payload.command ?? {},
          timestamp
        }
      ];
    }

    if (type === "tool_output" || type === "command_output" || type === "tool_result") {
      return [
        {
          type: "tool_output",
          sessionId,
          runId,
          toolCallId: toolCallId(payload),
          toolName: toolName(payload),
          result: toolResult(payload, this.options.config.includeRawEvents),
          isError: booleanValue(payload.is_error ?? payload.isError) || numberValue(payload.exit_code ?? payload.exitCode) > 0,
          timestamp
        }
      ];
    }

    if (type === "file_changed" || type === "file_change") {
      const path = stringValue(payload.path ?? payload.file_path ?? payload.filePath);
      if (!path) return [];
      return [
        {
          type: "file_changed",
          sessionId,
          runId,
          toolCallId: stringValue(payload.call_id ?? payload.callId ?? payload.toolCallId) || undefined,
          path,
          changeType: changeType(payload.change_type ?? payload.changeType),
          patch: stringValue(payload.patch) || undefined,
          diffText: stringValue(payload.diff ?? payload.diffText) || undefined,
          summary: stringValue(payload.summary) || undefined,
          timestamp
        }
      ];
    }

    if (type === "complete" || type === "turn_completed") {
      return [{ type: "complete", sessionId, runId, externalSessionId: this.externalSessionId, timestamp }];
    }

    if (type === "error" || type === "turn_failed") {
      return [{ type: "error", sessionId, runId, message: errorMessage(payload), timestamp }];
    }

    return [];
  }
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function booleanValue(value: unknown): boolean {
  return value === true;
}

function toolCallId(payload: Record<string, unknown>): string {
  return stringValue(payload.call_id ?? payload.callId ?? payload.toolCallId ?? payload.id) || "tool-unknown";
}

function toolName(payload: Record<string, unknown>): string {
  return stringValue(payload.tool_name ?? payload.toolName ?? payload.name) || "Bash";
}

function errorMessage(payload: Record<string, unknown>): string {
  const direct = stringValue(payload.message);
  if (direct) return direct;
  const error = payload.error;
  if (error && typeof error === "object" && !Array.isArray(error)) {
    const nestedMessage = stringValue((error as Record<string, unknown>).message);
    if (nestedMessage) return nestedMessage;
  }
  return stringValue(error) || "codex exec error";
}

function toolResult(payload: Record<string, unknown>, includeRawEvents: boolean): BridgeToolResult {
  return {
    stdout: stringValue(payload.stdout) || undefined,
    stderr: stringValue(payload.stderr) || undefined,
    output: stringValue(payload.output ?? payload.content) || undefined,
    exitCode: typeof payload.exit_code === "number" ? payload.exit_code : typeof payload.exitCode === "number" ? payload.exitCode : undefined,
    durationMs: typeof payload.duration_ms === "number" ? payload.duration_ms : typeof payload.durationMs === "number" ? payload.durationMs : undefined,
    truncated: typeof payload.truncated === "boolean" ? payload.truncated : undefined,
    raw: includeRawEvents ? payload : undefined
  };
}

function changeType(value: unknown): "add" | "update" | "delete" {
  return value === "add" || value === "delete" ? value : "update";
}
