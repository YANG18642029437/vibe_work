import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server";

describe("runtime config routes", () => {
  it("returns a structured 404 when listing configs for a missing session", async () => {
    const app = await buildServer();
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/sessions/adlg_missing/runtime-configs"
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({
        error: {
          code: "SESSION_NOT_FOUND"
        }
      });
    } finally {
      await app.close();
    }
  });

  it("upserts runtime configs in the active session state root", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "runtime-config-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));

      const response = await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/runtime-configs`,
        payload: {
          configType: "git.remote",
          configData: {
            configKey: "origin",
            remoteName: "origin",
            remoteUrl: "https://github.com/example/repo.git"
          }
        }
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        sessionId,
        config: {
          configType: "git.remote",
          configData: {
            configKey: "origin",
            remoteName: "origin",
            remoteUrl: "https://github.com/example/repo.git"
          },
          restorePolicy: "sandbox_local",
          sync: { status: "unsynced" }
        }
      });

      const listResponse = await app.inject({
        method: "GET",
        url: `/v1/sessions/${sessionId}/runtime-configs`
      });
      expect(listResponse.statusCode).toBe(200);
      expect(findConfig(listResponse.json().configs, "git.remote", "origin")).toMatchObject({
        configType: "git.remote",
        configData: {
          configKey: "origin",
          remoteName: "origin",
          remoteUrl: "https://github.com/example/repo.git"
        }
      });
    } finally {
      await app.close();
    }
  });

  it("keeps manual sync non-blocking when callback config is absent", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "runtime-config-sync-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/runtime-configs`,
        payload: {
          configType: "git.remote",
          configData: {
            configKey: "origin",
            remoteName: "origin",
            remoteUrl: "https://github.com/example/repo.git"
          }
        }
      });

      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/runtime-configs/sync`,
        payload: {
          configs: [{ configType: "git.remote", configKey: "origin" }]
        }
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        sessionId,
        attemptedCount: 1,
        callback: {
          accepted: false,
          disabled: true
        }
      });

      const listResponse = await app.inject({
        method: "GET",
        url: `/v1/sessions/${sessionId}/runtime-configs`
      });
      expect(findConfig(listResponse.json().configs, "git.remote", "origin")?.sync).toMatchObject({
        status: "disabled",
        lastSyncError: "callback disabled"
      });
    } finally {
      await app.close();
    }
  });
});

async function createFakeSession(
  app: Awaited<ReturnType<typeof buildServer>>,
  workspacePath: string,
  stateRoot: string
): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: "project_runtime_config",
      agentSessionId: "as_runtime_config",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      defaults: {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId;
}

function findConfig(
  configs: Array<{ configType: string; configData: { configKey: string }; sync?: unknown }>,
  configType: string,
  configKey: string
) {
  return configs.find((config) => config.configType === configType && config.configData.configKey === configKey);
}
