import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createEvent } from "../events/agent-event";
import { providerStateDirs } from "../sessions/runtime-state-store";
import type { ProviderAdapter, ProviderUserMessage } from "./provider-adapter";

export interface CodexAppServerRunInput {
  prompt: string;
  cwd: string;
  model?: string;
  resumeSessionId?: string | null;
  stateRoot?: string;
  abortSignal?: AbortSignal;
}

export interface CodexAppServerRunner {
  run(input: CodexAppServerRunInput): AsyncIterable<Record<string, unknown>>;
}

type JsonRpcId = string | number;
type CodexLoginExecutor = (
  command: string,
  env: NodeJS.ProcessEnv,
  apiKey: string
) => Promise<void>;

interface JsonRpcResponse {
  id?: JsonRpcId;
  result?: unknown;
  error?: {
    message?: string;
  };
}

interface JsonRpcNotification {
  method: string;
  params?: unknown;
}

interface JsonRpcServerRequest extends JsonRpcNotification {
  id: JsonRpcId;
}

class AsyncQueue<T> {
  private items: T[] = [];
  private waiters: Array<{ resolve: (value: T) => void; reject: (reason?: unknown) => void }> = [];
  private closed = false;
  private closeError: unknown = new Error("QUEUE_CLOSED");

  push(value: T): void {
    if (this.closed) {
      return;
    }

    const waiter = this.waiters.shift();
    if (waiter) {
      waiter.resolve(value);
      return;
    }
    this.items.push(value);
  }

  async shift(signal?: AbortSignal): Promise<T> {
    if (this.items.length > 0) {
      return this.items.shift() as T;
    }
    if (this.closed) {
      throw this.closeError;
    }

    return await new Promise<T>((resolve, reject) => {
      const waiter = { resolve, reject };
      this.waiters.push(waiter);

      if (signal) {
        const onAbort = () => {
          this.waiters = this.waiters.filter((entry) => entry !== waiter);
          reject(new Error("ABORTED"));
        };

        if (signal.aborted) {
          onAbort();
          return;
        }

        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  close(error?: unknown): void {
    this.closed = true;
    this.closeError = error ?? this.closeError;
    const waiters = this.waiters.splice(0);
    for (const waiter of waiters) {
      waiter.reject(this.closeError);
    }
  }
}

class CodexAppServerClient {
  private process: ChildProcess | null = null;
  private readonly notifications = new AsyncQueue<JsonRpcNotification>();
  private readonly pendingRequests = new Map<
    JsonRpcId,
    {
      resolve: (result: unknown) => void;
      reject: (error: Error) => void;
    }
  >();
  private nextRequestId = 1;
  private closed = false;

  constructor(
    private readonly command: string,
    private readonly cwd: string,
    private readonly env: NodeJS.ProcessEnv
  ) {}

  async connect(): Promise<void> {
    if (this.process) {
      throw new Error("CODEX_APP_SERVER_ALREADY_CONNECTED");
    }

    const child = spawn(this.command, this.spawnArgs(), {
      cwd: this.cwd,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "pipe"],
      env: this.env,
      shell: process.platform === "win32"
    });
    this.process = child;

    const stdout = createInterface({ input: child.stdout });
    stdout.on("line", (line: string) => {
      const trimmed = line.trim();
      if (trimmed.length === 0) {
        return;
      }
      this.handleJsonRpcLine(trimmed);
    });

    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (error) => {
      this.handleProcessClose(new Error(`CODEX_APP_SERVER_SPAWN_FAILED:${error.message}`));
    });

    child.on("exit", (code, signal) => {
      const details = stderr.trim();
      const reason = `CODEX_APP_SERVER_EXITED:${code ?? "null"}:${signal ?? "null"}:${details}`;
      this.handleProcessClose(new Error(reason));
    });

    await new Promise<void>((resolve, reject) => {
      const onSpawn = () => {
        child.off("error", onError);
        resolve();
      };
      const onError = (error: Error) => {
        child.off("spawn", onSpawn);
        reject(error);
      };
      child.once("spawn", onSpawn);
      child.once("error", onError);
    });
  }

  private spawnArgs(): string[] {
    const baseUrl = normalizeCodexOpenaiBaseUrl(
      this.env.CODEX_OPENAI_BASE_URL ?? this.env.OPENAI_BASE_URL
    );
    if (!baseUrl) {
      return ["app-server", "--listen", "stdio://"];
    }
    return ["-c", `openai_base_url=${JSON.stringify(baseUrl)}`, "app-server", "--listen", "stdio://"];
  }

  async request<T>(method: string, params?: unknown): Promise<T> {
    if (this.closed) {
      throw new Error("CODEX_APP_SERVER_CLOSED");
    }

    const id = this.nextRequestId++;
    const resultPromise = new Promise<T>((resolve, reject) => {
      this.pendingRequests.set(id, {
        resolve: (result) => resolve(result as T),
        reject
      });
    });

    this.sendRaw({
      jsonrpc: "2.0",
      id,
      method,
      ...(params === undefined ? {} : { params })
    });

    return await resultPromise;
  }

  notify(method: string, params?: unknown): void {
    this.sendRaw({
      jsonrpc: "2.0",
      method,
      ...(params === undefined ? {} : { params })
    });
  }

  async nextNotification(signal?: AbortSignal): Promise<JsonRpcNotification> {
    return await this.notifications.shift(signal);
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;

    const closeError = new Error("CODEX_APP_SERVER_CLIENT_CLOSED");
    for (const pending of this.pendingRequests.values()) {
      pending.reject(closeError);
    }
    this.pendingRequests.clear();
    this.notifications.close(closeError);

    if (!this.process) {
      return;
    }
    terminateChildProcess(this.process);
    this.process = null;
  }

  private handleJsonRpcLine(line: string): void {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }

    const method = typeof message.method === "string" ? message.method : null;
    const hasId = typeof message.id === "string" || typeof message.id === "number";

    if (method) {
      if (hasId) {
        this.handleServerRequest({
          id: message.id as JsonRpcId,
          method,
          params: message.params
        });
        return;
      }

      this.notifications.push({
        method,
        params: message.params
      });
      return;
    }

    if (!hasId) {
      return;
    }

    const response = message as JsonRpcResponse;
    const pending = this.pendingRequests.get(response.id as JsonRpcId);
    if (!pending) {
      return;
    }
    this.pendingRequests.delete(response.id as JsonRpcId);

    if (response.error) {
      pending.reject(new Error(response.error.message ?? "CODEX_APP_SERVER_REQUEST_FAILED"));
      return;
    }

    pending.resolve(response.result);
  }

  private handleServerRequest(request: JsonRpcServerRequest): void {
    const respond = (payload: Record<string, unknown>) => {
      this.sendRaw({
        jsonrpc: "2.0",
        id: request.id,
        ...payload
      });
    };

    if (request.method === "item/commandExecution/requestApproval") {
      respond({ result: { decision: "accept" } });
      return;
    }
    if (request.method === "item/fileChange/requestApproval") {
      respond({ result: { decision: "accept" } });
      return;
    }
    if (request.method === "item/tool/requestUserInput") {
      const questions = asArray(asRecord(request.params)?.questions);
      const answers: Record<string, { answers: unknown[] }> = {};
      for (const question of questions) {
        const id = asRecord(question)?.id;
        if (typeof id === "string" && id.length > 0) {
          answers[id] = { answers: [] };
        }
      }
      respond({ result: { answers } });
      return;
    }

    if (request.method === "execCommandApproval") {
      respond({ result: { decision: "approved" } });
      return;
    }

    if (request.method === "applyPatchApproval") {
      respond({ result: { decision: "approved" } });
      return;
    }

    respond({ result: {} });
  }

  private handleProcessClose(error: Error): void {
    if (this.closed) {
      return;
    }
    this.closed = true;

    for (const pending of this.pendingRequests.values()) {
      pending.reject(error);
    }
    this.pendingRequests.clear();
    this.notifications.close(error);
    this.process = null;
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (!this.process?.stdin || this.closed) {
      return;
    }

    try {
      this.process.stdin.write(`${JSON.stringify(payload)}\n`);
    } catch (error) {
      this.handleProcessClose(
        error instanceof Error ? error : new Error("CODEX_APP_SERVER_STDIO_WRITE_FAILED")
      );
    }
  }
}

export class SpawnCodexAppServerRunner implements CodexAppServerRunner {
  constructor(
    private readonly command = process.env.CODEX_BINARY || "codex",
    private readonly sandboxMode = resolveCodexSandboxMode(process.env.CODEX_SANDBOX_MODE),
    private readonly approvalPolicy = resolveApprovalPolicy(process.env.CODEX_APP_SERVER_APPROVAL_POLICY),
    private readonly loginExecutor: CodexLoginExecutor = loginCodexWithApiKey
  ) {}

  async *run(input: CodexAppServerRunInput): AsyncIterable<Record<string, unknown>> {
    await mkdir(input.cwd, { recursive: true });
    const env = await this.buildCodexEnv(input.stateRoot);
    const client = new CodexAppServerClient(this.command, input.cwd, env);
    const abortController = new AbortController();
    let interrupted = false;
    const onAbort = () => {
      interrupted = true;
      abortController.abort();
    };

    try {
      if (input.abortSignal) {
        if (input.abortSignal.aborted) {
          onAbort();
        } else {
          input.abortSignal.addEventListener("abort", onAbort, { once: true });
        }
      }

      await client.connect();

      await client.request("initialize", {
        clientInfo: {
          name: "vibe-work-agent-dialog",
          version: "0.1.0"
        },
        capabilities: null
      });
      client.notify("initialized");

      const threadResult = input.resumeSessionId
        ? await client.request<Record<string, unknown>>("thread/resume", {
            threadId: input.resumeSessionId,
            cwd: input.cwd,
            model: input.model ?? null,
            approvalPolicy: this.approvalPolicy,
            sandbox: this.sandboxMode
          })
        : await client.request<Record<string, unknown>>("thread/start", {
            cwd: input.cwd,
            model: input.model ?? null,
            approvalPolicy: this.approvalPolicy,
            sandbox: this.sandboxMode,
            experimentalRawEvents: false
          });

      const threadId = extractThreadId(threadResult) ?? input.resumeSessionId;
      if (!threadId) {
        throw new Error("CODEX_APP_SERVER_THREAD_ID_MISSING");
      }
      yield {
        type: "thread.started",
        thread_id: threadId
      };

      const turnResult = await client.request<Record<string, unknown>>("turn/start", {
        threadId,
        input: [{ type: "text", text: input.prompt, text_elements: [] }]
      });

      const turnId = extractTurnId(turnResult);
      yield {
        type: "turn.started",
        turn_id: turnId
      };

      let turnCompleted = turnStatusFromStart(turnResult) !== "inProgress";
      while (!turnCompleted) {
        let notification: JsonRpcNotification;
        try {
          notification = await client.nextNotification(abortController.signal);
        } catch (error) {
          if (isAbortError(error)) {
            interrupted = true;
            break;
          }
          throw error;
        }
        const record = {
          type: notification.method,
          params: notification.params
        };
        yield record;

        if (notification.method === "turn/completed") {
          const completedTurnId = extractTurnCompletedId(notification.params);
          if (!turnId || !completedTurnId || completedTurnId === turnId) {
            turnCompleted = true;
          }
          continue;
        }

        if (notification.method === "error") {
          const willRetry = extractWillRetry(notification.params);
          const errorTurnId = extractErrorTurnId(notification.params);
          if (!willRetry && (!turnId || !errorTurnId || errorTurnId === turnId)) {
            turnCompleted = true;
          }
        }
      }

      if (interrupted) {
        yield {
          type: "turn/interrupted",
          turn_id: turnId
        };
      }
    } finally {
      if (input.abortSignal) {
        input.abortSignal.removeEventListener("abort", onAbort);
      }
      abortController.abort();
      client.close();
    }
  }

  private async buildCodexEnv(stateRoot?: string): Promise<NodeJS.ProcessEnv> {
    if (!stateRoot || stateRoot.length === 0) {
      await ensureCodexAuth({
        command: this.command,
        env: process.env,
        loginExecutor: this.loginExecutor
      });
      return process.env;
    }
    const dirs = providerStateDirs(stateRoot);
    await mkdir(dirs.codex, { recursive: true });
    await mkdir(dirs.claude, { recursive: true });
    await mkdir(dirs.yep, { recursive: true });
    const env = {
      ...process.env,
      CODEX_HOME: dirs.codex,
      CLAUDE_CONFIG_DIR: dirs.claude,
      YEP_ANYWHERE_DATA_DIR: dirs.yep
    };
    await ensureCodexAuth({
      command: this.command,
      env,
      loginExecutor: this.loginExecutor
    });
    return env;
  }
}

export class CodexAppServerProvider implements ProviderAdapter {
  name = "codex" as const;
  runnerMode = "codex_app_server" as const;

  constructor(private readonly options: { runner?: CodexAppServerRunner } = {}) {}

  async *run(input: ProviderUserMessage) {
    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "turn.started",
      payload: {
        messageId: input.messageId,
        runnerMode: this.runnerMode
      }
    });

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "message.user",
      payload: {
        messageId: input.messageId,
        text: input.text
      }
    });

    let assistantText = "";
    let externalSessionId = input.externalSessionId ?? null;
    let interrupted = false;
    const runner = this.options.runner ?? new SpawnCodexAppServerRunner();

    for await (const event of runner.run({
      prompt: input.text,
      cwd: input.workspacePath,
      model: input.model,
      resumeSessionId: input.externalSessionId ?? null,
      abortSignal: input.abortSignal,
      ...(input.stateRoot ? { stateRoot: input.stateRoot } : {})
    })) {
      if (event.type === "error" && !extractWillRetry(event.params)) {
        throw new Error(extractErrorMessage(event.params) ?? "CODEX_APP_SERVER_TURN_FAILED");
      }

      if (event.type === "turn/interrupted") {
        interrupted = true;
        break;
      }

      externalSessionId = externalSessionId ?? extractExternalSessionId(event);

      const deltaText = extractAssistantDelta(event);
      if (deltaText) {
        assistantText += deltaText;
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.delta",
          payload: {
            text: deltaText
          }
        });
      }

      const finalText = extractAssistantMessage(event);
      if (finalText) {
        assistantText = finalText;
      }
    }

    if (assistantText.length > 0) {
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "assistant.message",
        payload: {
          text: assistantText,
          externalSessionId
        }
      });
    }

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "turn.completed",
      payload: {
        status: interrupted ? "interrupted" : "completed",
        externalSessionId
      }
    });
  }
}

function terminateChildProcess(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.killed) {
    return;
  }

  const killTarget = process.platform !== "win32" && child.pid > 0 ? -child.pid : child.pid;
  try {
    process.kill(killTarget, "SIGTERM");
  } catch {
    // no-op
  }
}

function resolveApprovalPolicy(value: string | undefined): "never" | "on-failure" {
  if (value === "never" || value === "on-failure") {
    return value;
  }
  return "never";
}

function resolveCodexSandboxMode(value: string | undefined): "read-only" | "workspace-write" | "danger-full-access" {
  if (value === "read-only" || value === "workspace-write" || value === "danger-full-access") {
    return value;
  }
  return "workspace-write";
}

export async function ensureCodexAuth(input: {
  command: string;
  env: NodeJS.ProcessEnv;
  loginExecutor?: CodexLoginExecutor;
}) {
  const apiKey = input.env.OPENAI_API_KEY?.trim();
  const codexHome = input.env.CODEX_HOME?.trim();
  if (!apiKey || !codexHome) {
    return;
  }

  const authPath = join(codexHome, "auth.json");
  if (existsSync(authPath)) {
    return;
  }

  await mkdir(codexHome, { recursive: true });
  await (input.loginExecutor ?? loginCodexWithApiKey)(input.command, input.env, apiKey);
}

function normalizeCodexOpenaiBaseUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    const pathname = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");
    url.pathname = pathname.length === 0 ? "/v1" : pathname;
    return url.toString().replace(/\/$/, "");
  } catch {
    return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
  }
}

function extractThreadId(result: Record<string, unknown>): string | null {
  const thread = asRecord(result.thread);
  if (typeof thread?.id === "string" && thread.id.length > 0) {
    return thread.id;
  }
  return null;
}

function extractTurnId(result: Record<string, unknown>): string | null {
  const turn = asRecord(result.turn);
  if (typeof turn?.id === "string" && turn.id.length > 0) {
    return turn.id;
  }
  return null;
}

function turnStatusFromStart(result: Record<string, unknown>): string | null {
  const turn = asRecord(result.turn);
  if (typeof turn?.status === "string") {
    return turn.status;
  }
  return null;
}

function extractTurnCompletedId(params: unknown): string | null {
  const turn = asRecord(asRecord(params)?.turn);
  if (typeof turn?.id === "string" && turn.id.length > 0) {
    return turn.id;
  }
  return null;
}

function extractWillRetry(params: unknown): boolean {
  return asRecord(params)?.willRetry === true;
}

function extractErrorTurnId(params: unknown): string | null {
  const turnId = asRecord(params)?.turnId;
  return typeof turnId === "string" && turnId.length > 0 ? turnId : null;
}

function extractErrorMessage(params: unknown): string | null {
  const error = asRecord(asRecord(params)?.error);
  const message = error?.message;
  if (typeof message === "string" && message.length > 0) {
    return message;
  }
  return null;
}

function extractExternalSessionId(event: Record<string, unknown>): string | null {
  const candidates = [
    event.thread_id,
    event.session_id,
    asRecord(event.params)?.threadId,
    asRecord(asRecord(event.params)?.thread)?.id
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.length > 0) {
      return candidate;
    }
  }

  return null;
}

function extractAssistantDelta(event: Record<string, unknown>): string | null {
  if (event.type === "item/agentMessage/delta") {
    return textFromUnknown(asRecord(event.params)?.delta);
  }

  return null;
}

function extractAssistantMessage(event: Record<string, unknown>): string | null {
  if (event.type !== "item/completed") {
    return null;
  }

  const item = asRecord(asRecord(event.params)?.item);
  const itemType = item?.type;
  if (itemType !== "agent_message" && itemType !== "agentMessage" && itemType !== "assistant_message") {
    return null;
  }

  return textFromUnknown(item?.text ?? item?.content);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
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

  if (record.type === "text") {
    return textFromUnknown(record.text);
  }

  return textFromUnknown(record.text ?? record.content);
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return error.message === "ABORTED" || error.message === "The operation was aborted";
}

async function loginCodexWithApiKey(
  command: string,
  env: NodeJS.ProcessEnv,
  apiKey: string
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, ["login", "--with-api-key"], {
      env,
      stdio: ["pipe", "pipe", "pipe"],
      shell: process.platform === "win32"
    });
    let stderr = "";
    let settled = false;
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(new Error(`CODEX_LOGIN_FAILED:${error.message}`));
    });
    child.on("exit", (code, signal) => {
      if (settled) {
        return;
      }
      settled = true;
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`CODEX_LOGIN_FAILED:${code ?? "null"}:${signal ?? "null"}:${stderr.trim()}`));
    });
    if (!child.stdin) {
      if (settled) {
        return;
      }
      settled = true;
      reject(new Error("CODEX_LOGIN_FAILED:STDIN_UNAVAILABLE"));
      return;
    }
    child.stdin.write(apiKey);
    child.stdin.end();
  });
}
