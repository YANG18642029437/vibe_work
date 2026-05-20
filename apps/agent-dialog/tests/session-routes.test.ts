import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server";
import { SessionMetadataStore } from "../src/sessions/session-metadata-store";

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
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(join(workspaceDir, "src"), { recursive: true });
    writeFileSync(join(workspaceDir, "src", "App.tsx"), "export const App = () => null;\n", "utf8");
    mkdirSync(join(workspaceDir, ".agent-state", "runtime-configs"), { recursive: true });
    writeFileSync(join(workspaceDir, ".agent-state", "runtime-configs", "workspace.json"), "{}", "utf8");
    writeFileSync(join(workspaceDir, "report.pdf"), "%PDF-1.7\n", "utf8");
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_demo",
        agentSessionId: "as_demo",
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
    expect(createResponse.statusCode).toBe(200);
    const created = createResponse.json();
    expect(created.agentDialogSessionId).toMatch(/^adlg_/);
    expect(created.permissionMode).toBe("acceptEdits");
    expect(created.modeVersion).toBe(1);
    expect(created.availableModels).toEqual(expect.arrayContaining(["default"]));
    expect(created.availableModelOptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "default",
          provider: "fake",
          runnerMode: "fake"
        })
      ])
    );
    expect(created.gateway).toMatchObject({
      enabled: false,
      source: "none"
    });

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

    const modeResponse = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/mode`,
      payload: {
        permissionMode: "default"
      }
    });
    expect(modeResponse.statusCode).toBe(200);
    expect(modeResponse.json()).toMatchObject({
      permissionMode: "default",
      modeVersion: 2
    });

    const modelResponse = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/model`,
      payload: {
        model: "default"
      }
    });
    expect(modelResponse.statusCode).toBe(200);
    expect(modelResponse.json()).toMatchObject({
      model: "default"
    });

    const invalidModelResponse = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/model`,
      payload: {
        model: "missing-model"
      }
    });
    expect(invalidModelResponse.statusCode).toBe(400);
    expect(invalidModelResponse.json()).toMatchObject({
      error: {
        code: "MODEL_NOT_AVAILABLE",
        message: "MODEL_NOT_AVAILABLE"
      }
    });

    const filesResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`
    });
    expect(filesResponse.statusCode).toBe(200);
    expect(filesResponse.json().entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "src",
          type: "directory"
        })
      ])
    );
    expect(filesResponse.json().entries).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ".agent-state/runtime-configs/workspace.json" })])
    );

    const hiddenFilesResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files?path=.agent-state%2Fruntime-configs&showHidden=true`
    });
    expect(hiddenFilesResponse.statusCode).toBe(200);
    expect(hiddenFilesResponse.json().entries).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ".agent-state/runtime-configs/workspace.json" })])
    );

    const readResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/read?path=src/App.tsx`
    });
    expect(readResponse.statusCode).toBe(200);
    expect(readResponse.json()).toMatchObject({
      path: "src/App.tsx"
    });
    expect(readResponse.json().content).toContain("export const App");

    const previewResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/preview?path=report.pdf`
    });
    expect(previewResponse.statusCode).toBe(200);
    expect(previewResponse.json()).toMatchObject({
      path: "report.pdf",
      kind: "pdf",
      mimeType: "application/pdf",
      preview: {
        type: "pdf",
        url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=report.pdf`
      }
    });

    const rawResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=report.pdf`
    });
    expect(rawResponse.statusCode).toBe(200);
    expect(rawResponse.headers["content-type"]).toContain("application/pdf");
    expect(rawResponse.body).toContain("%PDF-1.7");

    const traversalResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/read?path=../secret.txt`
    });
    expect(traversalResponse.statusCode).toBe(400);
    expect(traversalResponse.json()).toMatchObject({
      error: {
        code: "INVALID_FILE_PATH"
      }
    });

    const missingFileResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/read?path=src/Missing.tsx`
    });
    expect(missingFileResponse.statusCode).toBe(404);
    expect(missingFileResponse.json()).toMatchObject({
      error: {
        code: "FILE_NOT_FOUND"
      }
    });

    writeFileSync(join(workspaceDir, "README.md"), "# Preview\n", "utf8");
    writeFileSync(join(workspaceDir, "manual.pdf"), Buffer.from("%PDF-1.4\n"));

    const markdownPreviewResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/preview?path=README.md`
    });
    expect(markdownPreviewResponse.statusCode).toBe(200);
    expect(markdownPreviewResponse.json()).toMatchObject({
      path: "README.md",
      kind: "markdown",
      preview: {
        type: "markdown",
        content: "# Preview\n"
      }
    });

    const manualRawResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=manual.pdf`
    });
    expect(manualRawResponse.statusCode).toBe(200);
    expect(manualRawResponse.headers["content-type"]).toContain("application/pdf");

    const rawTraversalResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/raw?path=../secret.pdf`
    });
    expect(rawTraversalResponse.statusCode).toBe(400);
    expect(rawTraversalResponse.json()).toMatchObject({
      error: {
        code: "INVALID_FILE_PATH"
      }
    });

    const transcriptResponse = await waitForTranscriptEvents(app, created.agentDialogSessionId, (events) =>
      events.some((event) => event.type === "turn.completed")
    );
    expect(transcriptResponse.statusCode).toBe(200);
    expect(transcriptResponse.json()).toMatchObject({
      sessionId: created.agentDialogSessionId,
      hasMore: false
    });
    expect(transcriptResponse.json().events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "mode-change" }),
        expect.objectContaining({
          type: "mode-change",
          payload: expect.objectContaining({
            permissionMode: "default",
            modeVersion: 2
          })
        }),
        expect.objectContaining({ type: "message.user" }),
        expect.objectContaining({ type: "turn.completed" })
      ])
    );
    expect(existsSync(join(sandboxDir, ".agent-state", "history", "index.json"))).toBe(true);
    expect(existsSync(join(sandboxDir, ".agent-state", "transcript-events.jsonl"))).toBe(false);
    const latestTranscriptResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/transcript?direction=backward&limit=2`
    });
    expect(latestTranscriptResponse.statusCode).toBe(200);
    expect(latestTranscriptResponse.json()).toMatchObject({
      sessionId: created.agentDialogSessionId,
      page: expect.objectContaining({
        hasMoreBefore: expect.any(Boolean),
        hasMoreAfter: false
      })
    });
    expect(latestTranscriptResponse.json().events.length).toBeLessThanOrEqual(2);

    const latestSeq = latestTranscriptResponse.json().latestSeq;
    const forwardTranscriptResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/transcript?direction=forward&afterSeq=${latestSeq}&limit=2`
    });
    expect(forwardTranscriptResponse.statusCode).toBe(200);
    expect(forwardTranscriptResponse.json()).toMatchObject({
      events: [],
      page: expect.objectContaining({
        hasMoreAfter: false
      })
    });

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

  it("restores existing session id with restore_or_create", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-restore-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const stateRoot = join(sandboxDir, ".agent-state");

    const appA = await buildServer();
    const createA = await appA.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore",
        agentSessionId: "as_restore",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "default",
          thinkingEnabled: true
        }
      }
    });
    expect(createA.statusCode).toBe(200);
    const firstSessionId = createA.json().agentDialogSessionId;
    expect(new SessionMetadataStore(stateRoot).listSessions({ includeArchived: true }).sessions).toEqual([
      expect.objectContaining({
        agentDialogSessionId: firstSessionId,
        agentSessionId: "as_restore"
      })
    ]);

    const modeUpdate = await appA.inject({
      method: "PUT",
      url: `/v1/sessions/${firstSessionId}/mode`,
      payload: {
        permissionMode: "plan"
      }
    });
    expect(modeUpdate.statusCode).toBe(200);
    expect(modeUpdate.json()).toMatchObject({
      permissionMode: "plan",
      modeVersion: 2
    });

    const modelUpdate = await appA.inject({
      method: "PUT",
      url: `/v1/sessions/${firstSessionId}/model`,
      payload: {
        model: "default"
      }
    });
    expect(modelUpdate.statusCode).toBe(200);
    expect(modelUpdate.json()).toMatchObject({
      model: "default"
    });

    await appA.close();

    const sessionFile = join(stateRoot, "session.json");
    writeFileSync(
      sessionFile,
      JSON.stringify({ ...JSON.parse(readFileSync(sessionFile, "utf8")), externalSessionId: null }, null, 2),
      "utf8"
    );

    const appB = await buildServer();
    const restoreB = await appB.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore",
        agentSessionId: "as_restore",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        },
        requestedSessionId: firstSessionId,
        restorePolicy: "restore_or_create",
        externalSessionId: "external_from_control_plane"
      }
    });
    expect(restoreB.statusCode).toBe(200);
    expect(restoreB.json().agentDialogSessionId).toBe(firstSessionId);
    expect(restoreB.json().externalSessionId).toBe("external_from_control_plane");
    expect(restoreB.json()).toMatchObject({
      defaults: expect.objectContaining({
        model: "default"
      }),
      permissionMode: "plan",
      modeVersion: 2
    });
    expect(new SessionMetadataStore(stateRoot).listSessions({ includeArchived: true }).sessions).toHaveLength(1);

    await appB.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("refreshes restored session model catalog from current gateway config", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-restore-models-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const stateRoot = join(sandboxDir, ".agent-state");
    const oldGateway = {
      enabled: true,
      baseUrl: "http://gateway.local",
      apiKey: "secret",
      timeoutMs: 60000,
      models: [
        { id: "gpt-5.5", label: "GPT-5.5", provider: "codex" as const, runnerMode: "codex_app_server" as const },
        { id: "deepseek-chat", label: "DeepSeek Chat", provider: "codex" as const, runnerMode: "codex_app_server" as const }
      ]
    };
    const newGateway = {
      ...oldGateway,
      models: [
        { id: "gpt-5.5", label: "GPT-5.5", provider: "codex" as const, runnerMode: "codex_app_server" as const },
        { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex" as const, runnerMode: "codex_app_server" as const }
      ]
    };

    const appA = await buildServer({ gateway: oldGateway });
    const createA = await appA.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore_models",
        agentSessionId: "as_restore_models",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    expect(createA.statusCode).toBe(200);
    expect(createA.json().availableModels).toEqual(["gpt-5.5", "deepseek-chat"]);
    const firstSessionId = createA.json().agentDialogSessionId;
    await appA.close();

    const appB = await buildServer({ gateway: newGateway });
    const restoreB = await appB.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore_models",
        agentSessionId: "as_restore_models",
        provider: "codex",
        runnerMode: "codex_app_server",
        workspacePath: workspaceDir,
        stateRoot,
        requestedSessionId: firstSessionId,
        restorePolicy: "restore_or_create",
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    expect(restoreB.statusCode).toBe(200);
    expect(restoreB.json().availableModels).toEqual(["gpt-5.5", "kimi-k2.6"]);
    expect(restoreB.json().availableModelOptions).toEqual([
      { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" },
      { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" }
    ]);

    await appB.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("mutates workspace files through session routes", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-file-mutations-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(join(workspaceDir, "src"), { recursive: true });
    writeFileSync(join(workspaceDir, "src", "App.tsx"), "export const App = () => null\n", "utf8");
    const app = await buildServer();
    const created = await createTestSession(app, {
      workspacePath: workspaceDir,
      stateRoot,
      projectId: "project_file_mutations",
      agentSessionId: "as_file_mutations"
    });

    const createFile = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
      payload: { path: "src/NewFile.ts", content: "export const value = 1\n" }
    });
    expect(createFile.statusCode).toBe(200);
    expect(createFile.json()).toMatchObject({ path: "src/NewFile.ts", type: "file" });

    const saveFile = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
      payload: { path: "src/NewFile.ts", content: "export const value = 2\n" }
    });
    expect(saveFile.statusCode).toBe(200);
    expect(readFileSync(join(workspaceDir, "src", "NewFile.ts"), "utf8")).toContain("2");

    const createDirectory = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/directories`,
      payload: { path: "src/components" }
    });
    expect(createDirectory.statusCode).toBe(200);
    expect(createDirectory.json()).toMatchObject({ path: "src/components", type: "directory" });

    const upload = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/upload?directory=src%2Fcomponents`,
      ...multipartPayload("files", "notes.md", "# Notes\n", "text/markdown")
    });
    expect(upload.statusCode).toBe(200);
    expect(upload.json().files[0]).toMatchObject({ path: "src/components/notes.md", type: "file" });
    expect(readFileSync(join(workspaceDir, "src", "components", "notes.md"), "utf8")).toBe("# Notes\n");

    const moveFile = await app.inject({
      method: "PATCH",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/move`,
      payload: { fromPath: "src/NewFile.ts", toPath: "src/RenamedFile.ts" }
    });
    expect(moveFile.statusCode).toBe(200);
    expect(moveFile.json()).toMatchObject({ path: "src/RenamedFile.ts", type: "file" });

    const deleteFile = await app.inject({
      method: "DELETE",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
      payload: { path: "src/RenamedFile.ts" }
    });
    expect(deleteFile.statusCode).toBe(200);
    expect(deleteFile.json()).toEqual({ path: "src/RenamedFile.ts", deleted: true });

    const traversal = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`,
      payload: { path: "../secret.txt", content: "secret" }
    });
    expect(traversal.statusCode).toBe(400);
    expect(traversal.json().error.code).toBe("INVALID_FILE_PATH");

    mkdirSync(join(workspaceDir, ".agent-state"), { recursive: true });
    writeFileSync(join(workspaceDir, ".agent-state", "session.json"), "{}", "utf8");
    const protectedWrite = await app.inject({
      method: "PUT",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files?showHidden=true`,
      payload: { path: ".agent-state/session.json", content: "{\"dirty\":true}" }
    });
    expect(protectedWrite.statusCode).toBe(403);
    expect(protectedWrite.json().error.code).toBe("WORKSPACE_WEB_MUTATION_FORBIDDEN");

    const changes = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/workspace/changes`
    });
    expect(changes.statusCode).toBe(200);
    expect(changes.json().changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "src/RenamedFile.ts", changeType: "deleted" }),
        expect.objectContaining({ path: "src/components/notes.md", changeType: "created" })
      ])
    );

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("restores the current session from state root when restore_or_create omits requestedSessionId", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-restore-current-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const stateRoot = join(sandboxDir, ".agent-state");

    const appA = await buildServer();
    const createA = await appA.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore_current",
        agentSessionId: "as_restore_current",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    expect(createA.statusCode).toBe(200);
    const firstSessionId = createA.json().agentDialogSessionId;
    await appA.close();

    const appB = await buildServer();
    const restoreB = await appB.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_restore_current",
        agentSessionId: "as_restore_current",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        },
        restorePolicy: "restore_or_create"
      }
    });

    expect(restoreB.statusCode).toBe(200);
    expect(restoreB.json().agentDialogSessionId).toBe(firstSessionId);
    expect(new SessionMetadataStore(stateRoot).listSessions({ includeArchived: true }).sessions).toHaveLength(1);

    await appB.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("returns queue status for a session", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-queue-route-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const created = await createTestSession(app, {
      workspacePath: workspaceDir,
      stateRoot: join(sandboxDir, ".agent-state")
    });

    const response = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/queue`
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      sessionId: created.agentDialogSessionId,
      queuedCount: 0,
      queuedMessages: []
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("returns not found when cancelling a missing queued run", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-queue-cancel-route-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const created = await createTestSession(app, {
      workspacePath: workspaceDir,
      stateRoot: join(sandboxDir, ".agent-state")
    });

    const response = await app.inject({
      method: "DELETE",
      url: `/v1/sessions/${created.agentDialogSessionId}/queue/run_missing`
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: expect.objectContaining({ code: "RUN_NOT_FOUND" })
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("exposes session metadata list, read, and patch routes", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-metadata-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_metadata",
        agentSessionId: "as_metadata",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot: join(sandboxDir, ".agent-state"),
        defaults: {
          model: "gpt-5.5",
          permissionMode: "default",
          thinkingEnabled: true
        }
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const sessionId = createResponse.json().agentDialogSessionId;

    const listResponse = await app.inject({
      method: "GET",
      url: "/v1/sessions?projectId=project_metadata"
    });
    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json().sessions).toEqual([
      expect.objectContaining({
        agentDialogSessionId: sessionId,
        agentSessionId: "as_metadata"
      })
    ]);

    const metadataResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/metadata`
    });
    expect(metadataResponse.statusCode).toBe(200);
    expect(metadataResponse.json()).toMatchObject({
      agentDialogSessionId: sessionId,
      titleSource: "fallback",
      starred: false,
      archived: false
    });

    const patchResponse = await app.inject({
      method: "PATCH",
      url: `/v1/sessions/${sessionId}/metadata`,
      payload: {
        title: "README 初始化",
        starred: true,
        archived: true
      }
    });
    expect(patchResponse.statusCode).toBe(200);
    expect(patchResponse.json()).toMatchObject({
      agentDialogSessionId: sessionId,
      title: "README 初始化",
      titleSource: "manual",
      starred: true,
      archived: true
    });

    const emptyTitleResponse = await app.inject({
      method: "PATCH",
      url: `/v1/sessions/${sessionId}/metadata`,
      payload: {
        title: " "
      }
    });
    expect(emptyTitleResponse.statusCode).toBe(400);
    expect(emptyTitleResponse.json()).toMatchObject({
      error: {
        code: "INVALID_SESSION_METADATA"
      }
    });

    const defaultListAfterArchive = await app.inject({
      method: "GET",
      url: "/v1/sessions?projectId=project_metadata"
    });
    expect(defaultListAfterArchive.statusCode).toBe(200);
    expect(defaultListAfterArchive.json().sessions).toEqual([]);

    const archivedListResponse = await app.inject({
      method: "GET",
      url: "/v1/sessions?projectId=project_metadata&includeArchived=true"
    });
    expect(archivedListResponse.statusCode).toBe(200);
    expect(archivedListResponse.json().sessions).toEqual([
      expect.objectContaining({
        agentDialogSessionId: sessionId,
        archived: true
      })
    ]);

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("archives historical session metadata after only the current session is restored", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-archive-history-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const stateRoot = join(sandboxDir, ".agent-state");
    const firstApp = await buildServer();

    const firstSession = await createTestSession(firstApp, {
      projectId: "project_archive_history",
      agentSessionId: "as_archive_history_1",
      workspacePath: workspaceDir,
      stateRoot
    });
    await createTestSession(firstApp, {
      projectId: "project_archive_history",
      agentSessionId: "as_archive_history_2",
      workspacePath: workspaceDir,
      stateRoot
    });
    await firstApp.close();

    const secondApp = await buildServer();
    const restored = await secondApp.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_archive_history",
        agentSessionId: "as_archive_history_2",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        },
        restorePolicy: "restore_or_create"
      }
    });
    expect(restored.statusCode).toBe(200);

    const archiveHistorical = await secondApp.inject({
      method: "PATCH",
      url: `/v1/sessions/${firstSession.agentDialogSessionId}/metadata`,
      payload: {
        archived: true
      }
    });

    expect(archiveHistorical.statusCode).toBe(200);
    expect(archiveHistorical.json()).toMatchObject({
      agentDialogSessionId: firstSession.agentDialogSessionId,
      archived: true
    });

    const visibleList = await secondApp.inject({
      method: "GET",
      url: "/v1/sessions?projectId=project_archive_history"
    });
    expect(visibleList.statusCode).toBe(200);
    expect(visibleList.json().sessions).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          agentDialogSessionId: firstSession.agentDialogSessionId
        })
      ])
    );

    await secondApp.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("resolves pending approval from fake provider", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-agent-dialog-approval-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_approval",
        agentSessionId: "as_approval",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot: join(sandboxDir, ".agent-state"),
        defaults: {
          model: "gpt-5.5",
          permissionMode: "default",
          thinkingEnabled: true
        }
      }
    });
    const created = createResponse.json();

    await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/messages`,
      payload: {
        input: {
          text: "/approve-demo"
        }
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 80));

    const transcript = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/transcript?afterSeq=0&limit=100`
    });
    const approvalRequested = transcript.json().events.find((event: { type: string }) => event.type === "approval.requested");
    expect(approvalRequested).toBeDefined();
    expect(approvalRequested.payload.approvalId).toBeTruthy();

    const resolveResponse = await app.inject({
      method: "POST",
      url: `/v1/sessions/${created.agentDialogSessionId}/approvals/${approvalRequested.payload.approvalId}`,
      payload: {
        decision: "approve_accept_edits"
      }
    });
    expect(resolveResponse.statusCode).toBe(200);
    expect(resolveResponse.json()).toMatchObject({
      accepted: true,
      approvalId: approvalRequested.payload.approvalId,
      decision: "approve_accept_edits",
      permissionMode: "acceptEdits",
      modeVersion: 2
    });

    const transcriptAfterResolve = await app.inject({
      method: "GET",
      url: `/v1/sessions/${created.agentDialogSessionId}/transcript?afterSeq=0&limit=200`
    });
    const modeChange = transcriptAfterResolve.json().events.find((event: { type: string }) => event.type === "mode-change");
    expect(modeChange).toBeDefined();
    expect(modeChange.payload).toMatchObject({
      permissionMode: "acceptEdits",
      modeVersion: 2
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("rejects message attachments that point outside stateRoot uploads", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-attachment-message-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_attachment",
        agentSessionId: "as_attachment",
        provider: "fake",
        runnerMode: "fake",
        workspacePath: workspaceDir,
        stateRoot,
        defaults: {
          model: "default",
          permissionMode: "acceptEdits",
          thinkingEnabled: true
        }
      }
    });
    const sessionId = createResponse.json().agentDialogSessionId;

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/messages`,
      payload: {
        input: {
          text: "read it",
          attachments: [
            {
              uploadId: "upload_bad",
              fileName: "secret.md",
              mimeType: "text/markdown",
              sizeBytes: 1,
              sha256: "abc",
              storage: {
                kind: "agent_state",
                relativePath: "uploads/upload_bad/../../secret.md"
              },
              createdAt: "2026-05-11T12:00:00.000Z"
            }
          ]
        }
      }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: "UPLOAD_INVALID_PATH"
      }
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("returns workspace git status and changed files", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-workspace-observation-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: {
        projectId: "project_observe",
        agentSessionId: "as_observe",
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
    expect(createResponse.statusCode).toBe(200);
    const sessionId = createResponse.json().agentDialogSessionId;

    const gitResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/workspace/git/status`
    });
    expect(gitResponse.statusCode).toBe(200);
    expect(gitResponse.json()).toMatchObject({
      sessionId,
      git: {
        available: true,
        isRepo: false,
        clean: true
      },
      files: []
    });

    const ensureResponse = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/workspace/git/ensure`
    });
    expect(ensureResponse.statusCode).toBe(200);
    expect(ensureResponse.json()).toMatchObject({
      sessionId,
      git: {
        available: true,
        isRepo: true
      }
    });
    expect(readFileSync(join(workspaceDir, ".gitignore"), "utf8")).toContain(".agent-state/");

    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: workspaceDir });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: workspaceDir });
    writeFileSync(join(workspaceDir, "README.md"), "before\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: workspaceDir });
    execFileSync("git", ["commit", "-m", "init"], { cwd: workspaceDir });
    writeFileSync(join(workspaceDir, "README.md"), "after\n", "utf8");

    const diffResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/workspace/git/diff?path=README.md`
    });
    expect(diffResponse.statusCode).toBe(200);
    expect(diffResponse.json().diff).toContain("+after");

    const logResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/workspace/git/log`
    });
    expect(logResponse.statusCode).toBe(200);
    expect(logResponse.json().commits[0].message).toBe("init");

    const changesResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/workspace/changes`
    });
    expect(changesResponse.statusCode).toBe(200);
    expect(changesResponse.json()).toMatchObject({
      sessionId,
      changes: expect.arrayContaining([
        expect.objectContaining({
          path: ".gitignore",
          source: "git_status"
        })
      ])
    });

    const missingResponse = await app.inject({
      method: "GET",
      url: "/v1/sessions/missing/workspace/changes"
    });
    expect(missingResponse.statusCode).toBe(404);
    expect(missingResponse.json().error.code).toBe("SESSION_NOT_FOUND");

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

async function createTestSession(
  app: Awaited<ReturnType<typeof buildServer>>,
  input: {
    workspacePath: string;
    stateRoot: string;
    projectId?: string;
    agentSessionId?: string;
  }
) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: input.projectId ?? "project_queue_route",
      agentSessionId: input.agentSessionId ?? "as_queue_route",
      provider: "fake",
      runnerMode: "fake",
      workspacePath: input.workspacePath,
      stateRoot: input.stateRoot,
      defaults: {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json();
}

async function waitForTranscriptEvents(
  app: Awaited<ReturnType<typeof buildServer>>,
  sessionId: string,
  predicate: (events: Array<{ type: string }>) => boolean
) {
  let lastResponse: Awaited<ReturnType<typeof app.inject>> | undefined;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    lastResponse = await app.inject({
      method: "GET",
      url: `/v1/sessions/${sessionId}/transcript?afterSeq=0&limit=200`
    });
    if (lastResponse.statusCode === 200 && predicate(lastResponse.json().events)) {
      return lastResponse;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return lastResponse!;
}

function multipartPayload(fieldName: string, fileName: string, content: string, mimeType: string) {
  const boundary = `----vibe-work-boundary-${Math.random().toString(16).slice(2)}`;
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\n` +
        `Content-Type: ${mimeType}\r\n\r\n`
    ),
    Buffer.from(content),
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);
  return {
    payload: body,
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`
    }
  };
}
