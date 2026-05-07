import { describe, expect, it } from "vitest";
import { CodexExecProvider, type CodexExecRunner } from "../../src/providers/codex-exec-provider";

function lines(values: unknown[]): AsyncIterable<string> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const value of values) {
        yield JSON.stringify(value);
      }
    }
  };
}

describe("CodexExecProvider", () => {
  it("normalizes codex exec JSONL into agent events", async () => {
    const runner: CodexExecRunner = {
      run: () =>
        lines([
          { type: "turn.started" },
          {
            type: "item.completed",
            item: {
              type: "agent_message",
              text: "真实 Codex 回复"
            }
          },
          { type: "turn.completed" }
        ])
    };
    const provider = new CodexExecProvider({ runner });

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
      "run_started",
      "user_message",
      "assistant_delta",
      "assistant_message",
      "complete"
    ]);
    expect(events[2]).toMatchObject({
      type: "assistant_delta",
      payload: { text: "真实 Codex 回复" }
    });
    expect(events[3]).toMatchObject({
      type: "assistant_message",
      payload: { text: "真实 Codex 回复" }
    });
    expect(events[4]).toMatchObject({
      type: "complete",
      payload: { status: "completed" }
    });
  });

  it("passes workspace path and prompt to codex exec runner", async () => {
    const calls: Array<{ prompt: string; cwd: string }> = [];
    const runner: CodexExecRunner = {
      run: (input) => {
        calls.push(input);
        return lines([{ type: "turn.completed" }]);
      }
    };
    const provider = new CodexExecProvider({ runner });

    for await (const _event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      text: "请修改项目",
      workspacePath: "/workspace/projects/project_1"
    })) {
      // drain
    }

    expect(calls).toEqual([
      {
        prompt: "请修改项目",
        cwd: "/workspace/projects/project_1"
      }
    ]);
  });
});
