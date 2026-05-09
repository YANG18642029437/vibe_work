import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-process-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const inputs: ProviderUserMessage[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        inputs.push(input);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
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
        workspacePath,
        stateRoot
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
    expect(readJsonFile(join(stateRoot, "session.json")).externalSessionId).toBe("codex_session_1");
    expect(readJsonFile(join(stateRoot, "process-state.json")).processState).toBe("idle");
    expect(readJsonFile(join(stateRoot, "history-inputs.json")).items).toHaveLength(2);
    expect(readJsonFile(join(stateRoot, "history-inputs.json")).items[1].text).toBe("第二条");
    const transcript = readTranscriptFile(join(stateRoot, "transcript-events.jsonl"));
    expect(transcript.some((event) => event.type === "turn.completed")).toBe(true);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("interrupts active provider run and emits interrupted completion", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-interrupt-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        await new Promise<void>((_resolve, reject) => {
          if (input.abortSignal?.aborted) {
            reject(new Error("ABORTED"));
            return;
          }
          input.abortSignal?.addEventListener("abort", () => reject(new Error("ABORTED")), { once: true });
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_interrupt",
        projectId: "project_interrupt",
        agentSessionId: "as_interrupt",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_interrupt",
      input: {
        text: "请中断这次执行"
      }
    });

    await waitFor(() => process.snapshot().processState === "running");
    expect(process.interruptActiveRun().interrupted).toBe(true);
    await waitFor(() => process.snapshot().processState === "idle");

    const events = process.replayBuffer.replayAfter();
    const completed = [...events].reverse().find((event) => event.type === "turn.completed");
    expect(completed?.payload).toMatchObject({
      status: "interrupted"
    });

    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

function readJsonFile(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readTranscriptFile(path: string): Array<{ type: string }> {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as { type: string });
}
