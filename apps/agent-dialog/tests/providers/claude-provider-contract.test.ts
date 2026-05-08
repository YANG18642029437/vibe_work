import { describe, expect, it } from "vitest";
import { ClaudeProvider, type ClaudeQueryFactory } from "../../src/providers/claude-provider";

function messages(values: unknown[]): AsyncIterable<never> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const value of values) {
        yield value as never;
      }
    }
  };
}

describe("ClaudeProvider", () => {
  it("normalizes claude sdk messages into agent events", async () => {
    const queryFactory: ClaudeQueryFactory = () =>
      messages([
        {
          type: "system",
          subtype: "init",
          session_id: "claude_session_1",
          cwd: "/tmp/project"
        },
        {
          type: "stream_event",
          session_id: "claude_session_1",
          event: {
            type: "content_block_delta",
            delta: {
              type: "text_delta",
              text: "真实 Claude "
            }
          }
        },
        {
          type: "stream_event",
          session_id: "claude_session_1",
          event: {
            type: "content_block_delta",
            delta: {
              type: "text_delta",
              text: "回复"
            }
          }
        },
        {
          type: "assistant",
          session_id: "claude_session_1",
          message: {
            role: "assistant",
            content: [
              {
                type: "text",
                text: "真实 Claude 回复"
              }
            ]
          }
        },
        {
          type: "result",
          subtype: "success",
          session_id: "claude_session_1"
        }
      ]);
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      text: "hello",
      workspacePath: "/tmp/project"
    })) {
      events.push(event);
    }

    expect(events.map((event) => event.type)).toEqual([
      "turn.started",
      "message.user",
      "assistant.delta",
      "assistant.delta",
      "assistant.message",
      "turn.completed"
    ]);
    expect(events[2]).toMatchObject({
      type: "assistant.delta",
      payload: { text: "真实 Claude " }
    });
    expect(events[3]).toMatchObject({
      type: "assistant.delta",
      payload: { text: "回复" }
    });
    expect(events[4]).toMatchObject({
      type: "assistant.message",
      payload: { text: "真实 Claude 回复", externalSessionId: "claude_session_1" }
    });
    expect(events[5]).toMatchObject({
      type: "turn.completed",
      payload: { status: "completed", externalSessionId: "claude_session_1" }
    });
  });

  it("passes workspace path, prompt, and resume id to claude sdk query", async () => {
    const calls: Array<{ prompt: string; cwd: string; permissionMode: string; resumeSessionId?: string | null }> = [];
    const queryFactory: ClaudeQueryFactory = (input) => {
      calls.push({
        prompt: input.prompt,
        cwd: input.cwd,
        permissionMode: input.permissionMode,
        resumeSessionId: input.resumeSessionId
      });
      return messages([{ type: "result", subtype: "success", session_id: "claude_session_1" }]);
    };
    const provider = new ClaudeProvider({ queryFactory });

    for await (const _event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      externalSessionId: "claude_session_0",
      text: "请修改项目",
      workspacePath: "/tmp/vibe-work-agent-dialog-test/project_1"
    })) {
      // drain
    }

    expect(calls).toEqual([
      {
        prompt: "请修改项目",
        cwd: "/tmp/vibe-work-agent-dialog-test/project_1",
        permissionMode: "dontAsk",
        resumeSessionId: "claude_session_0"
      }
    ]);
  });
});
