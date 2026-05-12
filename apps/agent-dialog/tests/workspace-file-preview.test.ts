import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { utils, write } from "xlsx";
import { describe, expect, it } from "vitest";
import { detectWorkspaceFileType } from "../src/workspace/workspace-file-types";
import { previewWorkspaceFile } from "../src/workspace/workspace-file-preview";

function makeWorkspace(): string {
  const workspace = mkdtempSync(join(tmpdir(), "vibe-work-preview-"));
  mkdirSync(join(workspace, "src"), { recursive: true });
  return workspace;
}

describe("workspace file preview", () => {
  it("detects code, markdown, pdf, spreadsheet, document, and binary files", () => {
    expect(detectWorkspaceFileType("src/Main.java")).toMatchObject({
      kind: "code",
      language: "java",
      mimeType: "text/x-java-source"
    });
    expect(detectWorkspaceFileType("README.md")).toMatchObject({
      kind: "markdown",
      language: "markdown",
      mimeType: "text/markdown"
    });
    expect(detectWorkspaceFileType("report.pdf")).toMatchObject({
      kind: "pdf",
      mimeType: "application/pdf"
    });
    expect(detectWorkspaceFileType("data.xlsx")).toMatchObject({
      kind: "spreadsheet",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    expect(detectWorkspaceFileType("notes.docx")).toMatchObject({
      kind: "document",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
    expect(detectWorkspaceFileType("archive.zip")).toMatchObject({
      kind: "binary",
      mimeType: "application/zip"
    });
  });

  it("previews source code with language metadata", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "src", "Main.java"), "class Main {}\n", "utf8");

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "src/Main.java" });

    expect(preview).toMatchObject({
      path: "src/Main.java",
      name: "Main.java",
      extension: ".java",
      kind: "code",
      language: "java",
      truncated: false,
      preview: {
        type: "code",
        content: "class Main {}\n",
        encoding: "utf-8"
      }
    });
  });

  it("returns a pdf preview payload read by agent-dialog", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "report.pdf"), "%PDF-1.7\n", "utf8");

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "report.pdf", sessionId: "adlg_pdf" });

    expect(preview).toMatchObject({
      path: "report.pdf",
      kind: "pdf",
      preview: {
        type: "pdf",
        contentBase64: Buffer.from("%PDF-1.7\n").toString("base64"),
        encoding: "base64",
        mimeType: "application/pdf"
      }
    });
  });

  it("previews xlsx files as a bounded table", async () => {
    const workspace = makeWorkspace();
    const workbook = utils.book_new();
    const worksheet = utils.aoa_to_sheet([
      ["name", "score"],
      ["Alice", 9],
      ["Bob", 8]
    ]);
    utils.book_append_sheet(workbook, worksheet, "Scores");
    writeFileSync(join(workspace, "test-excel.xlsx"), write(workbook, { type: "buffer", bookType: "xlsx" }));

    const preview = await previewWorkspaceFile({
      workspacePath: workspace,
      path: "test-excel.xlsx",
      spreadsheetLimits: { maxRows: 2, maxColumns: 2 }
    });

    expect(preview).toMatchObject({
      kind: "spreadsheet",
      preview: {
        type: "spreadsheet",
        activeSheet: "Scores",
        maxRows: 2,
        maxColumns: 2,
        sheets: [
          {
            name: "Scores",
            rows: [
              ["name", "score"],
              ["Alice", "9"]
            ],
            truncated: true
          }
        ]
      }
    });
  });

  it("returns unsupported preview for unknown binary files", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "archive.zip"), Buffer.from([0x50, 0x4b, 0x03, 0x04]));

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "archive.zip" });

    expect(preview).toMatchObject({
      kind: "binary",
      preview: {
        type: "unsupported",
        reason: "binary"
      }
    });
  });

  it("rejects path traversal", async () => {
    const workspace = makeWorkspace();
    await expect(previewWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).rejects.toThrow(
      "INVALID_FILE_PATH"
    );
  });
});
