import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    expect(detectWorkspaceFileType("data.csv")).toMatchObject({
      kind: "spreadsheet",
      mimeType: "text/csv"
    });
    expect(detectWorkspaceFileType("notes.docx")).toMatchObject({
      kind: "document",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
    expect(detectWorkspaceFileType("archive.zip")).toMatchObject({
      kind: "binary",
      mimeType: "application/zip"
    });
    expect(detectWorkspaceFileType(".gitignore")).toMatchObject({
      kind: "text",
      language: "plaintext",
      mimeType: "text/plain"
    });
  });

  it("previews Java code with language metadata", async () => {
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

  it("previews Markdown as markdown content", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "README.md"), "# Hello\n\n```java\nclass Main {}\n```\n", "utf8");

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "README.md" });

    expect(preview).toMatchObject({
      kind: "markdown",
      language: "markdown",
      preview: {
        type: "markdown",
        content: expect.stringContaining("# Hello")
      }
    });
  });

  it("previews extensionless text config files", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, ".gitignore"), "node_modules/\n.agent-state/\n.skills/\n", "utf8");

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: ".gitignore", includeHidden: true });

    expect(preview).toMatchObject({
      path: ".gitignore",
      kind: "text",
      language: "plaintext",
      preview: {
        type: "text",
        content: expect.stringContaining("node_modules/")
      }
    });
  });

  it("previews CSV with row and column limits", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "data.csv"), "name,score\nAlice,9\nBob,8\n", "utf8");

    const preview = await previewWorkspaceFile({
      workspacePath: workspace,
      path: "data.csv",
      spreadsheetLimits: { maxRows: 2, maxColumns: 2 }
    });

    expect(preview).toMatchObject({
      kind: "spreadsheet",
      preview: {
        type: "spreadsheet",
        activeSheet: "data.csv",
        maxRows: 2,
        maxColumns: 2,
        sheets: [
          {
            name: "data.csv",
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
    await expect(previewWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).rejects.toThrow("INVALID_FILE_PATH");
  });

  it("previews xlsx workbooks with bounded rows and columns", async () => {
    const XLSX = await import("xlsx");
    const workspace = makeWorkspace();
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["name", "score"],
      ["Alice", "9"],
      ["Bob", "8"]
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Scores");
    XLSX.writeFile(workbook, join(workspace, "scores.xlsx"));

    const preview = await previewWorkspaceFile({
      workspacePath: workspace,
      path: "scores.xlsx",
      spreadsheetLimits: { maxRows: 2, maxColumns: 2 }
    });

    expect(preview).toMatchObject({
      kind: "spreadsheet",
      preview: {
        type: "spreadsheet",
        activeSheet: "Scores",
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

  it("returns parse_failed for invalid docx documents", async () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, "notes.docx"), Buffer.from("not a real docx"));

    const preview = await previewWorkspaceFile({ workspacePath: workspace, path: "notes.docx" });

    expect(preview).toMatchObject({
      kind: "document",
      preview: {
        type: "unsupported",
        reason: "parse_failed"
      }
    });
  });
});
