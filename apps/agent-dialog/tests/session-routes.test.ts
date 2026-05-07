import { describe, expect, it } from "vitest";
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
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_demo",
        agentSessionId: "as_demo",
        provider: "codex",
        runnerMode: "codex_exec",
        workspacePath: "/tmp/project_demo"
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
        text: "hello"
      }
    });

    expect(messageResponse.statusCode).toBe(200);
    expect(messageResponse.json()).toMatchObject({
      accepted: true,
      queuedAs: "current"
    });

    await app.close();
  });
});
