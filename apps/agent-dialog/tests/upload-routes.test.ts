import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("upload routes", () => {
  it("uploads a file into session stateRoot uploads", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-route-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "requirements.md", "# Requirements\n", "text/markdown")
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.sessionId).toBe(sessionId);
    expect(body.uploads[0]).toMatchObject({
      fileName: "requirements.md",
      mimeType: "text/markdown",
      sizeBytes: 15,
      storage: {
        kind: "agent_state"
      }
    });
    const storedPath = join(stateRoot, body.uploads[0].storage.relativePath);
    expect(existsSync(storedPath)).toBe(true);
    expect(readFileSync(storedPath, "utf8")).toBe("# Requirements\n");

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("sanitizes uploaded file names", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-name-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "../secret.md", "secret", "text/markdown")
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().uploads[0].fileName).toBe("secret.md");
    expect(response.json().uploads[0].storage.relativePath).not.toContain("..");

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });

  it("rejects uploads for missing sessions", async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: "POST",
      url: "/v1/sessions/adlg_missing/uploads",
      ...multipartPayload("file", "requirements.md", "# Requirements\n", "text/markdown")
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: {
        code: "SESSION_NOT_FOUND"
      }
    });
    await app.close();
  });

  it("rejects empty files", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "vibe-work-upload-empty-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    const sessionId = await createFakeSession(app, workspaceDir, stateRoot);

    const response = await app.inject({
      method: "POST",
      url: `/v1/sessions/${sessionId}/uploads`,
      ...multipartPayload("file", "empty.md", "", "text/markdown")
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: "UPLOAD_FILE_EMPTY"
      }
    });

    await app.close();
    rmSync(sandboxDir, { recursive: true, force: true });
  });
});

async function createFakeSession(app: Awaited<ReturnType<typeof buildServer>>, workspaceDir: string, stateRoot: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: "project_upload",
      agentSessionId: "as_upload",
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
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId as string;
}

function multipartPayload(fieldName: string, fileName: string, content: string, mimeType: string) {
  const boundary = "----vibe-work-test-boundary";
  const payload = Buffer.from(
    [
      `--${boundary}`,
      `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"`,
      `Content-Type: ${mimeType}`,
      "",
      content,
      `--${boundary}--`,
      ""
    ].join("\r\n")
  );
  return {
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`
    },
    payload
  };
}
