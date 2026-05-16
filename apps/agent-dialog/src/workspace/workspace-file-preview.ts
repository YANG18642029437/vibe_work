import { readFileSync, statSync } from "node:fs";
import mammoth from "mammoth";
import { parse as parsePath } from "node:path";
import * as XLSX from "xlsx";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { detectWorkspaceFileType, type WorkspacePreviewKind } from "./workspace-file-types";
import { resolveWorkspacePath } from "./workspace-path";

const DEFAULT_MAX_TEXT_BYTES = 256 * 1024;
const DEFAULT_MAX_ROWS = 100;
const DEFAULT_MAX_COLUMNS = 50;

export interface WorkspaceFilePreview {
  path: string;
  name: string;
  extension: string;
  mimeType?: string;
  sizeBytes: number;
  modifiedAt: string;
  kind: WorkspacePreviewKind;
  language?: string;
  truncated: boolean;
  preview:
    | { type: "code"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "markdown"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "text"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "pdf"; url: string }
    | { type: "image"; url: string }
    | SpreadsheetPreview
    | { type: "document"; content: string; format: "docx" | "doc" | "unknown"; truncated: boolean; maxChars: number }
    | UnsupportedPreview;
}

export interface SpreadsheetPreview {
  type: "spreadsheet";
  sheets: Array<{
    name: string;
    rows: string[][];
    rowCount?: number;
    columnCount?: number;
    truncated: boolean;
  }>;
  activeSheet: string;
  maxRows: number;
  maxColumns: number;
}

export interface UnsupportedPreview {
  type: "unsupported";
  reason: "binary" | "too_large" | "unsupported_extension" | "parser_unavailable" | "parse_failed";
  message: string;
}

export async function previewWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  rawUrl?: string;
  maxTextBytes?: number;
  includeHidden?: boolean;
  spreadsheetLimits?: { maxRows?: number; maxColumns?: number };
}): Promise<WorkspaceFilePreview> {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (
    !isWorkspaceObservablePath(resolved.relativePath, {
      includeHidden: input.includeHidden,
      includeAgentState: input.includeHidden,
      includeGeneratedDirs: true
    })
  ) {
    throw new Error("INVALID_FILE_PATH");
  }

  const stat = statSync(resolved.target);
  const detected = detectWorkspaceFileType(resolved.relativePath);
  const base = {
    path: resolved.relativePath,
    name: detected.name,
    extension: detected.extension,
    mimeType: detected.mimeType,
    sizeBytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    kind: detected.kind,
    language: detected.language
  };

  if (detected.kind === "code" || detected.kind === "markdown" || detected.kind === "text") {
    const maxBytes = input.maxTextBytes ?? DEFAULT_MAX_TEXT_BYTES;
    const file = readFileSync(resolved.target);
    const truncated = file.length > maxBytes;
    return {
      ...base,
      truncated,
      preview: {
        type: detected.kind,
        content: file.subarray(0, maxBytes).toString("utf8"),
        encoding: "utf-8",
        maxBytes
      }
    };
  }

  if (detected.kind === "spreadsheet" && detected.extension === ".csv") {
    const content = readFileSync(resolved.target, "utf8");
    const maxRows = input.spreadsheetLimits?.maxRows ?? DEFAULT_MAX_ROWS;
    const maxColumns = input.spreadsheetLimits?.maxColumns ?? DEFAULT_MAX_COLUMNS;
    const allRows = parseCsv(content);
    const rows = allRows.slice(0, maxRows).map((row) => row.slice(0, maxColumns));
    const truncated = allRows.length > rows.length || allRows.some((row) => row.length > maxColumns);
    const name = parsePath(resolved.relativePath).base;
    return {
      ...base,
      truncated,
      preview: {
        type: "spreadsheet",
        sheets: [
          {
            name,
            rows,
            rowCount: allRows.length,
            columnCount: Math.max(0, ...allRows.map((row) => row.length)),
            truncated
          }
        ],
        activeSheet: name,
        maxRows,
        maxColumns
      }
    };
  }

  if (detected.kind === "spreadsheet" && detected.extension === ".xlsx") {
    const maxRows = input.spreadsheetLimits?.maxRows ?? DEFAULT_MAX_ROWS;
    const maxColumns = input.spreadsheetLimits?.maxColumns ?? DEFAULT_MAX_COLUMNS;
    try {
      const workbook = readXlsxWorkbookWithFallback(resolved.target, maxRows, maxColumns);
      const sheets = workbook.sheets.map((sheet) => {
        const values = sheet.rows;
        return {
          name: sheet.name,
          rows: values,
          rowCount: sheet.rowCount,
          columnCount: sheet.columnCount,
          truncated: sheet.truncated
        };
      });
      return {
        ...base,
        truncated: sheets.some((sheet) => sheet.truncated),
        preview: {
          type: "spreadsheet",
          sheets,
          activeSheet: sheets[0]?.name ?? detected.name,
          maxRows,
          maxColumns
        }
      };
    } catch {
      return {
        ...base,
        truncated: false,
        preview: unsupportedPreview("parse_failed")
      };
    }
  }

  if (detected.kind === "document" && detected.extension === ".docx") {
    const maxChars = 200 * 1024;
    try {
      const result = await mammoth.extractRawText({ path: resolved.target });
      const extracted = result.value;
      const content = extracted.slice(0, maxChars);
      return {
        ...base,
        truncated: extracted.length > maxChars,
        preview: {
          type: "document",
          content,
          format: "docx",
          truncated: extracted.length > maxChars,
          maxChars
        }
      };
    } catch {
      return {
        ...base,
        truncated: false,
        preview: unsupportedPreview("parse_failed")
      };
    }
  }

  if (detected.kind === "pdf" || detected.kind === "image") {
    const rawUrl = input.rawUrl ?? `/v1/workspace/files/raw?path=${encodeURIComponent(resolved.relativePath)}`;
    return {
      ...base,
      truncated: false,
      preview: {
        type: detected.kind,
        url: rawUrl
      }
    };
  }

  return {
    ...base,
    truncated: false,
    preview: unsupportedPreview(detected.kind === "binary" ? "binary" : "unsupported_extension")
  };
}

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;

  function pushField(): void {
    row.push(field);
    field = "";
  }

  function pushRow(): void {
    rows.push(row);
    row = [];
  }

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];
    if (quoted) {
      if (char === "\"" && next === "\"") {
        field += "\"";
        index += 1;
      } else if (char === "\"") {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === "\"") {
      quoted = true;
    } else if (char === ",") {
      pushField();
    } else if (char === "\n") {
      pushField();
      pushRow();
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    pushField();
    pushRow();
  }
  return rows;
}

function readXlsxWorkbookWithFallback(
  workspaceFile: string,
  maxRows: number,
  maxColumns: number,
): SpreadsheetPreview {
  const errors: Array<string> = [];

  const attempt = (read: () => XLSX.WorkBook): SpreadsheetPreview => {
    const workbook = read();
    const sheets = workbook.SheetNames.map((name) => {
      const values = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], {
        header: 1,
        raw: false,
        blankrows: false
      });
      const rowCount = values.length;
      const normalizedRows = values
        .slice(0, maxRows)
        .map((row) => normalizeRow(Array.isArray(row) ? row : [], maxColumns));
      const columnCount = values.length === 0 ? 0 : Math.max(...values.map((row) => (Array.isArray(row) ? row.length : 0)));

      return {
        name,
        rows: normalizedRows,
        rowCount,
        columnCount,
        truncated: values.length > normalizedRows.length || values.some((row) => Array.isArray(row) && row.length > maxColumns)
      };
    });

    return {
      type: "spreadsheet",
      sheets: sheets.map((sheet) => ({
        name: sheet.name,
        rows: sheet.rows,
        rowCount: sheet.rowCount,
        columnCount: sheet.columnCount,
        truncated: sheet.truncated
      })),
      activeSheet: sheets[0]?.name ?? basenameFromPath(workspaceFile),
      maxRows,
      maxColumns
    };
  };

  const strategies: Array<() => XLSX.WorkBook> = [
    () => {
      const bytes = readFileSync(workspaceFile);
      return XLSX.read(bytes, { type: "buffer", cellDates: false });
    },
    () => {
      const bytes = readFileSync(workspaceFile);
      return XLSX.read(bytes.toString("binary"), { type: "binary", cellDates: false });
    },
    () => XLSX.readFile(workspaceFile, { cellDates: false })
  ];

  for (const strategy of strategies) {
    try {
      return attempt(strategy);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  throw new Error(`XLSX parsing failed: ${errors.join(", ")}`);
}

function normalizeRow(row: unknown[], maxColumns: number): string[] {
  return row.slice(0, maxColumns).map((cell) => String(cell ?? ""));
}

function basenameFromPath(value: string): string {
  const segments = value.split("/").filter((segment) => segment.length > 0);
  return segments.at(-1) ?? value;
}

function unsupportedPreview(reason: UnsupportedPreview["reason"]): UnsupportedPreview {
  const messages: Record<UnsupportedPreview["reason"], string> = {
    binary: "当前文件是二进制格式，不能直接预览。",
    too_large: "文件过大，不能在浏览器内预览。",
    unsupported_extension: "当前文件格式暂不支持预览。",
    parser_unavailable: "当前预览解析器不可用。",
    parse_failed: "文档解析失败。"
  };
  return { type: "unsupported", reason, message: messages[reason] };
}
