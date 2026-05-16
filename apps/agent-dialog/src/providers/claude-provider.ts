import { query, type CanUseTool, type PermissionMode, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { access, copyFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { prependWorkspaceSystemPrompt } from "../agent-instructions/workspace-system-prompt";
import { deriveProviderEnv, type AgentDialogGatewayConfig } from "../config";
import { createEvent } from "../events/agent-event";
import { providerStateDirs } from "../sessions/runtime-state-store";
import { appendAttachmentContext } from "../uploads/uploaded-file";
import { buildProviderContextUsage, resolveModelContextWindow } from "./context-usage";
import type {
  ProviderAdapter,
  ProviderApprovalDecision,
  ProviderApprovalRequest,
  ProviderUserMessage
} from "./provider-adapter";

const CLAUDE_TOOL_NAME_ALIASES: Record<string, string> = {
  bash: "Bash",
  edit: "Edit",
  websearch: "WebSearch",
  web_search: "WebSearch",
  webfetch: "WebFetch",
  web_fetch: "WebFetch",
  viewimage: "ViewImage",
  view_image: "ViewImage",
  writestdin: "WriteStdin",
  write_stdin: "WriteStdin",
  updateplan: "UpdatePlan",
  update_plan: "UpdatePlan",
};

export type ClaudeQueryFactory = (input: {
  prompt: string;
  cwd: string;
  model?: string;
  abortController: AbortController;
  permissionMode: PermissionMode;
  resumeSessionId?: string | null;
  requestApproval?: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>;
}) => AsyncIterable<SDKMessage>;

export class ClaudeProvider implements ProviderAdapter {
  name = "claude" as const;
  runnerMode = "claude_sdk" as const;

  constructor(
    private readonly options: { queryFactory?: ClaudeQueryFactory; gateway?: AgentDialogGatewayConfig } = {}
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
    let streamedText = "";
    let externalSessionId = input.externalSessionId ?? null;
    const reasoningSnapshots = new Map<string, string>();
    const startedToolCalls = new Map<string, { name: string; input?: unknown }>();
    const toolOutputSnapshots = new Map<string, string>();
    const abortController = new AbortController();
    let interrupted = false;
    const onAbort = () => {
      interrupted = true;
      abortController.abort();
    };
    await mkdir(input.workspacePath, { recursive: true });
    if (input.stateRoot) {
      const dirs = providerStateDirs(input.stateRoot);
      await mkdir(dirs.codex, { recursive: true });
      await mkdir(dirs.claude, { recursive: true });
      await mkdir(dirs.yep, { recursive: true });
      await ensureClaudeConfigInitialized(input.stateRoot);
    }

    if (input.abortSignal) {
      if (input.abortSignal.aborted) {
        onAbort();
      } else {
        input.abortSignal.addEventListener("abort", onAbort, { once: true });
      }
    }

    try {
      let resumeSessionId = input.externalSessionId ?? null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const messages = this.createQuery(input, abortController, resumeSessionId);
          for await (const message of messages) {
            const nextExternalSessionId = sessionIdFromMessage(message);
            if (nextExternalSessionId) {
              externalSessionId = nextExternalSessionId;
            }

            const status = extractClaudeStatusPayload(message, input.model);
            if (status) {
              yield createEvent({
                sessionId: input.sessionId,
                runId: input.runId,
                type: "status",
                payload: status
              });
            }

            for (const reasoning of extractClaudeReasoningEvents(message, reasoningSnapshots)) {
              yield createEvent({
                sessionId: input.sessionId,
                runId: input.runId,
                type: "reasoning.delta",
                payload: reasoning
              });
            }

            for (const toolStart of extractClaudeToolStartedEvents(message)) {
              const previous = startedToolCalls.get(toolStart.toolCallId);
              if (sameToolCallStart(previous, toolStart)) {
                continue;
              }
              startedToolCalls.set(toolStart.toolCallId, {
                name: toolStart.name,
                ...(toolStart.input !== undefined ? { input: toolStart.input } : {}),
              });
              yield createEvent({
                sessionId: input.sessionId,
                runId: input.runId,
                type: "tool.started",
                payload: toolStart
              });
            }

            for (const toolOutput of extractClaudeToolOutputEvents(message, toolOutputSnapshots, startedToolCalls)) {
              yield createEvent({
                sessionId: input.sessionId,
                runId: input.runId,
                type: "tool.output",
                payload: toolOutput
              });
            }

            const delta = extractClaudeDelta(message);
            if (delta) {
              streamedText += delta;
              yield createEvent({
                sessionId: input.sessionId,
                runId: input.runId,
                type: "assistant.delta",
                payload: {
                  text: delta
                }
              });
            }

            const assistantMessage = extractClaudeAssistantMessage(message);
            if (assistantMessage) {
              assistantText = assistantMessage;
            }
          }
          break;
        } catch (error) {
          if (attempt === 0 && resumeSessionId && isStaleClaudeConversationError(error)) {
            resumeSessionId = null;
            externalSessionId = null;
            continue;
          }
          throw error;
        }
      }
    } catch (error) {
      if (!isAbortError(error)) {
        throw error;
      }
      interrupted = true;
    } finally {
      if (input.abortSignal) {
        input.abortSignal.removeEventListener("abort", onAbort);
      }
    }

    if (assistantText.length === 0) {
      assistantText = streamedText;
    }

    if (assistantText.length > 0) {
      if (streamedText.length === 0) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.delta",
          payload: {
            text: assistantText
          }
        });
      }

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

  private createQuery(
    input: ProviderUserMessage,
    abortController: AbortController,
    resumeSessionId = input.externalSessionId ?? null
  ): AsyncIterable<SDKMessage> {
    const permissionMode = resolveClaudePermissionModeForRun(
      input.permissionMode,
      process.env.CLAUDE_PERMISSION_MODE
    );
    const model = resolveClaudeModel(input.model, this.options.gateway);
    const prompt = appendAttachmentContext(
      prependWorkspaceSystemPrompt(input.text, input.workspaceSystemPrompt),
      input.attachments
    );
    const requestApproval = input.requestApproval
      ? createClaudeApprovalAdapter(permissionMode, input.requestApproval)
      : undefined;
    if (this.options.queryFactory) {
      return this.options.queryFactory({
        prompt,
        cwd: input.workspacePath,
        model,
        abortController,
        permissionMode,
        resumeSessionId,
        requestApproval
      });
    }

    const gatewayEnv = buildClaudeGatewayEnv(this.options.gateway);
    return query({
      prompt,
      options: {
        cwd: input.workspacePath,
        ...(model ? { model } : {}),
        resume: resumeSessionId ?? undefined,
        abortController,
        includePartialMessages: true,
        permissionMode,
        canUseTool: requestApproval
          ? createClaudeCanUseToolCallback(requestApproval)
          : undefined,
        env: {
          ...process.env,
          ...(input.stateRoot ? toProviderEnv(input.stateRoot) : {}),
          ...gatewayEnv,
          CLAUDE_AGENT_SDK_CLIENT_APP: "vibe-work-agent-dialog/0.1.0"
        }
      }
    });
  }
}

function toProviderEnv(stateRoot: string) {
  const dirs = providerStateDirs(stateRoot);
  return {
    CODEX_HOME: dirs.codex,
    CLAUDE_CONFIG_DIR: dirs.claude,
    YEP_ANYWHERE_DATA_DIR: dirs.yep
  };
}

export async function ensureClaudeConfigInitialized(
  stateRoot: string,
  sourceConfigDir = process.env.VIBE_WORK_CLAUDE_SOURCE_CONFIG_DIR || join(homedir(), ".claude")
): Promise<void> {
  const dirs = providerStateDirs(stateRoot);
  await mkdir(dirs.claude, { recursive: true });

  const targetSettings = join(dirs.claude, "settings.json");
  if (await fileExists(targetSettings)) {
    return;
  }

  const sourceSettings = join(sourceConfigDir, "settings.json");
  if (resolve(sourceSettings) === resolve(targetSettings) || !(await fileExists(sourceSettings))) {
    return;
  }

  // Local fakeSandbox isolates CLAUDE_CONFIG_DIR per project; copy host settings so Claude keeps its auth/proxy env.
  await copyFile(sourceSettings, targetSettings);
}

function resolveClaudePermissionMode(value: string | undefined): PermissionMode {
  if (
    value === "default" ||
    value === "acceptEdits" ||
    value === "bypassPermissions" ||
    value === "plan" ||
    value === "dontAsk" ||
    value === "auto"
  ) {
    return value;
  }
  return "dontAsk";
}

function resolveClaudeModel(
  requestedModel: ProviderUserMessage["model"],
  gateway: AgentDialogGatewayConfig | undefined
): string | undefined {
  const model = (requestedModel ?? "").trim();
  if (model.length > 0) {
    return model;
  }
  const fallback = gateway?.anthropicDefaultModel?.trim();
  return fallback && fallback.length > 0 ? fallback : undefined;
}

export function buildClaudeGatewayEnv(gateway: AgentDialogGatewayConfig | undefined): NodeJS.ProcessEnv {
  const env = deriveProviderEnv(gateway);
  return {
    ...(env.ANTHROPIC_BASE_URL ? { ANTHROPIC_BASE_URL: env.ANTHROPIC_BASE_URL } : {}),
    ...(env.ANTHROPIC_AUTH_TOKEN ? { ANTHROPIC_AUTH_TOKEN: env.ANTHROPIC_AUTH_TOKEN } : {})
  };
}

function resolveClaudePermissionModeForRun(
  permissionMode: ProviderUserMessage["permissionMode"],
  envValue: string | undefined
): PermissionMode {
  if (
    permissionMode === "default" ||
    permissionMode === "acceptEdits" ||
    permissionMode === "bypassPermissions" ||
    permissionMode === "plan"
  ) {
    return permissionMode;
  }
  return resolveClaudePermissionMode(envValue);
}

function isStaleClaudeConversationError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  return normalized.includes("no conversation found with session id");
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function extractClaudeDelta(message: SDKMessage): string | null {
  const record = message as Record<string, unknown>;
  if (record.type !== "stream_event") {
    return null;
  }

  const event = asRecord(record.event);
  if (event?.type !== "content_block_delta") {
    return null;
  }

  const delta = asRecord(event.delta);
  if (delta?.type === "text_delta") {
    return textFromUnknown(delta.text);
  }
  return null;
}

function extractClaudeAssistantMessage(message: SDKMessage): string | null {
  const record = message as Record<string, unknown>;
  if (record.type !== "assistant") {
    return null;
  }

  return textFromUnknown(asRecord(record.message)?.content);
}

function extractClaudeReasoningEvents(
  message: SDKMessage,
  snapshots: Map<string, string>
): Array<{ blockId: string; text: string }> {
  const events: Array<{ blockId: string; text: string }> = [];
  const record = message as Record<string, unknown>;

  if (record.type === "stream_event") {
    const event = asRecord(record.event);
    if (event?.type === "content_block_delta") {
      const delta = asRecord(event.delta);
      if (delta?.type === "thinking_delta") {
        const blockId = `thinking_${numberFromUnknown(event.index) ?? 0}`;
        const text = textFromUnknown(delta.thinking);
        if (text && text.length > 0) {
          const previous = snapshots.get(blockId) ?? "";
          snapshots.set(blockId, previous + text);
          events.push({ blockId, text });
        }
      }
    }
  }

  if (record.type === "assistant") {
    const messageRecord = asRecord(record.message);
    for (const block of asArray(messageRecord?.content)) {
      const contentBlock = asRecord(block);
      if (contentBlock?.type !== "thinking") {
        continue;
      }
      const blockId = stringFromUnknown(contentBlock.id) ?? `thinking_${events.length}`;
      const text = textFromUnknown(contentBlock.thinking ?? contentBlock.text ?? contentBlock.content);
      if (!text || text.length === 0) {
        continue;
      }
      const previous = snapshots.get(blockId) ?? "";
      if (text === previous) {
        continue;
      }
      snapshots.set(blockId, text);
      if (text.startsWith(previous) && previous.length > 0) {
        const appended = text.slice(previous.length);
        if (appended.length > 0) {
          events.push({ blockId, text: appended });
        }
      } else {
        events.push({ blockId, text });
      }
    }
  }

  return events;
}

function extractClaudeToolStartedEvents(
  message: SDKMessage
): Array<{ toolCallId: string; name: string; input?: unknown }> {
  const events: Array<{ toolCallId: string; name: string; input?: unknown }> = [];
  const record = message as Record<string, unknown>;

  if (record.type === "stream_event") {
    const event = asRecord(record.event);
    if (event?.type === "content_block_start") {
      const block = asRecord(event.content_block);
      if (block?.type === "tool_use") {
        const toolCallId = stringFromUnknown(block.id);
        const name = stringFromUnknown(block.name);
        if (toolCallId && name) {
          const normalized = normalizeClaudeToolStart(toolCallId, name, block.input);
          events.push(normalized);
        }
      }
    }
  }

  if (record.type === "assistant") {
    const messageRecord = asRecord(record.message);
    for (const raw of asArray(messageRecord?.content)) {
      const block = asRecord(raw);
      if (block?.type !== "tool_use") {
        continue;
      }
      const toolCallId = stringFromUnknown(block.id);
      const name = stringFromUnknown(block.name);
      if (toolCallId && name) {
        const normalized = normalizeClaudeToolStart(toolCallId, name, block.input);
        events.push(normalized);
      }
    }
  }

  return events;
}

function extractClaudeToolOutputEvents(
  message: SDKMessage,
  snapshots: Map<string, string>,
  startedToolCalls: Map<string, { name: string; input?: unknown }>
): Array<{ toolCallId: string; name: string; output: string }> {
  const events: Array<{ toolCallId: string; name: string; output: string }> = [];
  const record = message as Record<string, unknown>;

  const appendOutput = (toolCallId: string, output: string, name?: string) => {
    const previous = snapshots.get(toolCallId) ?? "";
    if (output.length === 0 || output === previous) {
      return;
    }
    snapshots.set(toolCallId, output);
    if (output.startsWith(previous) && previous.length > 0) {
      const appended = output.slice(previous.length);
      if (appended.length === 0) {
        return;
      }
      events.push({ toolCallId, name: name ?? "tool", output: appended });
      return;
    }
    events.push({ toolCallId, name: name ?? "tool", output });
  };

  const appendFromContentArray = (content: unknown) => {
    for (const raw of asArray(content)) {
      const block = asRecord(raw);
      if (block?.type !== "tool_result") {
        continue;
      }
      const toolCallId = stringFromUnknown(block.tool_use_id ?? block.toolUseId ?? block.id);
      if (!toolCallId) {
        continue;
      }
      const output = renderClaudeToolOutput(block.content ?? block.text);
      if (!output) {
        continue;
      }
      const started = startedToolCalls.get(toolCallId);
      appendOutput(toolCallId, output, started?.name ?? canonicalizeClaudeToolName(stringFromUnknown(block.name) ?? "tool"));
    }
  };

  if (record.type === "stream_event") {
    const event = asRecord(record.event);
    if (event?.type === "message_delta") {
      appendFromContentArray(event.delta);
    }
  }

  if (record.type === "user") {
    appendFromContentArray(asRecord(record.message)?.content);
  }

  return events;
}

function extractClaudeStatusPayload(
  message: SDKMessage,
  requestedModel?: string
): { model?: string; context?: ReturnType<typeof buildProviderContextUsage> } | null {
  const record = message as Record<string, unknown>;
  let model = requestedModel;
  let usage: Record<string, unknown> | null = null;
  let contextWindow: number | undefined;

  if (record.type === "assistant") {
    const messageRecord = asRecord(record.message);
    model =
      stringFromUnknown(messageRecord?.model) ??
      stringFromUnknown(record.model) ??
      requestedModel;
    usage = asRecord(messageRecord?.usage);
  } else if (record.type === "result") {
    const modelUsage = asRecord(record.modelUsage ?? record.model_usage);
    model = requestedModel ?? inferModelFromModelUsage(modelUsage);
    usage = asRecord(record.usage);
    contextWindow = resolveContextWindowFromModelUsage(modelUsage, model);
  } else {
    return null;
  }

  const context = usage ? extractClaudeContextUsage(usage, model, contextWindow) : undefined;
  if (!model && !context) {
    return null;
  }
  return {
    ...(model ? { model } : {}),
    ...(context ? { context } : {})
  };
}

function extractClaudeContextUsage(
  usage: Record<string, unknown>,
  model?: string,
  contextWindow?: number
): ReturnType<typeof buildProviderContextUsage> | undefined {
  const inputTokens = numberFromUnknown(usage.input_tokens ?? usage.inputTokens) ?? 0;
  const cacheReadTokens = numberFromUnknown(usage.cache_read_input_tokens ?? usage.cacheReadInputTokens) ?? 0;
  const cacheCreationTokens = numberFromUnknown(usage.cache_creation_input_tokens ?? usage.cacheCreationInputTokens) ?? 0;
  const usedTokens = inputTokens + cacheReadTokens + cacheCreationTokens;
  const totalTokens = contextWindow ?? resolveModelContextWindow(model, "claude");
  return buildProviderContextUsage(usedTokens, totalTokens);
}

function inferModelFromModelUsage(modelUsage: Record<string, unknown> | null): string | undefined {
  if (!modelUsage) {
    return undefined;
  }
  return Object.keys(modelUsage).find((key) => key.length > 0);
}

function resolveContextWindowFromModelUsage(
  modelUsage: Record<string, unknown> | null,
  model?: string
): number | undefined {
  if (!modelUsage) {
    return undefined;
  }
  const candidates = [
    ...(model ? [asRecord(modelUsage[model])] : []),
    ...Object.values(modelUsage).map(asRecord)
  ];
  for (const candidate of candidates) {
    const contextWindow = numberFromUnknown(candidate?.contextWindow ?? candidate?.context_window);
    if (contextWindow && contextWindow > 0) {
      return contextWindow;
    }
  }
  return undefined;
}

function sessionIdFromMessage(message: SDKMessage): string | null {
  const record = message as Record<string, unknown>;
  return typeof record.session_id === "string" ? record.session_id : null;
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

function stringFromUnknown(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeClaudeToolStart(
  toolCallId: string,
  rawName: string,
  input: unknown
): { toolCallId: string; name: string; input?: unknown } {
  const name = canonicalizeClaudeToolName(rawName);
  return {
    toolCallId,
    name,
    ...(input !== undefined ? { input } : {}),
  };
}

function canonicalizeClaudeToolName(name: string): string {
  return CLAUDE_TOOL_NAME_ALIASES[name] ?? CLAUDE_TOOL_NAME_ALIASES[name.toLowerCase()] ?? name;
}

function renderClaudeToolOutput(value: unknown): string | null {
  const text = textFromUnknown(value);
  if (text && text.length > 0) {
    return text;
  }
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function createClaudeCanUseToolCallback(
  requestApproval: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>
): CanUseTool {
  return async (toolName, toolInput, options) => {
    const title = options.title ?? `请求使用工具 ${toolName}`;
    const body = [options.description, options.decisionReason]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join("\n");
    const decision = await requestApproval({
      title,
      body: body.length > 0 ? body : undefined,
      kind: inferApprovalKind(toolName),
      metadata: {
        toolName,
        toolUseId: options.toolUseID,
        blockedPath: options.blockedPath,
        decisionReason: options.decisionReason,
        displayName: options.displayName,
        input: toolInput,
        suggestions: options.suggestions
      }
    });

    if (decision === "approved") {
      return {
        behavior: "allow",
        updatedInput: toolInput,
        toolUseID: options.toolUseID,
        decisionClassification: "user_temporary"
      };
    }

    return {
      behavior: "deny",
      message: "Permission denied by user.",
      interrupt: false,
      toolUseID: options.toolUseID,
      decisionClassification: "user_reject"
    };
  };
}

function createClaudeApprovalAdapter(
  permissionMode: PermissionMode,
  requestApproval: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>
): (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision> {
  return async (approval) => {
    if (shouldAutoApproveClaudeTool(permissionMode, approval)) {
      return "approved";
    }
    return requestApproval(approval);
  };
}

function shouldAutoApproveClaudeTool(permissionMode: PermissionMode, approval: ProviderApprovalRequest): boolean {
  if (permissionMode === "bypassPermissions") {
    return true;
  }
  if (permissionMode === "acceptEdits") {
    return approval.kind === "file_change";
  }
  return false;
}

function inferApprovalKind(toolName: string): ProviderApprovalRequest["kind"] {
  const normalized = toolName.toLowerCase();
  if (normalized.includes("edit") || normalized.includes("write") || normalized.includes("patch")) {
    return "file_change";
  }
  if (
    normalized.includes("bash") ||
    normalized.includes("command") ||
    normalized.includes("exec") ||
    normalized.includes("terminal")
  ) {
    return "command_execution";
  }
  return "other";
}

function sameToolCallStart(
  previous: { name: string; input?: unknown } | undefined,
  next: { name: string; input?: unknown }
): boolean {
  if (!previous) {
    return false;
  }
  return previous.name === next.name && stableValue(previous.input) === stableValue(next.input);
}

function stableValue(value: unknown): string {
  if (value === undefined) {
    return "undefined";
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function numberFromUnknown(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return error.message === "ABORTED" || error.message.toLowerCase().includes("abort");
}
