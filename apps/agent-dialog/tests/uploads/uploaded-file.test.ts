import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendAttachmentContext,
  computeFileSha256,
  resolveUploadedFiles,
  sanitizeUploadFileName
} from "../../src/uploads/uploaded-file";

describe("uploaded file protocol", () => {
  it("sanitizes user controlled file names to a basename", () => {
    expect(sanitizeUploadFileName("../secret.md")).toBe("secret.md");
    expect(sanitizeUploadFileName("nested/path/需求.md")).toBe("需求.md");
    expect(sanitizeUploadFileName("\u0000bad name.md")).toBe("bad name.md");
    expect(sanitizeUploadFileName("")).toMatch(/^upload-/);
  });

  it("resolves uploaded files only inside stateRoot uploads", async () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-upload-protocol-"));
    const stateRoot = join(root, ".agent-state");
    const filePath = join(stateRoot, "uploads", "upload_demo", "requirements.md");
    mkdirSync(join(stateRoot, "uploads", "upload_demo"), { recursive: true });
    writeFileSync(filePath, "# Requirements\n", "utf8");
    const sha256 = await computeFileSha256(filePath);

    const resolved = await resolveUploadedFiles(stateRoot, [
      {
        uploadId: "upload_demo",
        fileName: "requirements.md",
        mimeType: "text/markdown",
        sizeBytes: 15,
        sha256,
        storage: {
          kind: "agent_state",
          relativePath: "uploads/upload_demo/requirements.md"
        },
        createdAt: "2026-05-11T12:00:00.000Z"
      }
    ]);

    expect(resolved[0]).toMatchObject({
      uploadId: "upload_demo",
      absolutePath: filePath
    });
    rmSync(root, { recursive: true, force: true });
  });

  it("rejects traversal relative paths before provider execution", async () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-upload-traversal-"));
    await expect(
      resolveUploadedFiles(join(root, ".agent-state"), [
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
      ])
    ).rejects.toThrow("UPLOAD_INVALID_PATH");
    rmSync(root, { recursive: true, force: true });
  });

  it("formats a provider-readable attachment context", () => {
    const text = appendAttachmentContext("请读取附件", [
      {
        uploadId: "upload_demo",
        fileName: "requirements.md",
        mimeType: "text/markdown",
        sizeBytes: 15,
        sha256: "abc",
        absolutePath: "/workspace/.agent-state/uploads/upload_demo/requirements.md",
        storage: {
          kind: "agent_state",
          relativePath: "uploads/upload_demo/requirements.md"
        },
        createdAt: "2026-05-11T12:00:00.000Z"
      }
    ]);

    expect(text).toContain("请读取附件");
    expect(text).toContain("User attached files:");
    expect(text).toContain("requirements.md (text/markdown, 15 bytes)");
    expect(text).toContain("/workspace/.agent-state/uploads/upload_demo/requirements.md");
  });
});
