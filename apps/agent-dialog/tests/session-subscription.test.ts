import { describe, expect, it } from "vitest";
import type { AgentEventEnvelope } from "../src/events/agent-event";
import { subscribeToProcess } from "../src/sessions/session-subscription";
import { SessionSupervisor } from "../src/sessions/session-supervisor";

describe("session subscription", () => {
  it("notifies the previous browser when a new browser takes over", async () => {
    const supervisor = new SessionSupervisor();
    const session = await supervisor.createSession({
      projectId: "project_demo",
      agentSessionId: "as_demo",
      provider: "codex",
      runnerMode: "codex_app_server",
      workspacePath: "/tmp/project_demo",
      stateRoot: "/workspace/.agent-state",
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

    expect(firstEvents.map((event) => event.type)).toContain("browser_takeover");
    expect(secondEvents.map((event) => event.type)).not.toContain("browser_takeover");
    expect(secondEvents.map((event) => event.type)).toContain("connected");
    expect(firstClosed).toBe(true);

    cleanupSecond();
    cleanupFirst();
  });
});
