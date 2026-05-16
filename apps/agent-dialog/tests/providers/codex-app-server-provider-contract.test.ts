import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCodexGatewayEnv,
  CodexAppServerProvider,
  ensureCodexAuth,
  resolveCodexSandboxMode,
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
  it("builds codex gateway env when gateway is enabled", () => {
    const env = buildCodexGatewayEnv({
      enabled: true,
      baseUrl: "http://127.0.0.1:31317",
      apiKey: "sk-test",
      timeoutMs: 90_000,
      models: []
    });

    expect(env).toMatchObject({
      CODEX_OPENAI_BASE_URL: "http://127.0.0.1:31317",
      OPENAI_BASE_URL: "http://127.0.0.1:31317",
      OPENAI_API_KEY: "sk-test",
      OPENAI_REQUEST_TIMEOUT_MS: "90000"
    });
  });

  it("defaults codex app-server sandbox to danger-full-access for sandbox runtime", () => {
    expect(resolveCodexSandboxMode(undefined)).toBe("danger-full-access");
  });

  it("keeps explicit codex sandbox mode overrides", () => {
    expect(resolveCodexSandboxMode("read-only")).toBe("read-only");
    expect(resolveCodexSandboxMode("workspace-write")).toBe("workspace-write");
    expect(resolveCodexSandboxMode("danger-full-access")).toBe("danger-full-access");
  });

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
      permissionMode: "plan",
      workspacePath: "/workspace/projects/project_1"
    })) {
      // drain
    }

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      prompt: "继续",
      cwd: "/workspace/projects/project_1",
      model: "gpt-5.5",
      permissionMode: "plan",
      resumeSessionId: "thread_1"
    });
  });

  it("replaces stale external session id when app-server starts a new thread", async () => {
    const runner: CodexAppServerRunner = {
      run: () =>
        events([
          { type: "thread.started", thread_id: "thread_fresh" },
          {
            type: "item/completed",
            params: {
              item: {
                type: "agent_message",
                text: "已恢复"
              }
            }
          },
          { type: "turn/completed", params: { turn: { id: "turn_1" } } }
        ])
    };
    const provider = new CodexAppServerProvider({ runner });

    const normalized = [];
    for await (const event of provider.run({
      messageId: "msg_stale",
      runId: "run_stale",
      sessionId: "adlg_stale",
      externalSessionId: "thread_stale",
      text: "继续",
      workspacePath: "/workspace/projects/project_1"
    })) {
      normalized.push(event);
    }

    expect(normalized.find((event) => event.type === "assistant.message")).toMatchObject({
      type: "assistant.message",
      payload: {
        text: "已恢复",
        externalSessionId: "thread_fresh"
      }
    });
    expect(normalized.find((event) => event.type === "turn.completed")).toMatchObject({
      type: "turn.completed",
      payload: {
        status: "completed",
        externalSessionId: "thread_fresh"
      }
    });
  });

  it("passes uploaded file paths in the codex prompt", async () => {
    const calls: Array<{ prompt: string }> = [];
    const provider = new CodexAppServerProvider({
      runner: {
        run: (input) => {
          calls.push({ prompt: input.prompt });
          return events([{ type: "turn/completed", params: {} }]);
        }
      }
    });

    for await (const _event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      text: "请读取附件",
      sessionId: "adlg_1",
      workspacePath: "/workspace/project",
      attachments: [
        {
          uploadId: "upload_demo",
          fileName: "requirements.md",
          mimeType: "text/markdown",
          sizeBytes: 15,
          sha256: "abc",
          absolutePath: "/workspace/project/.agent-state/uploads/upload_demo/requirements.md",
          storage: {
            kind: "agent_state",
            relativePath: "uploads/upload_demo/requirements.md"
          },
          createdAt: "2026-05-11T12:00:00.000Z"
        }
      ]
    })) {
      // drain
    }

    expect(calls[0].prompt).toContain("User attached files:");
    expect(calls[0].prompt).toContain("/workspace/project/.agent-state/uploads/upload_demo/requirements.md");
  });

  it("prepends workspace system prompt to the codex prompt without changing user text", async () => {
    const calls: Array<{ prompt: string }> = [];
    const provider = new CodexAppServerProvider({
      runner: {
        run: (input) => {
          calls.push({ prompt: input.prompt });
          return events([{ type: "turn/completed", params: {} }]);
        }
      }
    });

    const userMessages: string[] = [];
    for await (const event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      text: "列出可用技能",
      sessionId: "adlg_1",
      workspacePath: "/workspace/project",
      workspaceSystemPrompt: "# Workspace Runtime Instructions\n\n## Workspace Skills"
    })) {
      if (event.type === "message.user") {
        userMessages.push(String((event.payload as { text?: unknown }).text));
      }
    }

    expect(calls[0].prompt).toContain("# Workspace Runtime Instructions");
    expect(calls[0].prompt).toContain("列出可用技能");
    expect(userMessages).toEqual(["列出可用技能"]);
  });

  it("forwards requestApproval callback to app-server runner", async () => {
    const observedDecisions: string[] = [];
    const runner: CodexAppServerRunner = {
      run: (input) =>
        ({
          async *[Symbol.asyncIterator]() {
            const decision =
              (await input.requestApproval?.({
                title: "请求修改文件",
                kind: "file_change"
              })) ?? "approved";
            observedDecisions.push(decision);
            yield {
              type: "item/completed",
              params: {
                item: {
                  type: "agent_message",
                  text: `decision:${decision}`
                }
              }
            };
            yield { type: "turn/completed", params: { turn: { id: "turn_1" } } };
          }
        }) satisfies AsyncIterable<Record<string, unknown>>
    };
    const provider = new CodexAppServerProvider({ runner });

    const normalized = [];
    for await (const event of provider.run({
      messageId: "msg_approval_1",
      runId: "run_approval_1",
      sessionId: "adlg_approval_1",
      text: "请改文件",
      workspacePath: "/tmp/project",
      requestApproval: async () => "denied"
    })) {
      normalized.push(event);
    }

    expect(observedDecisions).toEqual(["denied"]);
    expect(normalized.find((event) => event.type === "assistant.message")).toMatchObject({
      type: "assistant.message",
      payload: {
        text: "decision:denied"
      }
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

  it("emits provider-backed context usage status from codex token usage notifications", async () => {
    const runner: CodexAppServerRunner = {
      run: () =>
        events([
          { type: "thread.started", thread_id: "thread_3" },
          { type: "turn.started", turn_id: "turn_3" },
          {
            type: "thread/tokenUsage/updated",
            params: {
              threadId: "thread_3",
              turnId: "turn_3",
              tokenUsage: {
                total: {
                  totalTokens: 71000,
                  inputTokens: 68000,
                  cachedInputTokens: 12000,
                  outputTokens: 3000,
                  reasoningOutputTokens: 0
                },
                last: {
                  totalTokens: 67000,
                  inputTokens: 64000,
                  cachedInputTokens: 8000,
                  outputTokens: 3000,
                  reasoningOutputTokens: 0
                },
                modelContextWindow: 258000
              }
            }
          },
          {
            type: "item/completed",
            params: {
              item: {
                type: "agent_message",
                text: "OK"
              }
            }
          },
          { type: "turn/completed", params: { turn: { id: "turn_3" } } }
        ])
    };
    const provider = new CodexAppServerProvider({ runner });

    const normalized = [];
    for await (const event of provider.run({
      messageId: "msg_4",
      runId: "run_4",
      sessionId: "adlg_4",
      text: "只回复 OK",
      model: "gpt-5.5",
      workspacePath: "/tmp/project"
    })) {
      normalized.push(event);
    }

    const status = normalized.find((event) => event.type === "status");
    expect(status).toMatchObject({
      type: "status",
      payload: {
        model: "gpt-5.5",
        context: {
          usedTokens: 64000,
          totalTokens: 258000,
          remainingTokens: 194000,
          usedPercent: 25,
          remainingPercent: 75,
          source: "provider"
        }
      }
    });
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
