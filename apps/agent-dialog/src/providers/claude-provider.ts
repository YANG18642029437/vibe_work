import { query, type PermissionMode, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { mkdir } from "node:fs/promises";
import { createEvent } from "../events/agent-event";
import { providerStateDirs } from "../sessions/runtime-state-store";
import type { ProviderAdapter, ProviderUserMessage } from "./provider-adapter";

export type ClaudeQueryFactory = (input: {
  prompt: string;
  cwd: string;
  abortController: AbortController;
  permissionMode: PermissionMode;
  resumeSessionId?: string | null;
}) => AsyncIterable<SDKMessage>;

export class ClaudeProvider implements ProviderAdapter {
  name = "claude" as const;
  runnerMode = "claude_sdk" as const;

  constructor(private readonly options: { queryFactory?: ClaudeQueryFactory } = {}) {}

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
    const startedToolCallIds = new Set<string>();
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
    }

    if (input.abortSignal) {
      if (input.abortSignal.aborted) {
        onAbort();
      } else {
        input.abortSignal.addEventListener("abort", onAbort, { once: true });
      }
    }

    const messages = this.createQuery(input, abortController);

    try {
      for await (const message of messages) {
        externalSessionId = externalSessionId ?? sessionIdFromMessage(message);

        for (const reasoning of extractClaudeReasoningEvents(message, reasoningSnapshots)) {
          yield createEvent({
            sessionId: input.sessionId,
            runId: input.runId,
            type: "reasoning.delta",
            payload: reasoning
          });
        }

        for (const toolStart of extractClaudeToolStartedEvents(message)) {
          if (startedToolCallIds.has(toolStart.toolCallId)) {
            continue;
          }
          startedToolCallIds.add(toolStart.toolCallId);
          yield createEvent({
            sessionId: input.sessionId,
            runId: input.runId,
            type: "tool.started",
            payload: toolStart
          });
        }

        for (const toolOutput of extractClaudeToolOutputEvents(message, toolOutputSnapshots)) {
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

  private createQuery(input: ProviderUserMessage, abortController: AbortController): AsyncIterable<SDKMessage> {
    if (this.options.queryFactory) {
      return this.options.queryFactory({
        prompt: input.text,
        cwd: input.workspacePath,
        abortController,
        permissionMode: resolveClaudePermissionMode(process.env.CLAUDE_PERMISSION_MODE),
        resumeSessionId: input.externalSessionId ?? null
      });
    }

    return query({
      prompt: input.text,
      options: {
        cwd: input.workspacePath,
        resume: input.externalSessionId ?? undefined,
        abortController,
        includePartialMessages: true,
        permissionMode: resolveClaudePermissionMode(process.env.CLAUDE_PERMISSION_MODE),
        env: {
          ...process.env,
          ...(input.stateRoot ? toProviderEnv(input.stateRoot) : {}),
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
          events.push({
            toolCallId,
            name,
            ...(block.input !== undefined ? { input: block.input } : {})
          });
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
        events.push({
          toolCallId,
          name,
          ...(block.input !== undefined ? { input: block.input } : {})
        });
      }
    }
  }

  return events;
}

function extractClaudeToolOutputEvents(
  message: SDKMessage,
  snapshots: Map<string, string>
): Array<{ toolCallId: string; name: string; output: string }> {
  const events: Array<{ toolCallId: string; name: string; output: string }> = [];
  const record = message as Record<string, unknown>;

  const appendOutput = (toolCallId: string, output: string, name = "tool") => {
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
      events.push({ toolCallId, name, output: appended });
      return;
    }
    events.push({ toolCallId, name, output });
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
      const output = textFromUnknown(block.content ?? block.text);
      if (!output) {
        continue;
      }
      appendOutput(toolCallId, output, stringFromUnknown(block.name) ?? "tool");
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

function numberFromUnknown(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return error.message === "ABORTED" || error.message.toLowerCase().includes("abort");
}
