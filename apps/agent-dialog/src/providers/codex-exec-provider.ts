import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createEvent } from "../events/agent-event";
import type { ProviderAdapter, ProviderUserMessage } from "./provider-adapter";

export interface CodexExecRunInput {
  prompt: string;
  cwd: string;
}

export interface CodexExecRunner {
  run(input: CodexExecRunInput): AsyncIterable<string>;
}

export class SpawnCodexExecRunner implements CodexExecRunner {
  constructor(
    private readonly command = process.env.CODEX_BINARY || "codex",
    private readonly sandboxMode = resolveCodexSandboxMode(process.env.CODEX_SANDBOX_MODE)
  ) {}

  async *run(input: CodexExecRunInput): AsyncIterable<string> {
    const child = spawn(
      this.command,
      [
        "exec",
        "--json",
        "--color",
        "never",
        "--skip-git-repo-check",
        "--cd",
        input.cwd,
        "--sandbox",
        this.sandboxMode,
        input.prompt
      ],
      {
        cwd: input.cwd,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );

    let stderr = "";
    let spawnErrorMessage = "";
    child.once("error", (error) => {
      spawnErrorMessage = error.message;
      stderr += spawnErrorMessage;
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    const stdout = createInterface({ input: child.stdout });
    for await (const line of stdout) {
      if (line.trim().length > 0) {
        yield line;
      }
    }

    const exitCode = await new Promise<number | null>((resolve) => {
      child.once("close", (code) => resolve(code));
    });
    if (spawnErrorMessage.length > 0) {
      throw new Error(`CODEX_EXEC_SPAWN_FAILED:${spawnErrorMessage}`);
    }
    if (exitCode !== 0) {
      throw new Error(`CODEX_EXEC_FAILED:${exitCode ?? "unknown"}:${stderr.trim()}`);
    }
  }
}

export class CodexExecProvider implements ProviderAdapter {
  name = "codex" as const;
  runnerMode = "codex_exec" as const;

  constructor(private readonly options: { runner?: CodexExecRunner } = {}) {}

  async *run(input: ProviderUserMessage) {
    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "run_started",
      payload: {
        messageId: input.messageId,
        runnerMode: this.runnerMode
      }
    });

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "user_message",
      payload: {
        messageId: input.messageId,
        text: input.text
      }
    });

    let assistantText = "";
    const runner = this.options.runner ?? new SpawnCodexExecRunner();
    for await (const line of runner.run({ prompt: input.text, cwd: input.workspacePath })) {
      const text = extractAssistantText(line);
      if (!text) {
        continue;
      }
      assistantText += text;
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "assistant_delta",
        payload: {
          text
        }
      });
    }

    if (assistantText.length > 0) {
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "assistant_message",
        payload: {
          text: assistantText
        }
      });
    }

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "complete",
      payload: {
        status: "completed"
      }
    });
  }
}

function resolveCodexSandboxMode(value: string | undefined): "read-only" | "workspace-write" | "danger-full-access" {
  if (value === "read-only" || value === "workspace-write" || value === "danger-full-access") {
    return value;
  }
  return "workspace-write";
}

function extractAssistantText(line: string): string | null {
  const event = parseJsonLine(line);
  if (!event || typeof event !== "object") {
    return null;
  }

  const record = event as Record<string, unknown>;
  const item = asRecord(record.item) ?? asRecord(asRecord(record.params)?.item);
  if (item?.type === "agent_message" || item?.type === "assistant_message") {
    return textFromUnknown(item.text ?? item.content);
  }

  const type = String(record.type ?? record.event ?? record.method ?? "");
  if (type.includes("assistant_delta") || type.includes("output_text.delta")) {
    return textFromUnknown(record.delta ?? record.text ?? record.content);
  }
  if (type.includes("assistant_message") || type.includes("message.completed")) {
    return textFromUnknown(record.text ?? record.content ?? asRecord(record.message)?.content);
  }

  if (record.role === "assistant") {
    return textFromUnknown(record.content);
  }

  return null;
}

function parseJsonLine(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function textFromUnknown(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(textFromUnknown).filter(Boolean).join("");
  }
  const record = asRecord(value);
  if (!record) {
    return null;
  }
  return textFromUnknown(record.text ?? record.content);
}
