import { describe, expect, it } from "vitest";
import {
  CodexAppServerProvider,
  type CodexAppServerRunner
} from "../../src/providers/codex-app-server-provider";

function events(values: Record<string, unknown>[]): AsyncIterable<Record<string, unknown>> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const value of values) {
        yield value;
      }
    }
  };
}

describe("CodexAppServerProvider", () => {
  it("normalizes codex app-server events into agent events", async () => {
    const runner: CodexAppServerRunner = {
      run: () =>
        events([
          { type: "thread.started", thread_id: "thread_1" },
          { type: "turn.started", turn_id: "turn_1" },
          { type: "item/agentMessage/delta", params: { delta: "真实 Codex " } },
          { type: "item/completed", params: { item: { type: "agent_message", text: "真实 Codex 回复" } } },
          { type: "turn/completed", params: { turn: { id: "turn_1" } } }
        ])
    };
    const provider = new CodexAppServerProvider({ runner });

    const normalized = [];
    for await (const event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      text: "hello",
      workspacePath: "/tmp/project"
    })) {
      normalized.push(event);
    }

    expect(normalized.map((event) => event.type)).toEqual([
      "turn.started",
      "message.user",
      "assistant.delta",
      "assistant.message",
      "turn.completed"
    ]);
    expect(normalized[3]).toMatchObject({
      type: "assistant.message",
      payload: {
        text: "真实 Codex 回复",
        externalSessionId: "thread_1"
      }
    });
  });

  it("passes provider external session id to app-server runner", async () => {
    const calls: Array<{ prompt: string; cwd: string; resumeSessionId?: string | null }> = [];
    const runner: CodexAppServerRunner = {
      run: (input) => {
        calls.push(input);
        return events([{ type: "turn/completed", params: { turn: { id: "turn_1" } } }]);
      }
    };
    const provider = new CodexAppServerProvider({ runner });

    for await (const _event of provider.run({
      messageId: "msg_2",
      runId: "run_2",
      sessionId: "adlg_1",
      externalSessionId: "thread_1",
      text: "继续",
      workspacePath: "/workspace/projects/project_1"
    })) {
      // drain
    }

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      prompt: "继续",
      cwd: "/workspace/projects/project_1",
      resumeSessionId: "thread_1"
    });
  });

  it("throws when app-server emits non-retryable error", async () => {
    const runner: CodexAppServerRunner = {
      run: () =>
        events([
          { type: "thread.started", thread_id: "thread_1" },
          {
            type: "error",
            params: {
              willRetry: false,
              error: {
                message: "permission denied"
              }
            }
          }
        ])
    };
    const provider = new CodexAppServerProvider({ runner });

    const consume = async () => {
      for await (const _event of provider.run({
        messageId: "msg_3",
        runId: "run_3",
        sessionId: "adlg_1",
        text: "失败场景",
        workspacePath: "/tmp/project"
      })) {
        // drain
      }
    };

    await expect(consume()).rejects.toThrow("permission denied");
  });
});
