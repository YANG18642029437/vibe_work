import { describe, expect, it } from "vitest";
import { createEvent } from "../../src/events/agent-event";
import type { ProviderAdapter, ProviderUserMessage } from "../../src/providers/provider-adapter";
import { DialogProcess } from "../../src/sessions/dialog-process";

function waitFor(condition: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (condition()) {
        clearInterval(timer);
        resolve();
        return;
      }
      if (Date.now() - startedAt > 1000) {
        clearInterval(timer);
        reject(new Error("condition timed out"));
      }
    }, 5);
  });
}

describe("DialogProcess", () => {
  it("reuses provider external session id for later messages", async () => {
    const inputs: ProviderUserMessage[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        inputs.push(input);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "complete",
          payload: {
            status: "completed",
            externalSessionId: "codex_session_1"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_1",
        projectId: "project_1",
        agentSessionId: "as_1",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath: "/workspace/projects/project_1",
        stateRoot: "/workspace/.agent-state"
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_1",
      input: {
        text: "第一条"
      }
    });
    await waitFor(() => inputs.length === 1);
    await process.queueMessage({
      messageId: "msg_2",
      input: {
        text: "第二条"
      }
    });
    await waitFor(() => inputs.length === 2);

    expect(inputs.map((input) => input.externalSessionId)).toEqual([null, "codex_session_1"]);
    expect(process.snapshot().externalSessionId).toBe("codex_session_1");
  });
});
