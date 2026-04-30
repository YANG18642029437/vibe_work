import type { AgentProvider, ProviderSession, ProviderStartOptions, UserPrompt } from "./types.js";
import type { BridgeEvent, BridgeToolResult } from "../events/bridge-event.js";
import { nowIso } from "../events/bridge-event.js";
import { MessageQueue } from "../sessions/message-queue.js";

export interface ClaudeQueryRequest {
  prompt: AsyncIterable<string>;
  options: {
    cwd: string;
    resume?: string;
    model?: string;
    includePartialMessages: boolean;
    abortController: AbortController;
  };
}

export type ClaudeQueryFunction = (request: ClaudeQueryRequest) => AsyncIterable<unknown> | Promise<AsyncIterable<unknown>>;

interface ClaudeProviderOptions {
  query?: ClaudeQueryFunction;
}

export class ClaudeProvider implements AgentProvider {
  readonly name = "claude" as const;
  private readonly queryOverride?: ClaudeQueryFunction;

  constructor(options: ClaudeProviderOptions = {}) {
    this.queryOverride = options.query;
  }

  async start(options: ProviderStartOptions): Promise<ProviderSession> {
    const query = this.queryOverride ?? (await loadClaudeQuery());
    return new ClaudeProviderSession(query, options);
  }
}

class ClaudeProviderSession implements ProviderSession {
  readonly events: AsyncIterable<BridgeEvent>;
  externalSessionId?: string;
  private readonly eventsQueue = new MessageQueue<BridgeEvent>();
  private readonly promptQueue = new MessageQueue<string>();
  private readonly abortController = new AbortController();
  private readonly options: ProviderStartOptions;
  private readonly pumpDone: Promise<void>;
  private closed = false;

  constructor(query: ClaudeQueryFunction, options: ProviderStartOptions) {
    this.options = options;
    this.externalSessionId = options.externalSessionId;
    this.events = this.eventsQueue.generator();
    this.pumpDone = this.startQuery(query);
  }

  async send(message: UserPrompt): Promise<void> {
    if (this.closed) throw new Error("claude provider session is closed");
    this.eventsQueue.push({
      type: "run_started",
      sessionId: this.options.sessionId,
      runId: `run-${message.messageId}`,
      timestamp: nowIso()
    });
    this.promptQueue.push(message.text);
  }

  async interrupt(): Promise<void> {
    this.abortController.abort();
  }

  isAlive(): boolean {
    return !this.closed && !this.abortController.signal.aborted;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.promptQueue.close();
    this.abortController.abort();
    await this.pumpDone.catch(() => undefined);
    this.eventsQueue.close();
  }

  private async startQuery(query: ClaudeQueryFunction): Promise<void> {
    try {
      const iterable = await query({
        prompt: this.promptQueue.generator(),
        options: {
          cwd: this.options.workspacePath,
          resume: this.externalSessionId,
          model: this.options.config.defaultModel,
          includePartialMessages: true,
          abortController: this.abortController
        }
      });
      for await (const message of iterable) {
        for (const event of this.mapMessage(message)) {
          if (event.type === "session_started" && event.externalSessionId) {
            this.externalSessionId = event.externalSessionId;
          }
          this.eventsQueue.push(event);
        }
      }
    } catch (error) {
      if (!this.closed && !this.abortController.signal.aborted) {
        this.eventsQueue.push({
          type: "error",
          sessionId: this.options.sessionId,
          message: error instanceof Error ? error.message : String(error),
          timestamp: nowIso()
        });
      }
    }
  }

  private mapMessage(message: unknown): BridgeEvent[] {
    if (!isRecord(message)) return [];
    const type = stringValue(message.type).toLowerCase();
    const timestamp = stringValue(message.timestamp) || nowIso();
    const sessionId = this.options.sessionId;
    const runId = `run-${stringValue(message.messageId ?? message.message_id) || "claude"}`;

    const externalSessionId = stringValue(message.session_id ?? message.sessionId);
    if (externalSessionId) {
      const event: BridgeEvent = {
        type: "session_started",
        sessionId,
        provider: "claude",
        runnerMode: "claude_sdk",
        externalSessionId,
        timestamp
      };
      if (type === "system") return [event];
    }

    if (type === "assistant" || type === "partial_assistant") {
      return contentBlocks(message.message ?? message).flatMap((block) => this.mapContentBlock(block, runId, timestamp));
    }

    if (type === "result") {
      const subtype = stringValue(message.subtype);
      if (subtype && subtype !== "success") {
        return [{ type: "error", sessionId, runId, message: subtype, timestamp }];
      }
      return [{ type: "complete", sessionId, runId, externalSessionId: this.externalSessionId, timestamp }];
    }

    if (type === "error") {
      return [{ type: "error", sessionId, runId, message: stringValue(message.message ?? message.error) || "claude error", timestamp }];
    }

    return [];
  }

  private mapContentBlock(block: Record<string, unknown>, runId: string, timestamp: string): BridgeEvent[] {
    const blockType = stringValue(block.type).toLowerCase();
    const sessionId = this.options.sessionId;
    if (blockType === "text") {
      const text = stringValue(block.text);
      return text ? [{ type: "assistant_message", sessionId, runId, text, timestamp }] : [];
    }
    if (blockType === "thinking") {
      const text = stringValue(block.thinking);
      return text ? [{ type: "reasoning", sessionId, runId, text, timestamp }] : [];
    }
    if (blockType === "tool_use") {
      return [
        {
          type: "tool_started",
          sessionId,
          runId,
          toolCallId: stringValue(block.id) || "tool-unknown",
          toolName: stringValue(block.name) || "Tool",
          input: block.input ?? {},
          timestamp
        }
      ];
    }
    if (blockType === "tool_result") {
      const result: BridgeToolResult = {
        output: stringValue(block.content) || undefined,
        raw: this.options.config.includeRawEvents ? block : undefined
      };
      return [
        {
          type: "tool_output",
          sessionId,
          runId,
          toolCallId: stringValue(block.tool_use_id ?? block.toolUseId) || "tool-unknown",
          toolName: "Tool",
          result,
          isError: block.is_error === true,
          timestamp
        }
      ];
    }
    return [];
  }
}

async function loadClaudeQuery(): Promise<ClaudeQueryFunction> {
  const mod = (await import("@anthropic-ai/claude-agent-sdk")) as { query?: ClaudeQueryFunction };
  if (typeof mod.query !== "function") {
    throw new Error("@anthropic-ai/claude-agent-sdk does not export query()");
  }
  return mod.query;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function contentBlocks(source: unknown): Array<Record<string, unknown>> {
  if (!isRecord(source)) return [];
  const content = source.content;
  if (!Array.isArray(content)) return [];
  return content.filter(isRecord);
}
