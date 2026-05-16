import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentEventEnvelope } from "../src/events/agent-event";
import { subscribeToProcess } from "../src/sessions/session-subscription";
import { SessionSupervisor } from "../src/sessions/session-supervisor";

describe("session subscription", () => {
  it("includes permission mode snapshot in connected event", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-connected-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const supervisor = new SessionSupervisor();
    const session = await supervisor.createSession({
      projectId: "project_mode",
      agentSessionId: "as_mode",
      provider: "codex",
      runnerMode: "codex_app_server",
      workspacePath: "/tmp/project_mode",
      stateRoot,
      defaults: {
        model: "gpt-5.5",
        permissionMode: "plan",
        thinkingEnabled: true
      }
    });
    const process = supervisor.requireProcess(session.agentDialogSessionId);
    const events: AgentEventEnvelope[] = [];

    const cleanup = subscribeToProcess(process, {
      browserClientId: "browser_mode",
      write: (event) => events.push(event),
      close: () => undefined
    });

    const connected = events.find((event) => event.type === "connected");
    expect(connected?.payload).toMatchObject({
      snapshot: {
        processState: "idle",
        defaults: {
          model: "gpt-5.5",
          permissionMode: "plan",
          thinkingEnabled: true
        },
        modeVersion: 1
      }
    });

    cleanup();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("notifies the previous browser when a new browser takes over", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-sub-"));
    const stateRoot = join(sandboxDir, ".agent-state");
    const supervisor = new SessionSupervisor();
    const session = await supervisor.createSession({
      projectId: "project_demo",
      agentSessionId: "as_demo",
      provider: "codex",
      runnerMode: "codex_app_server",
      workspacePath: "/tmp/project_demo",
      stateRoot,
      defaults: {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    });
    const process = supervisor.requireProcess(session.agentDialogSessionId);
    const firstEvents: AgentEventEnvelope[] = [];
    const secondEvents: AgentEventEnvelope[] = [];
    let firstClosed = false;

    const cleanupFirst = subscribeToProcess(process, {
      browserClientId: "browser_one",
      write: (event) => firstEvents.push(event),
      close: () => {
        firstClosed = true;
      }
    });

    const cleanupSecond = subscribeToProcess(process, {
      browserClientId: "browser_two",
      write: (event) => secondEvents.push(event),
      close: () => undefined
    });

    expect(firstEvents.map((event) => event.type)).toContain("browser.takeover");
    expect(secondEvents.map((event) => event.type)).not.toContain("browser.takeover");
    expect(secondEvents.map((event) => event.type)).toContain("connected");
    expect(firstClosed).toBe(true);
    expect(readJsonFile(join(stateRoot, "browser-lease.json")).browserClientId).toBe("browser_two");
    expect(readJsonFile(join(stateRoot, "browser-lease.json")).replacedPrevious).toBe(true);

    cleanupSecond();
    cleanupFirst();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

function readJsonFile(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}
