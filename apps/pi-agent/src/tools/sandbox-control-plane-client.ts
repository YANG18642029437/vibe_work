import type { PiAgentConfig } from "../config.js";
import { PiAgentError } from "../planning/planning-schema.js";

interface TaskFileReadResponse {
  file?: {
    path?: string;
    content?: string;
  };
}

interface TaskFileWriteResponse {
  file?: {
    path?: string;
    written?: boolean;
  };
}

interface TaskRunCommandResponse {
  execution?: {
    exitCode?: number;
    stdout?: string;
    stderr?: string;
    durationMs?: number;
  };
}

interface TaskLogsResponse {
  logs?: {
    logs?: Array<{ message?: string }>;
  };
}

export interface SandboxToolContext {
  taskId: string;
}

export class SandboxControlPlaneClient {
  constructor(private readonly config: PiAgentConfig) {}

  async readFile(path: string, context: SandboxToolContext): Promise<string> {
    const payload = await this.requestJson<TaskFileReadResponse>(
      `/tasks/${encodeURIComponent(context.taskId)}/files/read?path=${encodeURIComponent(path)}`,
      "GET"
    );
    return payload.file?.content ?? "";
  }

  async writeFile(path: string, content: string, context: SandboxToolContext): Promise<boolean> {
    const payload = await this.requestJson<TaskFileWriteResponse>(
      `/tasks/${encodeURIComponent(context.taskId)}/files/write`,
      "POST",
      { path, content }
    );
    return payload.file?.written === true;
  }

  async runCommand(command: string, context: SandboxToolContext): Promise<TaskRunCommandResponse["execution"]> {
    const payload = await this.requestJson<TaskRunCommandResponse>(
      `/tasks/${encodeURIComponent(context.taskId)}/run-command`,
      "POST",
      { command }
    );
    return payload.execution;
  }

  async readLogs(context: SandboxToolContext, limit = 100): Promise<string[]> {
    const payload = await this.requestJson<TaskLogsResponse>(
      `/tasks/${encodeURIComponent(context.taskId)}/logs?limit=${Math.max(1, Math.min(limit, 200))}`,
      "GET"
    );
    return (payload.logs?.logs ?? [])
      .map((item) => item.message ?? "")
      .filter((message) => message.trim().length > 0);
  }

  private async requestJson<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
    const response = await fetch(`${this.config.controlPlaneBaseUrl}${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(1_000, this.config.controlPlaneTimeoutMs))
    });
    const text = await response.text();
    const payload = text.trim().length > 0 ? JSON.parse(text) : {};
    if (!response.ok) {
      const detail = (payload as { error?: { message?: string } }).error?.message
        ?? response.statusText
        ?? "request failed";
      throw new PiAgentError("PI_SANDBOX_TOOL_FAILED", `control-plane ${method} ${path} failed: ${detail}`, response.status);
    }
    return payload as T;
  }
}
