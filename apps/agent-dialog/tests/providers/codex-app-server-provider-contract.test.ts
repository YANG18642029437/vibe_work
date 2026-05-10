import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CodexAppServerProvider,
  ensureCodexAuth,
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

  it("emits reasoning and tool events from codex thread items", async () => {
    const runner: CodexAppServerRunner = {
      run: () =>
        events([
          { type: "thread.started", thread_id: "thread_2" },
          { type: "turn.started", turn_id: "turn_2" },
          {
            type: "item/started",
            params: {
              threadId: "thread_2",
              turnId: "turn_2",
              item: {
                type: "reasoning",
                id: "reason_1",
                summary: ["先确认 SQL 方言"],
                content: []
              }
            }
          },
          {
            type: "item/started",
            params: {
              threadId: "thread_2",
              turnId: "turn_2",
              item: {
                type: "commandExecution",
                id: "cmd_1",
                command: "psql -c \"\\dt\"",
                cwd: "/workspace/projects/project_1",
                status: "in_progress"
              }
            }
          },
          {
            type: "item/completed",
            params: {
              threadId: "thread_2",
              turnId: "turn_2",
              item: {
                type: "commandExecution",
                id: "cmd_1",
                command: "psql -c \"\\dt\"",
                cwd: "/workspace/projects/project_1",
                status: "completed",
                aggregatedOutput: "List of relations",
                exitCode: 0
              }
            }
          },
          {
            type: "item/completed",
            params: {
              threadId: "thread_2",
              turnId: "turn_2",
              item: {
                type: "agentMessage",
                id: "msg_1",
                text: "SQL 查询完成"
              }
            }
          },
          { type: "turn/completed", params: { turn: { id: "turn_2" } } }
        ])
    };
    const provider = new CodexAppServerProvider({ runner });

    const normalized = [];
    for await (const event of provider.run({
      messageId: "msg_2",
      runId: "run_2",
      sessionId: "adlg_2",
      text: "查一下表",
      workspacePath: "/tmp/project"
    })) {
      normalized.push(event);
    }

    expect(normalized.map((event) => event.type)).toEqual([
      "turn.started",
      "message.user",
      "reasoning.delta",
      "tool.started",
      "tool.output",
      "assistant.message",
      "turn.completed"
    ]);
    expect(normalized[2]).toMatchObject({
      type: "reasoning.delta",
      payload: {
        blockId: "reason_1",
        text: "先确认 SQL 方言"
      }
    });
    expect(normalized[3]).toMatchObject({
      type: "tool.started",
      payload: {
        toolCallId: "cmd_1",
        name: "Bash"
      }
    });
    expect(normalized[4]).toMatchObject({
      type: "tool.output",
      payload: {
        toolCallId: "cmd_1",
        name: "Bash"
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
      model: "gpt-5.5",
      workspacePath: "/workspace/projects/project_1"
    })) {
      // drain
    }

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      prompt: "继续",
      cwd: "/workspace/projects/project_1",
      model: "gpt-5.5",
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

  it("bootstraps codex auth when api key exists and auth file missing", async () => {
    const codexHome = await mkdtemp(join(tmpdir(), "vibe-work-codex-auth-"));
    const calls: Array<{ command: string; apiKey: string; codexHome?: string }> = [];
    try {
      await ensureCodexAuth({
        command: "codex",
        env: {
          OPENAI_API_KEY: "test-key",
          CODEX_HOME: codexHome
        },
        loginExecutor: async (command, env, apiKey) => {
          calls.push({
            command,
            apiKey,
            codexHome: env.CODEX_HOME
          });
        }
      });
    } finally {
      await rm(codexHome, { recursive: true, force: true });
    }

    expect(calls).toEqual([
      {
        command: "codex",
        apiKey: "test-key",
        codexHome
      }
    ]);
  });

  it("skips codex auth bootstrap when auth file already exists", async () => {
    const codexHome = await mkdtemp(join(tmpdir(), "vibe-work-codex-auth-"));
    const authPath = join(codexHome, "auth.json");
    await writeFile(authPath, "{}\n", "utf8");
    let called = false;
    try {
      await ensureCodexAuth({
        command: "codex",
        env: {
          OPENAI_API_KEY: "test-key",
          CODEX_HOME: codexHome
        },
        loginExecutor: async () => {
          called = true;
        }
      });
    } finally {
      await rm(codexHome, { recursive: true, force: true });
    }

    expect(called).toBe(false);
  });
});
