import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { deriveProviderEnv, type AgentDialogGatewayConfig } from "../config";
import { prependWorkspaceSystemPrompt } from "../agent-instructions/workspace-system-prompt";
import { createEvent } from "../events/agent-event";
import { providerStateDirs } from "../sessions/runtime-state-store";
import { appendAttachmentContext } from "../uploads/uploaded-file";
import { buildProviderContextUsage, resolveModelContextWindow } from "./context-usage";
import type {
  PermissionMode,
  ProviderAdapter,
  ProviderApprovalDecision,
  ProviderApprovalRequest,
  ProviderUserMessage
} from "./provider-adapter";

export interface CodexAppServerRunInput {
  prompt: string;
  cwd: string;
  model?: string;
  permissionMode?: PermissionMode;
  resumeSessionId?: string | null;
  stateRoot?: string;
  abortSignal?: AbortSignal;
  requestApproval?: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>;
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
    private readonly env: NodeJS.ProcessEnv,
    private readonly requestApproval?: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>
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
      const command = stringFromUnknown(asRecord(request.params)?.command);
      this.respondItemApproval(respond, {
        title: "请求执行命令",
        body: command ? `命令：${command}` : "agent 请求执行命令",
        kind: "command_execution",
        metadata: toMetadataRecord(request.params)
      });
      return;
    }
    if (request.method === "item/fileChange/requestApproval") {
      const filePath = stringFromUnknown(asRecord(request.params)?.path);
      this.respondItemApproval(respond, {
        title: "请求修改文件",
        body: filePath ? `文件：${filePath}` : "agent 请求修改文件",
        kind: "file_change",
        metadata: toMetadataRecord(request.params)
      });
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
      this.respondLegacyApproval(respond, {
        title: "请求执行命令",
        body: "agent 请求执行命令",
        kind: "command_execution",
        metadata: toMetadataRecord(request.params)
      });
      return;
    }

    if (request.method === "applyPatchApproval") {
      this.respondLegacyApproval(respond, {
        title: "请求应用补丁",
        body: "agent 请求修改文件补丁",
        kind: "file_change",
        metadata: toMetadataRecord(request.params)
      });
      return;
    }

    respond({ result: {} });
  }

  private respondItemApproval(
    respond: (payload: Record<string, unknown>) => void,
    approval: ProviderApprovalRequest
  ): void {
    if (!this.requestApproval) {
      respond({ result: { decision: "accept" } });
      return;
    }
    void this.requestApproval(approval)
      .then((decision) => {
        respond({ result: { decision: decision === "approved" ? "accept" : "reject" } });
      })
      .catch(() => {
        respond({ result: { decision: "reject" } });
      });
  }

  private respondLegacyApproval(
    respond: (payload: Record<string, unknown>) => void,
    approval: ProviderApprovalRequest
  ): void {
    if (!this.requestApproval) {
      respond({ result: { decision: "approved" } });
      return;
    }
    void this.requestApproval(approval)
      .then((decision) => {
        respond({ result: { decision } });
      })
      .catch(() => {
        respond({ result: { decision: "denied" } });
      });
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
  private readonly gateway?: AgentDialogGatewayConfig;

  constructor(
    options: {
      command?: string;
      sandboxMode?: "read-only" | "workspace-write" | "danger-full-access";
      approvalPolicy?: "never" | "on-failure";
      loginExecutor?: CodexLoginExecutor;
      gateway?: AgentDialogGatewayConfig;
    } = {}
  ) {
    this.command = (options.command ?? process.env.CODEX_BINARY) || "codex";
    this.sandboxMode = options.sandboxMode ?? resolveCodexSandboxMode(process.env.CODEX_SANDBOX_MODE);
    this.approvalPolicy =
      options.approvalPolicy ?? resolveApprovalPolicy(process.env.CODEX_APP_SERVER_APPROVAL_POLICY);
    this.loginExecutor = options.loginExecutor ?? loginCodexWithApiKey;
    this.gateway = options.gateway;
  }

  private readonly command: string;
  private readonly sandboxMode: "read-only" | "workspace-write" | "danger-full-access";
  private readonly approvalPolicy: "never" | "on-failure";
  private readonly loginExecutor: CodexLoginExecutor;

  async *run(input: CodexAppServerRunInput): AsyncIterable<Record<string, unknown>> {
    await mkdir(input.cwd, { recursive: true });
    const env = await this.buildCodexEnv(input.stateRoot);
    const client = new CodexAppServerClient(this.command, input.cwd, env, input.requestApproval);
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

      const approvalPolicy = resolveApprovalPolicyForRun(input.permissionMode, this.approvalPolicy);
      const threadResult = await this.startOrResumeThread(client, input, approvalPolicy);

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
    const gatewayEnv = buildCodexGatewayEnv(this.gateway);
    if (!stateRoot || stateRoot.length === 0) {
      const env = {
        ...process.env,
        ...gatewayEnv
      };
      await ensureCodexAuth({
        command: this.command,
        env,
        loginExecutor: this.loginExecutor
      });
      return env;
    }
    const dirs = providerStateDirs(stateRoot);
    await mkdir(dirs.codex, { recursive: true });
    await mkdir(dirs.claude, { recursive: true });
    await mkdir(dirs.yep, { recursive: true });
    const env = {
      ...process.env,
      ...gatewayEnv,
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

  private async startOrResumeThread(
    client: CodexAppServerClient,
    input: CodexAppServerRunInput,
    approvalPolicy: "never" | "on-failure"
  ): Promise<Record<string, unknown>> {
    if (input.resumeSessionId) {
      try {
        return await client.request<Record<string, unknown>>("thread/resume", {
          threadId: input.resumeSessionId,
          cwd: input.cwd,
          model: input.model ?? null,
          approvalPolicy,
          sandbox: this.sandboxMode
        });
      } catch (error) {
        if (!isStaleCodexThreadError(error)) {
          throw error;
        }
      }
    }

    return await client.request<Record<string, unknown>>("thread/start", {
      cwd: input.cwd,
      model: input.model ?? null,
      approvalPolicy,
      sandbox: this.sandboxMode,
      experimentalRawEvents: false
    });
  }
}

export class CodexAppServerProvider implements ProviderAdapter {
  name = "codex" as const;
  runnerMode = "codex_app_server" as const;

  constructor(
    private readonly options: { runner?: CodexAppServerRunner; gateway?: AgentDialogGatewayConfig } = {}
  ) {}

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
    const reasoningSnapshots = new Map<string, string>();
    const runner = this.options.runner ?? new SpawnCodexAppServerRunner({ gateway: this.options.gateway });
    const prompt = appendAttachmentContext(
      prependWorkspaceSystemPrompt(input.text, input.workspaceSystemPrompt),
      input.attachments
    );

    for await (const event of runner.run({
      prompt,
      cwd: input.workspacePath,
      model: input.model,
      permissionMode: input.permissionMode,
      resumeSessionId: input.externalSessionId ?? null,
      abortSignal: input.abortSignal,
      requestApproval: input.requestApproval,
      ...(input.stateRoot ? { stateRoot: input.stateRoot } : {})
    })) {
      if (event.type === "error" && !extractWillRetry(event.params)) {
        throw new Error(extractErrorMessage(event.params) ?? "CODEX_APP_SERVER_TURN_FAILED");
      }

      if (event.type === "turn/interrupted") {
        interrupted = true;
        break;
      }

      const nextExternalSessionId = extractExternalSessionId(event);
      if (nextExternalSessionId) {
        externalSessionId = nextExternalSessionId;
      }

      const status = extractStatusPayload(event, input.model);
      if (status) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "status",
          payload: status
        });
      }

      const reasoning = extractReasoningDeltaEvent(event, reasoningSnapshots);
      if (reasoning) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "reasoning.delta",
          payload: reasoning
        });
      }

      const toolStarted = extractToolStartedEvent(event);
      if (toolStarted) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "tool.started",
          payload: toolStarted
        });
      }

      const toolOutput = extractToolOutputEvent(event);
      if (toolOutput) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "tool.output",
          payload: toolOutput
        });
      }

      const fileChanges = extractFileChangedEvents(event);
      for (const fileChange of fileChanges) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "file_changed",
          payload: fileChange
        });
      }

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

export function buildCodexGatewayEnv(gateway: AgentDialogGatewayConfig | undefined): NodeJS.ProcessEnv {
  const env = deriveProviderEnv(gateway);
  return {
    ...(env.CODEX_OPENAI_BASE_URL ? { CODEX_OPENAI_BASE_URL: env.CODEX_OPENAI_BASE_URL } : {}),
    ...(env.OPENAI_BASE_URL ? { OPENAI_BASE_URL: env.OPENAI_BASE_URL } : {}),
    ...(env.OPENAI_API_BASE_URL ? { OPENAI_API_BASE_URL: env.OPENAI_API_BASE_URL } : {}),
    ...(env.OPENAI_API_KEY ? { OPENAI_API_KEY: env.OPENAI_API_KEY } : {}),
    ...(env.OPENAI_REQUEST_TIMEOUT_MS ? { OPENAI_REQUEST_TIMEOUT_MS: env.OPENAI_REQUEST_TIMEOUT_MS } : {})
  };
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

function resolveApprovalPolicyForRun(
  permissionMode: PermissionMode | undefined,
  fallback: "never" | "on-failure"
): "never" | "on-failure" {
  if (permissionMode === "default" || permissionMode === "plan") {
    return "on-failure";
  }
  if (permissionMode === "acceptEdits" || permissionMode === "bypassPermissions") {
    return "never";
  }
  return fallback;
}

export function resolveCodexSandboxMode(value: string | undefined): "read-only" | "workspace-write" | "danger-full-access" {
  if (value === "read-only" || value === "workspace-write" || value === "danger-full-access") {
    return value;
  }
  return "danger-full-access";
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

function isStaleCodexThreadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  return (
    normalized.includes("no rollout found for thread id") ||
    normalized.includes("no thread found") ||
    normalized.includes("thread not found")
  );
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

function extractStatusPayload(
  event: Record<string, unknown>,
  requestedModel?: string
): { model?: string; context?: ReturnType<typeof buildProviderContextUsage> } | null {
  const context = extractCodexContextUsage(event, requestedModel);
  if (!context) {
    return null;
  }
  return {
    ...(requestedModel ? { model: requestedModel } : {}),
    ...(context ? { context } : {})
  };
}

function extractCodexContextUsage(
  event: Record<string, unknown>,
  requestedModel?: string
): ReturnType<typeof buildProviderContextUsage> | undefined {
  if (event.type !== "thread/tokenUsage/updated") {
    return undefined;
  }

  const tokenUsage = asRecord(asRecord(event.params)?.tokenUsage);
  const last = asRecord(tokenUsage?.last);
  const usedTokens = numberFromUnknown(last?.inputTokens);
  if (!usedTokens || usedTokens <= 0) {
    return undefined;
  }

  const modelContextWindow =
    numberFromUnknown(tokenUsage?.modelContextWindow) ??
    resolveModelContextWindow(requestedModel, "codex");
  return buildProviderContextUsage(usedTokens, modelContextWindow);
}

function extractReasoningDeltaEvent(
  event: Record<string, unknown>,
  snapshots: Map<string, string>
): { blockId: string; text: string } | null {
  const deltaByNotification = extractReasoningDeltaFromNotification(event);
  if (deltaByNotification) {
    const previous = snapshots.get(deltaByNotification.blockId) ?? "";
    snapshots.set(deltaByNotification.blockId, previous + deltaByNotification.text);
    return deltaByNotification;
  }

  const snapshot = extractReasoningSnapshotFromItem(event);
  if (!snapshot) {
    return null;
  }
  const previous = snapshots.get(snapshot.blockId) ?? "";
  if (snapshot.text.length === 0 || snapshot.text === previous) {
    return null;
  }

  snapshots.set(snapshot.blockId, snapshot.text);
  if (snapshot.text.startsWith(previous)) {
    const appended = snapshot.text.slice(previous.length);
    if (appended.length > 0) {
      return {
        blockId: snapshot.blockId,
        text: appended
      };
    }
    return null;
  }

  return {
    blockId: snapshot.blockId,
    text: snapshot.text
  };
}

function extractReasoningDeltaFromNotification(
  event: Record<string, unknown>
): { blockId: string; text: string } | null {
  if (event.type !== "item/reasoning/textDelta" && event.type !== "item/reasoning/summaryTextDelta") {
    return null;
  }

  const params = asRecord(event.params);
  const text = textFromUnknown(params?.delta ?? params?.text);
  const blockId =
    stringFromUnknown(params?.itemId) ??
    stringFromUnknown(params?.reasoningId) ??
    stringFromUnknown(params?.id) ??
    "reasoning";

  if (!text || text.length === 0) {
    return null;
  }
  return {
    blockId,
    text
  };
}

function extractReasoningSnapshotFromItem(event: Record<string, unknown>): { blockId: string; text: string } | null {
  if (event.type !== "item/started" && event.type !== "item/completed") {
    return null;
  }
  const item = asRecord(asRecord(event.params)?.item);
  if (!item || normalizeThreadItemType(item.type) !== "reasoning") {
    return null;
  }

  const blockId = stringFromUnknown(item.id);
  const text = joinNonEmpty([
    arrayToText(asArray(item.summary)),
    arrayToText(asArray(item.content)),
    textFromUnknown(item.text)
  ]);
  if (!blockId || !text) {
    return null;
  }
  return {
    blockId,
    text
  };
}

function extractToolStartedEvent(
  event: Record<string, unknown>
): { toolCallId: string; name: string; input?: unknown } | null {
  if (event.type !== "item/started") {
    return null;
  }
  const item = asRecord(asRecord(event.params)?.item);
  if (!item) {
    return null;
  }

  return toToolCallStartPayload(item);
}

function extractToolOutputEvent(
  event: Record<string, unknown>
): { toolCallId: string; name: string; output?: string } | null {
  if (event.type !== "item/completed") {
    return null;
  }

  const item = asRecord(asRecord(event.params)?.item);
  if (!item) {
    return null;
  }

  const start = toToolCallStartPayload(item);
  if (!start) {
    return null;
  }

  const status = normalizeItemStatus(item.status);
  if (status === "in_progress" || status === "running") {
    return null;
  }

  const output = buildToolOutput(item, start.name);
  return {
    toolCallId: start.toolCallId,
    name: start.name,
    ...(output ? { output } : {})
  };
}

function extractFileChangedEvents(
  event: Record<string, unknown>
): Array<{ path: string; changeType: "created" | "updated" | "deleted" }> {
  if (event.type !== "item/completed") {
    return [];
  }
  const item = asRecord(asRecord(event.params)?.item);
  if (!item || normalizeThreadItemType(item.type) !== "file_change") {
    return [];
  }

  const changes = asArray(item.changes);
  const normalized: Array<{ path: string; changeType: "created" | "updated" | "deleted" }> = [];
  for (const change of changes) {
    const record = asRecord(change);
    const path = stringFromUnknown(record?.path);
    if (!path) {
      continue;
    }
    const kind = normalizeFileChangeKind(record?.kind);
    normalized.push({
      path,
      changeType: kind === "add" ? "created" : kind === "delete" ? "deleted" : "updated"
    });
  }
  return normalized;
}

function toToolCallStartPayload(item: Record<string, unknown>): { toolCallId: string; name: string; input?: unknown } | null {
  const toolCallId = stringFromUnknown(item.id);
  if (!toolCallId) {
    return null;
  }

  const itemType = normalizeThreadItemType(item.type);
  switch (itemType) {
    case "command_execution":
      return {
        toolCallId,
        name: "Bash",
        input: compactRecord({
          cmd: stringFromUnknown(item.command),
          cwd: stringFromUnknown(item.cwd)
        })
      };
    case "file_change":
      return {
        toolCallId,
        name: "Edit",
        input: compactRecord({
          changes: asArray(item.changes)
        })
      };
    case "mcp_tool_call": {
      const server = stringFromUnknown(item.server);
      const tool = stringFromUnknown(item.tool);
      return {
        toolCallId,
        name: server && tool ? `${server}:${tool}` : tool ?? server ?? "mcp_tool",
        input: item.arguments
      };
    }
    case "web_search":
      return {
        toolCallId,
        name: "WebSearch",
        input: compactRecord({
          query: stringFromUnknown(item.query)
        })
      };
    case "image_view":
      return {
        toolCallId,
        name: "ViewImage",
        input: compactRecord({
          path: stringFromUnknown(item.path)
        })
      };
    case "collab_agent_tool_call":
      return {
        toolCallId,
        name: stringFromUnknown(item.tool) ?? "collab_tool",
        input: compactRecord({
          prompt: stringFromUnknown(item.prompt),
          receiverThreadIds: asArray(item.receiverThreadIds)
        })
      };
    default:
      return null;
  }
}

function buildToolOutput(item: Record<string, unknown>, toolName: string): string | null {
  const itemType = normalizeThreadItemType(item.type);
  const status = normalizeItemStatus(item.status);
  switch (itemType) {
    case "command_execution": {
      const command = stringFromUnknown(item.command);
      const aggregatedOutput = stringFromUnknown(item.aggregatedOutput ?? item.aggregated_output);
      const exitCode = numberFromUnknown(item.exitCode ?? item.exit_code);
      const blocks = joinNonEmpty([
        command ? `$ ${command}` : null,
        aggregatedOutput,
        exitCode !== undefined ? `(exit code ${exitCode})` : null,
        status && status !== "completed" ? `status: ${status}` : null
      ]);
      return blocks || null;
    }
    case "file_change": {
      const lines = asArray(item.changes)
        .map((change) => {
          const record = asRecord(change);
          const path = stringFromUnknown(record?.path);
          if (!path) {
            return null;
          }
          const kind = normalizeFileChangeKind(record?.kind);
          return `${kind}: ${path}`;
        })
        .filter((line): line is string => !!line);
      const prefix =
        status === "completed"
          ? "File changes applied"
          : status === "declined"
            ? "File changes declined"
            : "File changes result";
      return joinNonEmpty([prefix, lines.join("\n")]) || null;
    }
    case "mcp_tool_call": {
      const result = item.result;
      if (result !== null && result !== undefined) {
        if (typeof result === "string") {
          return result;
        }
        try {
          return JSON.stringify(result, null, 2);
        } catch {
          return String(result);
        }
      }
      const errorMessage = stringFromUnknown(asRecord(item.error)?.message);
      return errorMessage ?? (status ? `status: ${status}` : `${toolName} completed`);
    }
    case "web_search": {
      const action = item.action;
      if (action && typeof action === "object") {
        try {
          return JSON.stringify(action, null, 2);
        } catch {
          return "web search completed";
        }
      }
      return status ? `status: ${status}` : "web search completed";
    }
    case "image_view":
      return stringFromUnknown(item.path) ?? (status ? `status: ${status}` : "image viewed");
    case "collab_agent_tool_call": {
      const agentsStates = item.agentsStates;
      if (agentsStates && typeof agentsStates === "object") {
        try {
          return JSON.stringify(agentsStates, null, 2);
        } catch {
          return status ? `status: ${status}` : "collab tool completed";
        }
      }
      return status ? `status: ${status}` : "collab tool completed";
    }
    default:
      return status ? `status: ${status}` : null;
  }
}

function arrayToText(values: unknown[]): string | null {
  const text = values.map((value) => textFromUnknown(value)).filter((value): value is string => !!value).join("\n");
  return text.length > 0 ? text : null;
}

function normalizeThreadItemType(value: unknown): string | null {
  const raw = stringFromUnknown(value);
  if (!raw) {
    return null;
  }
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase();
}

function normalizeItemStatus(value: unknown): string | null {
  return normalizeThreadItemType(value);
}

function normalizeFileChangeKind(value: unknown): "add" | "delete" | "update" {
  if (value === "add" || value === "delete" || value === "update") {
    return value;
  }
  const type = stringFromUnknown(asRecord(value)?.type);
  if (type === "add" || type === "delete" || type === "update") {
    return type;
  }
  return "update";
}

function compactRecord(value: Record<string, unknown>): Record<string, unknown> | undefined {
  const entries = Object.entries(value).filter(([, current]) => {
    if (current === undefined || current === null) {
      return false;
    }
    if (typeof current === "string") {
      return current.length > 0;
    }
    if (Array.isArray(current)) {
      return current.length > 0;
    }
    return true;
  });
  if (entries.length === 0) {
    return undefined;
  }
  return Object.fromEntries(entries);
}

function stringFromUnknown(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberFromUnknown(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function joinNonEmpty(values: Array<string | null | undefined>): string {
  return values.filter((value): value is string => !!value && value.trim().length > 0).join("\n");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toMetadataRecord(value: unknown): Record<string, unknown> | undefined {
  const record = asRecord(value);
  return record ?? undefined;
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
