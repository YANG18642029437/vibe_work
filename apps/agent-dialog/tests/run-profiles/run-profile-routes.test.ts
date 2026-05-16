import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildServer } from "../../src/server";

describe("run profile routes", () => {
  it("lists and saves session run profiles", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "run-profile-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    try {
      const created = await app.inject({
        method: "POST",
        url: "/v1/sessions",
        payload: {
          projectId: "project_run_profiles",
          agentSessionId: "as_run_profiles",
          provider: "fake",
          runnerMode: "fake",
          workspacePath: workspaceDir,
          stateRoot: join(sandboxDir, ".agent-state"),
          defaults: {
            model: "default",
            permissionMode: "acceptEdits",
            thinkingEnabled: true
          }
        }
      });
      const sessionId = created.json().agentDialogSessionId;

      const emptyResponse = await app.inject({
        method: "GET",
        url: `/v1/sessions/${sessionId}/run-profiles`
      });
      expect(emptyResponse.statusCode).toBe(200);
      expect(emptyResponse.json()).toMatchObject({
        sessionId,
        index: {
          schemaVersion: 1,
          profiles: []
        }
      });

      const saveResponse = await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/run-profiles`,
        payload: {
          index: {
            schemaVersion: 1,
            generatedBy: "vibe-work-workspace-preview",
            updatedAt: "2026-05-15T00:00:00.000Z",
            profiles: [
              {
                profileId: "web",
                name: "Web 前端",
                type: "frontend",
                cwd: ".",
                startCommand: "node server.js",
                ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
                healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200 },
                runMode: "manual"
              }
            ]
          }
        }
      });
      expect(saveResponse.statusCode).toBe(200);
      expect(saveResponse.json().index.profiles[0]).toMatchObject({
        profileId: "web",
        name: "Web 前端",
        startCommand: "node server.js"
      });

      const listResponse = await app.inject({
        method: "GET",
        url: `/v1/sessions/${sessionId}/run-profiles`
      });
      expect(listResponse.statusCode).toBe(200);
      expect(listResponse.json().index.profiles[0].profileId).toBe("web");
    } finally {
      await app.close();
      rmSync(sandboxDir, { recursive: true, force: true });
    }
  });
});
