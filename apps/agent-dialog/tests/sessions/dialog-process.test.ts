import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEvent } from "../../src/events/agent-event";
import type { ProviderAdapter, ProviderUserMessage } from "../../src/providers/provider-adapter";
import { SkillRegistryStore } from "../../src/skills/skill-registry-store";
import { DialogProcess } from "../../src/sessions/dialog-process";
import { SessionMetadataStore } from "../../src/sessions/session-metadata-store";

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
  it("creates workspace system prompt and passes it to provider runs", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-system-prompt-"));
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
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_system_prompt",
        projectId: "project_system_prompt",
        agentSessionId: "as_system_prompt",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    const promptFile = readFileSync(join(stateRoot, "agent-instructions", "workspace-system-prompt.md"), "utf8");
    const runtimeConfigs = readJsonFile(join(stateRoot, "runtime-configs", "index.json"));
    expect(promptFile).toContain("# Workspace Runtime Instructions");
    expect(runtimeConfigs.configs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          configType: "agent.system_prompt",
          configData: expect.objectContaining({
            configKey: "workspace-system-prompt",
            content: expect.stringContaining("# Workspace Runtime Instructions")
          })
        })
      ])
    );

    await process.queueMessage({
      messageId: "msg_system_prompt",
      input: {
        text: "读取可用 skill"
      }
    });
    await waitFor(() => inputs.length === 1);

    expect(inputs[0]?.text).toBe("读取可用 skill");
    expect((inputs[0] as ProviderUserMessage & { workspaceSystemPrompt?: string }).workspaceSystemPrompt).toContain(
      "# Workspace Runtime Instructions"
    );

    rmSync(sandboxDir, { recursive: true, force: true });
  });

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
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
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

  it("updates session metadata summary from user and assistant messages", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-metadata-summary-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.message",
          payload: {
            text: "已经完成 README 修改"
          }
        });
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_metadata_summary",
        projectId: "project_metadata_summary",
        agentSessionId: "as_metadata_summary",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );
    new SessionMetadataStore(stateRoot).upsertSession({
      agentSessionId: "as_metadata_summary",
      agentDialogSessionId: "adlg_metadata_summary",
      externalSessionId: null,
      provider: "codex",
      runnerMode: "codex_app_server",
      title: "Session",
      titleSource: "fallback",
      starred: false,
      archived: false,
      createdAt: "2026-05-11T12:00:00.000Z",
      updatedAt: "2026-05-11T12:00:00.000Z",
      lastSeenAt: "2026-05-11T12:00:00.000Z",
      summary: {
        messageCount: 0
      }
    });

    await process.queueMessage({
      messageId: "msg_metadata_summary",
      input: {
        text: "请修改 README"
      }
    });
    await waitFor(() => process.snapshot().processState === "idle");

    expect(new SessionMetadataStore(stateRoot).getSession("adlg_metadata_summary")).toMatchObject({
      summary: {
        messageCount: 2,
        lastUserMessage: "请修改 README",
        lastAssistantMessage: "已经完成 README 修改"
      }
    });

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
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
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

  it("exposes queued messages while one run is active", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-queue-status-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const process = createDialogProcess({
      stateRoot,
      workspacePath,
      provider: blockingProvider()
    });

    await process.queueMessage({ messageId: "msg_a", input: { text: "first" } });
    await waitFor(() => process.snapshot().processState === "running");
    await process.queueMessage({ messageId: "msg_b", input: { text: "second" } });

    expect(process.getQueueSnapshot()).toMatchObject({
      processState: "running",
      queuedCount: 1,
      queuedMessages: [{ messageId: "msg_b", textPreview: "second", position: 0 }]
    });

    process.interruptActiveRun();
    await waitFor(() => process.snapshot().processState === "running");
    process.interruptActiveRun();
    await waitFor(() => process.snapshot().processState === "idle");
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("cancels a queued message before provider starts it", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-cancel-queued-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const providerRuns: string[] = [];
    const process = createDialogProcess({
      stateRoot,
      workspacePath,
      provider: blockingProvider({ onRun: (input) => providerRuns.push(input.runId) })
    });

    await process.queueMessage({ messageId: "msg_a", input: { text: "first" } });
    await waitFor(() => process.snapshot().processState === "running");
    const queued = await process.queueMessage({ messageId: "msg_b", input: { text: "second" } });

    expect(process.cancelQueuedRun(queued.runId)).toMatchObject({ cancelled: true });
    expect(process.getQueueSnapshot().queuedCount).toBe(0);
    expect(providerRuns).toHaveLength(1);
    expect(process.loadTranscript({ afterSeq: 0, limit: 50 }).events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "turn.completed",
          payload: expect.objectContaining({ status: "cancelled" })
        })
      ])
    );

    process.interruptActiveRun();
    await waitFor(() => process.snapshot().processState === "idle");
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("marks active run as timeout when the runtime deadline expires", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-timeout-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const process = createDialogProcess({
      stateRoot,
      workspacePath,
      activeRunTimeoutMs: 10,
      provider: blockingProvider()
    });

    await process.queueMessage({ messageId: "msg_timeout", input: { text: "hang" } });
    await waitFor(() => process.snapshot().processState === "idle");

    expect(process.getQueueSnapshot().lastRun).toMatchObject({
      messageId: "msg_timeout",
      status: "timeout"
    });
    expect(process.loadTranscript({ afterSeq: 0, limit: 50 }).events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "turn.completed",
          payload: expect.objectContaining({ status: "timeout" })
        })
      ])
    );

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("continues event seq after persisted transcript when process is restored", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-seq-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "claude",
      runnerMode: "claude_sdk",
      async *run(input) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.message",
          payload: {
            text: "OK"
          }
        });
      }
    };

    const firstProcess = new DialogProcess(
      {
        agentDialogSessionId: "adlg_restore",
        projectId: "project_restore",
        agentSessionId: "as_restore",
        provider: "claude",
        runnerMode: "claude_sdk",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );
    writeFileSync(
      join(stateRoot, "transcript-events.jsonl"),
      `${JSON.stringify({
        sessionId: "adlg_restore",
        type: "turn.completed",
        payload: { status: "completed" },
        timestamp: new Date().toISOString(),
        seq: 107
      })}\n`,
      "utf8"
    );

    const restoredProcess = new DialogProcess(
      firstProcess.view,
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    await restoredProcess.queueMessage({
      messageId: "msg_after_restore",
      input: {
        text: "继续"
      }
    });
    await waitFor(() => readTranscriptFile(join(stateRoot, "transcript-events.jsonl")).length > 1);

    const events = readTranscriptFile(join(stateRoot, "transcript-events.jsonl"));
    expect(Math.max(...events.map((event) => event.seq))).toBeGreaterThan(107);
    expect(events.find((event) => event.type === "assistant.message" && event.seq > 107)).toBeTruthy();

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("emits mode-change and persists modeVersion when permission mode updates", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-mode-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "fake",
      runnerMode: "fake",
      async *run() {
        return;
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_mode",
        projectId: "project_mode",
        agentSessionId: "as_mode",
        provider: "fake",
        runnerMode: "fake",
        workspacePath,
        stateRoot,
        availableModels: ["default", "gpt-5.4"],
        availableModelOptions: [
          { id: "default", provider: "fake", runnerMode: "fake" },
          { id: "gpt-5.4", label: "GPT-5.4", provider: "fake", runnerMode: "fake" }
        ],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    const result = process.setPermissionMode("plan");
    expect(result).toEqual({
      permissionMode: "plan",
      modeVersion: 2
    });

    const events = process.replayBuffer.replayAfter();
    expect(events.some((event) => event.type === "mode-change")).toBe(true);
    expect(events.find((event) => event.type === "mode-change")?.payload).toMatchObject({
      permissionMode: "plan",
      modeVersion: 2,
      processState: "idle"
    });
    expect(readJsonFile(join(stateRoot, "session.json")).modeVersion).toBe(2);

    const restoredProcess = new DialogProcess(
      process.view,
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "plan",
        thinkingEnabled: true
      },
      null,
      readJsonFile(join(stateRoot, "session.json")).modeVersion
    );

    expect(restoredProcess.snapshot().modeVersion).toBe(2);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("switches to acceptEdits when approval decision is approve_accept_edits", () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-approval-mode-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "fake",
      runnerMode: "fake",
      async *run() {
        return;
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_approval_mode",
        projectId: "project_approval_mode",
        agentSessionId: "as_approval_mode",
        provider: "fake",
        runnerMode: "fake",
        workspacePath,
        stateRoot,
        availableModels: ["default", "gpt-5.4"],
        availableModelOptions: [
          { id: "default", provider: "fake", runnerMode: "fake" },
          { id: "gpt-5.4", label: "GPT-5.4", provider: "fake", runnerMode: "fake" }
        ],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "default",
        thinkingEnabled: true
      }
    );

    process.appendEvent(
      createEvent({
        sessionId: "adlg_approval_mode",
        runId: "run_approval_mode",
        type: "approval.requested",
        payload: {
          approvalId: "approval_1",
          title: "需要批准"
        }
      })
    );

    const resolved = process.resolveApproval("approval_1", {
      decision: "approve_accept_edits"
    });
    expect(resolved).toMatchObject({
      accepted: true,
      approvalId: "approval_1",
      decision: "approve_accept_edits",
      permissionMode: "acceptEdits",
      modeVersion: 2
    });

    const events = process.replayBuffer.replayAfter();
    expect(events.filter((event) => event.type === "approval.resolved")).toHaveLength(1);
    expect(events.filter((event) => event.type === "mode-change")).toHaveLength(1);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("requests approval in default mode and resumes run after approval", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-provider-approval-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const decisions: string[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        const decision =
          (await input.requestApproval?.({
            title: "请求修改文件",
            body: "是否允许应用补丁",
            kind: "file_change"
          })) ?? "approved";
        decisions.push(decision);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.message",
          payload: {
            text: `approval:${decision}`
          }
        });
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_provider_approval",
        projectId: "project_provider_approval",
        agentSessionId: "as_provider_approval",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "default",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_provider_approval",
      input: {
        text: "执行改动"
      }
    });

    await waitFor(() => process.snapshot().processState === "waiting_approval");
    const requested = process.replayBuffer.replayAfter().find((event) => event.type === "approval.requested");
    expect(requested?.payload).toMatchObject({
      title: "请求修改文件"
    });
    const approvalId = (requested?.payload as { approvalId?: string } | undefined)?.approvalId;
    expect(approvalId).toBeTruthy();

    process.resolveApproval(approvalId as string, {
      decision: "approved"
    });
    await waitFor(() => process.snapshot().processState === "idle");

    expect(decisions).toEqual(["approved"]);
    const assistantMessage = process
      .replayBuffer
      .replayAfter()
      .find((event) => event.type === "assistant.message");
    expect(assistantMessage?.payload).toMatchObject({
      text: "approval:approved"
    });

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("auto-approves file_change in acceptEdits mode", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-provider-auto-approval-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const decisions: string[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        const decision =
          (await input.requestApproval?.({
            title: "请求修改文件",
            body: "是否允许应用补丁",
            kind: "file_change"
          })) ?? "approved";
        decisions.push(decision);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_provider_auto_approval",
        projectId: "project_provider_auto_approval",
        agentSessionId: "as_provider_auto_approval",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_provider_auto_approval",
      input: {
        text: "执行改动"
      }
    });
    await waitFor(() => decisions.length === 1);

    expect(decisions).toEqual(["approved"]);
    const requested = process.replayBuffer.replayAfter().find((event) => event.type === "approval.requested");
    expect(requested).toBeUndefined();

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("auto-approves .claude/plans file_change in plan mode", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-plan-auto-approval-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const decisions: string[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        const decision =
          (await input.requestApproval?.({
            title: "写入计划文件",
            kind: "file_change",
            metadata: {
              path: ".claude/plans/next-step.md"
            }
          })) ?? "approved";
        decisions.push(decision);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_plan_auto_approval",
        projectId: "project_plan_auto_approval",
        agentSessionId: "as_plan_auto_approval",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "plan",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_plan_auto_approval",
      input: {
        text: "写计划"
      }
    });
    await waitFor(() => decisions.length === 1);

    expect(decisions).toEqual(["approved"]);
    const requested = process.replayBuffer.replayAfter().find((event) => event.type === "approval.requested");
    expect(requested).toBeUndefined();

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("keeps non-plan file_change approval in plan mode", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-plan-requires-approval-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const decisions: string[] = [];
    const provider: ProviderAdapter = {
      name: "codex",
      runnerMode: "codex_app_server",
      async *run(input) {
        const decision =
          (await input.requestApproval?.({
            title: "写入业务文件",
            kind: "file_change",
            metadata: {
              path: "src/app.ts"
            }
          })) ?? "approved";
        decisions.push(decision);
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "completed"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_plan_requires_approval",
        projectId: "project_plan_requires_approval",
        agentSessionId: "as_plan_requires_approval",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "plan",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_plan_requires_approval",
      input: {
        text: "写代码"
      }
    });
    await waitFor(() => process.snapshot().processState === "waiting_approval");
    const requested = process.replayBuffer.replayAfter().find((event) => event.type === "approval.requested");
    const approvalId = (requested?.payload as { approvalId?: string } | undefined)?.approvalId;
    expect(approvalId).toBeTruthy();

    process.resolveApproval(approvalId as string, {
      decision: "approved"
    });
    await waitFor(() => decisions.length === 1);

    expect(decisions).toEqual(["approved"]);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("persists model updates and emits status with latest model", () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-model-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "fake",
      runnerMode: "fake",
      async *run() {
        return;
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_model",
        projectId: "project_model",
        agentSessionId: "as_model",
        provider: "fake",
        runnerMode: "fake",
        workspacePath,
        stateRoot,
        availableModels: ["default", "gpt-5.4"],
        availableModelOptions: [
          { id: "default", provider: "fake", runnerMode: "fake" },
          { id: "gpt-5.4", label: "GPT-5.4", provider: "fake", runnerMode: "fake" }
        ],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "gpt-5.5",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    const result = process.setModel("gpt-5.4");
    expect(result).toEqual({
      model: "gpt-5.4"
    });
    expect(process.snapshot().defaults.model).toBe("gpt-5.4");
    expect(readJsonFile(join(stateRoot, "runtime-defaults.json")).model).toBe("gpt-5.4");

    const statusEvents = process.replayBuffer.replayAfter().filter((event) => event.type === "status");
    expect(statusEvents).toHaveLength(1);
    expect(statusEvents[0]?.payload).toMatchObject({
      model: "gpt-5.4",
      processState: "idle",
      availableModels: ["default", "gpt-5.4"],
      availableModelOptions: [
        { id: "default", provider: "fake", runnerMode: "fake" },
        { id: "gpt-5.4", label: "GPT-5.4", provider: "fake", runnerMode: "fake" }
      ]
    });

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("rejects models outside the session model catalog", () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-model-catalog-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "fake",
      runnerMode: "fake",
      async *run() {
        return;
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_model_catalog",
        projectId: "project_model_catalog",
        agentSessionId: "as_model_catalog",
        provider: "fake",
        runnerMode: "fake",
        workspacePath,
        stateRoot,
        availableModels: ["glm-5.1", "kimi-k2.6"],
        availableModelOptions: [
          { id: "glm-5.1", label: "GLM 5.1", provider: "fake", runnerMode: "fake" },
          { id: "kimi-k2.6", label: "Kimi K2.6", provider: "fake", runnerMode: "fake" }
        ],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "glm-5.1",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    expect(() => process.setModel("unknown-model")).toThrow("MODEL_NOT_AVAILABLE");
    expect(process.snapshot().defaults.model).toBe("glm-5.1");

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("persists provider file changes and restores them through process APIs", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-observe-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    const provider: ProviderAdapter = {
      name: "fake",
      runnerMode: "fake",
      async *run(input) {
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "file_changed",
          payload: {
            path: "src/App.tsx",
            changeType: "updated",
            source: "provider"
          }
        });
        yield createEvent({
          sessionId: input.sessionId,
          runId: input.runId,
          type: "assistant.message",
          payload: {
            text: "done"
          }
        });
      }
    };

    const process = new DialogProcess(
      {
        agentDialogSessionId: "adlg_observe",
        projectId: "project_observe",
        agentSessionId: "as_observe",
        provider: "fake",
        runnerMode: "fake",
        workspacePath,
        stateRoot,
        availableModels: ["default"],
        gateway: { enabled: false, source: "none" }
      },
      provider,
      {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    );

    await process.queueMessage({
      messageId: "msg_observe",
      input: {
        text: "change file"
      }
    });
    await waitFor(() => process.snapshot().processState === "idle");

    expect(process.listWorkspaceChanges().changes).toEqual([
      expect.objectContaining({
        path: "src/App.tsx",
        changeType: "updated",
        source: "provider"
      })
    ]);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("queues git governance after a normal run leaves workspace changes", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-git-governance-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    createDirtyGitWorkspace(workspacePath);
    await installSkill(stateRoot, "vibe-work-git-governance");
    const inputs: ProviderUserMessage[] = [];
    const provider = completingProvider((input) => inputs.push(input));
    const process = createDialogProcess({ stateRoot, workspacePath, provider });

    await process.queueMessage({
      messageId: "msg_feature",
      input: {
        text: "实现一个功能"
      }
    });

    await waitFor(() => inputs.length === 2);

    expect(inputs[0]?.text).toBe("实现一个功能");
    expect(inputs[1]?.text).toContain("$vibe-work-git-governance");
    expect(inputs[1]?.text).toContain("本轮 AI 会话结束后的 workspace Git 状态");

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("does not queue git governance after a git governance run completes", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-git-governance-once-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    createDirtyGitWorkspace(workspacePath);
    await installSkill(stateRoot, "vibe-work-git-governance");
    const inputs: ProviderUserMessage[] = [];
    const provider = completingProvider((input) => inputs.push(input));
    const process = createDialogProcess({ stateRoot, workspacePath, provider });

    await process.queueMessage({
      messageId: "msg_feature",
      input: {
        text: "实现一个功能"
      }
    });

    await waitFor(() => inputs.length === 2);
    await waitFor(() => process.snapshot().processState === "idle");
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(inputs).toHaveLength(2);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("does not queue git governance when the workspace is clean", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-git-clean-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    createCleanGitWorkspace(workspacePath);
    const inputs: ProviderUserMessage[] = [];
    const provider = completingProvider((input) => inputs.push(input));
    const process = createDialogProcess({ stateRoot, workspacePath, provider });

    await process.queueMessage({
      messageId: "msg_no_change",
      input: {
        text: "只回答问题"
      }
    });

    await waitFor(() => process.snapshot().processState === "idle");
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(inputs).toHaveLength(1);

    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("does not queue git governance when the git governance skill is not installed", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-git-no-skill-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const workspacePath = join(sandboxDir, "project");
    createDirtyGitWorkspace(workspacePath);
    const inputs: ProviderUserMessage[] = [];
    const provider = completingProvider((input) => inputs.push(input));
    const process = createDialogProcess({ stateRoot, workspacePath, provider });

    await process.queueMessage({
      messageId: "msg_feature",
      input: {
        text: "实现一个功能"
      }
    });

    await waitFor(() => process.snapshot().processState === "idle");
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(inputs).toHaveLength(1);

    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

function readJsonFile(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readTranscriptFile(path: string): Array<{ type: string; seq: number }> {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as { type: string; seq: number });
}

function createDialogProcess(input: {
  stateRoot: string;
  workspacePath: string;
  provider: ProviderAdapter;
  activeRunTimeoutMs?: number;
}) {
  return new DialogProcess(
    {
      agentDialogSessionId: "adlg_queue",
      projectId: "project_queue",
      agentSessionId: "as_queue",
      provider: input.provider.name,
      runnerMode: input.provider.runnerMode,
      workspacePath: input.workspacePath,
      stateRoot: input.stateRoot,
      availableModels: ["default"],
      gateway: { enabled: false, source: "none" }
    },
    input.provider,
    {
      model: "default",
      permissionMode: "acceptEdits",
      thinkingEnabled: true
    },
    null,
    1,
    {
      activeRunTimeoutMs: input.activeRunTimeoutMs ?? 0
    }
  );
}

function completingProvider(onRun?: (message: ProviderUserMessage) => void): ProviderAdapter {
  return {
    name: "fake",
    runnerMode: "fake",
    async *run(message) {
      onRun?.(message);
      yield createEvent({
        sessionId: message.sessionId,
        runId: message.runId,
        type: "turn.completed",
        payload: {
          status: "completed"
        }
      });
    }
  };
}

function createDirtyGitWorkspace(workspacePath: string): void {
  createCleanGitWorkspace(workspacePath);
  writeFileSync(join(workspacePath, "README.md"), "# demo\nchanged\n", "utf8");
}

function createCleanGitWorkspace(workspacePath: string): void {
  mkdirSync(workspacePath, { recursive: true });
  execFileSync("git", ["init", "-b", "main"], { cwd: workspacePath, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: workspacePath, stdio: "ignore" });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: workspacePath, stdio: "ignore" });
  writeFileSync(join(workspacePath, "README.md"), "# demo\n", "utf8");
  execFileSync("git", ["add", "README.md"], { cwd: workspacePath, stdio: "ignore" });
  execFileSync("git", ["commit", "-m", "init"], { cwd: workspacePath, stdio: "ignore" });
}

async function installSkill(stateRoot: string, skillCode: string): Promise<void> {
  await new SkillRegistryStore(stateRoot).upsert({
    skillCode,
    displayName: skillCode,
    description: "test skill",
    sourceType: "official",
    category: {
      categoryCode: "development",
      displayName: "开发功能"
    },
    versionName: "1.0.0",
    artifactId: 1,
    sha256: "sha256",
    installPath: `.skills/${skillCode}`,
    entryPath: `.skills/${skillCode}/SKILL.md`,
    source: "control_plane",
    installedAt: new Date().toISOString()
  });
}

function blockingProvider(input: { onRun?: (message: ProviderUserMessage) => void } = {}): ProviderAdapter {
  return {
    name: "codex",
    runnerMode: "codex_app_server",
    async *run(message) {
      input.onRun?.(message);
      await new Promise<void>((_resolve, reject) => {
        if (message.abortSignal?.aborted) {
          reject(new Error("ABORTED"));
          return;
        }
        message.abortSignal?.addEventListener("abort", () => reject(new Error("ABORTED")), { once: true });
      });
    }
  };
}
