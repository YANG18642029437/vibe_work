import { describe, expect, it } from "vitest";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { buildClaudeGatewayEnv, ClaudeProvider, type ClaudeQueryFactory } from "../../src/providers/claude-provider";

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
  it("builds claude gateway env when gateway is enabled", () => {
    const env = buildClaudeGatewayEnv({
      enabled: true,
      baseUrl: "http://127.0.0.1:31317",
      apiKey: "sk-test",
      timeoutMs: 60_000,
      models: []
    });
    expect(env).toMatchObject({
      ANTHROPIC_BASE_URL: "http://127.0.0.1:31317",
      ANTHROPIC_AUTH_TOKEN: "sk-test"
    });
  });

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
      permissionMode: "plan",
      workspacePath: "/tmp/vibe-work-agent-dialog-test/project_1"
    })) {
      // drain
    }

    expect(calls).toEqual([
      {
        prompt: "请修改项目",
        cwd: "/tmp/vibe-work-agent-dialog-test/project_1",
        model: undefined,
        permissionMode: "plan",
        resumeSessionId: "claude_session_0"
      }
    ]);
  });

  it("starts a new claude conversation when resume id is stale", async () => {
    const calls: Array<{ resumeSessionId?: string | null }> = [];
    const queryFactory: ClaudeQueryFactory = (input) => {
      calls.push({ resumeSessionId: input.resumeSessionId });
      if (input.resumeSessionId === "claude_stale_session") {
        throw new Error("Claude Code returned an error result: No conversation found with session ID: claude_stale_session");
      }
      return messages([
        {
          type: "assistant",
          session_id: "claude_fresh_session",
          message: {
            role: "assistant",
            content: [
              {
                type: "text",
                text: "新会话已创建"
              }
            ]
          }
        },
        {
          type: "result",
          subtype: "success",
          session_id: "claude_fresh_session"
        }
      ]);
    };
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_stale",
      runId: "run_stale",
      sessionId: "adlg_stale",
      externalSessionId: "claude_stale_session",
      text: "继续",
      workspacePath: "/tmp/vibe-work-agent-dialog-test/project_1"
    })) {
      events.push(event);
    }

    expect(calls).toEqual([
      { resumeSessionId: "claude_stale_session" },
      { resumeSessionId: null }
    ]);
    expect(events.find((event) => event.type === "assistant.message")).toMatchObject({
      type: "assistant.message",
      payload: {
        text: "新会话已创建",
        externalSessionId: "claude_fresh_session"
      }
    });
    expect(events.find((event) => event.type === "turn.completed")).toMatchObject({
      type: "turn.completed",
      payload: {
        status: "completed",
        externalSessionId: "claude_fresh_session"
      }
    });
  });

  it("passes uploaded file paths in the claude prompt", async () => {
    const calls: Array<{ prompt: string }> = [];
    const queryFactory: ClaudeQueryFactory = (input) => {
      calls.push({
        prompt: input.prompt
      });
      return messages([{ type: "result", subtype: "success", session_id: "claude_session_1" }]);
    };
    const provider = new ClaudeProvider({ queryFactory });

    for await (const _event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      text: "请读取附件",
      workspacePath: "/tmp/vibe-work-claude-attachment-project",
      attachments: [
        {
          uploadId: "upload_demo",
          fileName: "requirements.md",
          mimeType: "text/markdown",
          sizeBytes: 15,
          sha256: "abc",
          absolutePath: "/tmp/vibe-work-claude-attachment-project/.agent-state/uploads/upload_demo/requirements.md",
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
    expect(calls[0].prompt).toContain("/tmp/vibe-work-claude-attachment-project/.agent-state/uploads/upload_demo/requirements.md");
  });

  it("prepends workspace system prompt to the claude prompt without changing user text", async () => {
    const calls: Array<{ prompt: string }> = [];
    const queryFactory: ClaudeQueryFactory = (input) => {
      calls.push({
        prompt: input.prompt
      });
      return messages([{ type: "result", subtype: "success", session_id: "claude_session_1" }]);
    };
    const provider = new ClaudeProvider({ queryFactory });

    const userMessages: string[] = [];
    for await (const event of provider.run({
      messageId: "msg_1",
      runId: "run_1",
      sessionId: "adlg_1",
      text: "列出可用技能",
      workspacePath: "/tmp/vibe-work-claude-system-prompt",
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

  it("uses gateway default model when runtime model is empty", async () => {
    const calls: Array<{ model?: string }> = [];
    const queryFactory: ClaudeQueryFactory = (input) => {
      calls.push({
        model: input.model
      });
      return messages([{ type: "result", subtype: "success", session_id: "claude_session_default_model" }]);
    };
    const provider = new ClaudeProvider({
      queryFactory,
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "sk-test",
        timeoutMs: 60_000,
        models: [],
        anthropicDefaultModel: "gpt-5.5"
      }
    });

    for await (const _event of provider.run({
      messageId: "msg_default_model",
      runId: "run_default_model",
      sessionId: "adlg_default_model",
      text: "你好",
      workspacePath: "/tmp/project"
    })) {
      // drain
    }

    expect(calls).toEqual([{ model: "gpt-5.5" }]);
  });

  it("passes approval callback through queryFactory input", async () => {
    const approvals: Array<{ title: string; kind?: string }> = [];
    const queryFactory: ClaudeQueryFactory = async function* (input) {
      const decision = input.requestApproval
        ? await input.requestApproval({
            title: "请求修改 README",
            kind: "file_change"
          })
        : "denied";

      yield {
        type: "assistant",
        session_id: "claude_session_approval_1",
        message: {
          role: "assistant",
          content: [
            {
              type: "text",
              text: decision === "approved" ? "approval ok" : "approval denied"
            }
          ]
        }
      } as never;
    };
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_approval_1",
      runId: "run_approval_1",
      sessionId: "adlg_approval_1",
      text: "请改 README",
      workspacePath: "/tmp/project",
      requestApproval: async (approval) => {
        approvals.push({
          title: approval.title,
          kind: approval.kind
        });
        return "approved";
      }
    })) {
      events.push(event);
    }

    expect(approvals).toEqual([
      {
        title: "请求修改 README",
        kind: "file_change"
      }
    ]);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "assistant.message",
        payload: expect.objectContaining({
          text: "approval ok"
        })
      })
    );
  });

  it("allows claude Bash tools without external approval in bypassPermissions mode", async () => {
    const approvals: string[] = [];
    const queryFactory: ClaudeQueryFactory = async function* (input) {
      const decision = input.requestApproval
        ? await input.requestApproval({
            title: "请求执行 Bash",
            kind: "command_execution",
            metadata: { toolName: "Bash", input: { command: "pwd" } },
          })
        : "denied";

      yield {
        type: "assistant",
        session_id: "claude_bypass_bash",
        message: {
          role: "assistant",
          content: [{ type: "text", text: decision === "approved" ? "bash allowed" : "bash denied" }],
        },
      } as never;
    };
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_bypass",
      runId: "run_bypass",
      sessionId: "adlg_bypass",
      text: "运行 pwd",
      workspacePath: "/tmp/project",
      permissionMode: "bypassPermissions",
      requestApproval: async (approval) => {
        approvals.push(approval.title);
        return "denied";
      },
    })) {
      events.push(event);
    }

    expect(approvals).toEqual([]);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "assistant.message",
        payload: expect.objectContaining({ text: "bash allowed" }),
      }),
    );
  });

  it("still asks external approval for claude Bash tools in acceptEdits mode", async () => {
    const approvals: string[] = [];
    const queryFactory: ClaudeQueryFactory = async function* (input) {
      const decision = input.requestApproval
        ? await input.requestApproval({
            title: "请求执行 Bash",
            kind: "command_execution",
            metadata: { toolName: "Bash", input: { command: "pwd" } },
          })
        : "denied";

      yield {
        type: "assistant",
        session_id: "claude_accept_bash",
        message: {
          role: "assistant",
          content: [{ type: "text", text: decision === "approved" ? "bash allowed" : "bash denied" }],
        },
      } as never;
    };
    const provider = new ClaudeProvider({ queryFactory });

    for await (const _event of provider.run({
      messageId: "msg_accept",
      runId: "run_accept",
      sessionId: "adlg_accept",
      text: "运行 pwd",
      workspacePath: "/tmp/project",
      permissionMode: "acceptEdits",
      requestApproval: async (approval) => {
        approvals.push(approval.title);
        return "approved";
      },
    })) {
      // drain
    }

    expect(approvals).toEqual(["请求执行 Bash"]);
  });

  it("emits thinking and tool events from claude stream messages", async () => {
    const queryFactory: ClaudeQueryFactory = () =>
      messages([
        {
          type: "stream_event",
          session_id: "claude_session_tool_1",
          event: {
            type: "content_block_delta",
            index: 0,
            delta: {
              type: "thinking_delta",
              thinking: "先看一下目录结构"
            }
          }
        },
        {
          type: "stream_event",
          session_id: "claude_session_tool_1",
          event: {
            type: "content_block_start",
            content_block: {
              type: "tool_use",
              id: "toolu_1",
              name: "Bash",
              input: {
                command: "ls -la"
              }
            }
          }
        },
        {
          type: "user",
          session_id: "claude_session_tool_1",
          message: {
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: "toolu_1",
                content: "README.md\napps\n"
              }
            ]
          }
        },
        {
          type: "assistant",
          session_id: "claude_session_tool_1",
          message: {
            role: "assistant",
            content: [
              {
                type: "text",
                text: "目录扫描完成。"
              }
            ]
          }
        }
      ]);
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_2",
      runId: "run_2",
      sessionId: "adlg_2",
      text: "请帮我看看项目",
      workspacePath: "/tmp/project"
    })) {
      events.push(event);
    }

    expect(events.map((event) => event.type)).toEqual([
      "turn.started",
      "message.user",
      "reasoning.delta",
      "tool.started",
      "tool.output",
      "assistant.delta",
      "assistant.message",
      "turn.completed"
    ]);
    expect(events[2]).toMatchObject({
      type: "reasoning.delta",
      payload: {
        text: "先看一下目录结构"
      }
    });
    expect(events[3]).toMatchObject({
      type: "tool.started",
      payload: {
        toolCallId: "toolu_1",
        name: "Bash"
      }
    });
    expect(events[4]).toMatchObject({
      type: "tool.output",
      payload: {
        toolCallId: "toolu_1",
        output: "README.md\napps\n"
      }
    });
  });

  it("backfills normalized claude tool input from assistant snapshots", async () => {
    const queryFactory: ClaudeQueryFactory = () =>
      messages([
        {
          type: "stream_event",
          session_id: "claude_session_tool_2",
          event: {
            type: "content_block_start",
            content_block: {
              type: "tool_use",
              id: "toolu_read_1",
              name: "Bash"
            }
          }
        },
        {
          type: "assistant",
          session_id: "claude_session_tool_2",
          message: {
            role: "assistant",
            content: [
              {
                type: "thinking",
                id: "thinking_1",
                thinking: "先读 README 再继续"
              },
              {
                type: "tool_use",
                id: "toolu_read_1",
                name: "Bash",
                input: {
                  command: "sed -n '1,40p' README.md"
                }
              },
              {
                type: "text",
                text: "我先把 README 看一下。"
              }
            ]
          }
        },
        {
          type: "user",
          session_id: "claude_session_tool_2",
          message: {
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: "toolu_read_1",
                content: {
                  lines: ["# vibe_work", "## 当前目标"]
                }
              }
            ]
          }
        },
        {
          type: "assistant",
          session_id: "claude_session_tool_2",
          message: {
            role: "assistant",
            content: [
              {
                type: "text",
                text: "README 已查看完毕。"
              }
            ]
          }
        }
      ]);
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_3",
      runId: "run_3",
      sessionId: "adlg_3",
      text: "请先读一下 README",
      workspacePath: "/tmp/project"
    })) {
      events.push(event);
    }

    const toolStarts = events.filter((event) => event.type === "tool.started");
    const toolOutputs = events.filter((event) => event.type === "tool.output");
    const reasoning = events.filter((event) => event.type === "reasoning.delta");

    expect(reasoning).toContainEqual(
      expect.objectContaining({
        type: "reasoning.delta",
        payload: expect.objectContaining({
          text: "先读 README 再继续",
        }),
      }),
    );
    expect(toolStarts).toHaveLength(2);
    expect(toolStarts[0]).toMatchObject({
      type: "tool.started",
      payload: {
        toolCallId: "toolu_read_1",
        name: "Bash",
      },
    });
    expect(toolStarts[1]).toMatchObject({
      type: "tool.started",
      payload: {
        toolCallId: "toolu_read_1",
        name: "Bash",
        input: {
          command: "sed -n '1,40p' README.md",
        },
      },
    });
    expect(toolOutputs).toHaveLength(1);
    expect(toolOutputs[0]).toMatchObject({
      type: "tool.output",
      payload: {
        toolCallId: "toolu_read_1",
        name: "Bash",
      },
    });
    expect((toolOutputs[0]?.payload as { output?: string }).output).toContain("\"lines\"");
  });

  it("emits provider-backed context usage status from claude assistant usage", async () => {
    const queryFactory: ClaudeQueryFactory = () =>
      messages([
        {
          type: "assistant",
          session_id: "claude_session_usage_1",
          message: {
            role: "assistant",
            model: "sonnet",
            usage: {
              input_tokens: 50000,
              cache_read_input_tokens: 10000,
              output_tokens: 1200
            },
            content: [
              {
                type: "text",
                text: "OK"
              }
            ]
          }
        }
      ]);
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_4",
      runId: "run_4",
      sessionId: "adlg_4",
      text: "只回复 OK",
      workspacePath: "/tmp/project"
    })) {
      events.push(event);
    }

    const status = events.find((event) => event.type === "status");
    expect(status).toMatchObject({
      type: "status",
      payload: {
        model: "sonnet",
        context: {
          usedTokens: 60000,
          totalTokens: 200000,
          remainingTokens: 140000,
          usedPercent: 30,
          remainingPercent: 70,
          source: "provider"
        }
      }
    });
  });

  it("emits provider-backed context usage status from claude result usage", async () => {
    const queryFactory: ClaudeQueryFactory = () =>
      messages([
        {
          type: "result",
          subtype: "success",
          session_id: "claude_session_result_usage_1",
          duration_ms: 1000,
          duration_api_ms: 800,
          is_error: false,
          num_turns: 1,
          result: "OK",
          stop_reason: null,
          total_cost_usd: 0.01,
          usage: {
            input_tokens: 50000,
            cache_read_input_tokens: 10000,
            cache_creation_input_tokens: 5000,
            output_tokens: 1200,
          },
          modelUsage: {
            sonnet: {
              inputTokens: 50000,
              outputTokens: 1200,
              cacheReadInputTokens: 10000,
              cacheCreationInputTokens: 5000,
              webSearchRequests: 0,
              costUSD: 0.01,
              contextWindow: 200000,
              maxOutputTokens: 8192,
            },
          },
          permission_denials: [],
          uuid: "result_usage_uuid",
        } as unknown as SDKMessage,
      ]);
    const provider = new ClaudeProvider({ queryFactory });

    const events = [];
    for await (const event of provider.run({
      messageId: "msg_5",
      runId: "run_5",
      sessionId: "adlg_5",
      text: "只回复 OK",
      model: "sonnet",
      workspacePath: "/tmp/project"
    })) {
      events.push(event);
    }

    const status = events.find((event) => event.type === "status");
    expect(status).toMatchObject({
      type: "status",
      payload: {
        model: "sonnet",
        context: {
          usedTokens: 65000,
          totalTokens: 200000,
          remainingTokens: 135000,
          usedPercent: 33,
          remainingPercent: 68,
          source: "provider"
        }
      }
    });
  });
});
