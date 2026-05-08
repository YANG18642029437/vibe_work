import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server";

describe("session routes", () => {
  it("returns health", async () => {
    const app = await buildServer();

    const response = await app.inject({
      method: "GET",
      url: "/healthz"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: "ok",
      service: "agent-dialog"
    });

    await app.close();
  });

  it("creates a session and accepts a message", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-routes-"));
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_demo",
        agentSessionId: "as_demo",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: "/tmp/project_demo",
        stateRoot: join(sandboxDir, ".agent-state"),
        defaults: {
          model: "default",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const created = createResponse.json();
    expect(created.agentDialogSessionId).toMatch(/^adlg_/);

    const messageResponse = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/messages`,
      payload: {
        messageId: "msg_demo",
        input: {
          text: "hello"
        },
        overrides: {
          model: "gpt-5.5",
          permissionMode: "plan",
          thinkingEnabled: true
        },
        client: {
          browserClientId: "browser_demo"
        }
      }
    });

    expect(messageResponse.statusCode).toBe(200);
    expect(messageResponse.json()).toMatchObject({
      accepted: true,
      queuedPosition: 0,
      effective: {
        model: "gpt-5.5",
        permissionMode: "plan",
        thinkingEnabled: true
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 120));

    const interruptResponse = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/interrupt`
    });
    expect(interruptResponse.statusCode).toBe(200);
    expect(interruptResponse.json()).toMatchObject({
      interrupted: false,
      reason: "NO_ACTIVE_RUN"
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
});
