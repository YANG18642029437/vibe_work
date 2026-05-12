import { readFileSync, statSync } from "node:fs";
import { parse } from "node:path";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { detectWorkspaceFileType, type WorkspacePreviewKind } from "./workspace-file-types";
import { resolveWorkspacePath } from "./workspace-path";

const DEFAULT_TEXT_MAX_BYTES = 256 * 1024;
const DEFAULT_PDF_MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_ROWS = 100;
const DEFAULT_MAX_COLUMNS = 50;

export interface WorkspaceFilePreview {
  path: string;
  name: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  modifiedAt: string;
  kind: WorkspacePreviewKind;
  language?: string;
  truncated: boolean;
  preview:
    | TextualPreview
    | PdfPreview
    | ImagePreview
    | SpreadsheetPreview
    | DocumentPreview
    | UnsupportedPreview;
}

export interface TextualPreview {
  type: "code" | "markdown" | "text";
  content: string;
  encoding: "utf-8";
  maxBytes: number;
}

export interface PdfPreview {
  type: "pdf";
  contentBase64: string;
  encoding: "base64";
  mimeType: "application/pdf";
  maxBytes: number;
}

export interface ImagePreview {
  type: "image";
  url: string;
}

export interface SpreadsheetPreview {
  type: "spreadsheet";
  activeSheet: string | null;
  maxRows: number;
  maxColumns: number;
  sheets: Array<{
    name: string;
    rows: string[][];
    truncated: boolean;
  }>;
}

export interface DocumentPreview {
  type: "document";
  content: string;
  truncated: boolean;
}

export interface UnsupportedPreview {
  type: "unsupported";
  reason: "binary" | "unsupported" | "too_large" | "parse_failed";
  message: string;
}

export async function previewWorkspaceFile(input: {
  workspacePath: string;
  path: string;
  sessionId?: string;
  textMaxBytes?: number;
  pdfMaxBytes?: number;
  spreadsheetLimits?: {
    maxRows?: number;
    maxColumns?: number;
  };
}): Promise<WorkspaceFilePreview> {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  if (!isWorkspaceObservablePath(resolved.relativePath)) {
    throw new Error("INVALID_FILE_PATH");
  }

  const fileType = detectWorkspaceFileType(resolved.relativePath);
  const stat = statSync(resolved.target);
  const base = {
    path: resolved.relativePath,
    name: fileType.name,
    extension: fileType.extension,
    mimeType: fileType.mimeType,
    sizeBytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    kind: fileType.kind,
    language: fileType.language
  };

  if (fileType.kind === "code" || fileType.kind === "markdown" || fileType.kind === "text") {
    const maxBytes = input.textMaxBytes ?? DEFAULT_TEXT_MAX_BYTES;
    const content = readFileSync(resolved.target).subarray(0, maxBytes);
    return {
      ...base,
      truncated: stat.size > maxBytes,
      preview: {
        type: fileType.kind,
        content: content.toString("utf8"),
        encoding: "utf-8",
        maxBytes
      }
    };
  }

  if (fileType.kind === "pdf") {
    return {
      ...base,
      truncated: stat.size > (input.pdfMaxBytes ?? DEFAULT_PDF_MAX_BYTES),
      preview: buildPdfPreview({
        filePath: resolved.target,
        sizeBytes: stat.size,
        maxBytes: input.pdfMaxBytes ?? DEFAULT_PDF_MAX_BYTES
      })
    };
  }

  if (fileType.kind === "image") {
    return {
      ...base,
      truncated: false,
      preview: {
        type: fileType.kind,
        url: buildRawFileUrl(input.sessionId, resolved.relativePath)
      }
    };
  }

  if (fileType.kind === "spreadsheet") {
    return {
      ...base,
      truncated: false,
      preview: buildSpreadsheetPreview({
        filePath: resolved.target,
        relativePath: resolved.relativePath,
        maxRows: input.spreadsheetLimits?.maxRows ?? DEFAULT_MAX_ROWS,
        maxColumns: input.spreadsheetLimits?.maxColumns ?? DEFAULT_MAX_COLUMNS
      })
    };
  }

  if (fileType.kind === "document") {
    return {
      ...base,
      truncated: false,
      preview: await buildDocumentPreview(resolved.target)
    };
  }

  return {
    ...base,
    truncated: false,
    preview: {
      type: "unsupported",
      reason: fileType.kind === "binary" ? "binary" : "unsupported",
      message: fileType.kind === "binary" ? "二进制文件暂不支持预览" : "当前文件格式暂不支持预览"
    }
  };
}

function buildRawFileUrl(sessionId: string | undefined, path: string): string {
  if (!sessionId) {
    return "";
  }
  return `/v1/sessions/${encodeURIComponent(sessionId)}/workspace/files/raw?path=${encodeURIComponent(path)}`;
}

function buildPdfPreview(input: {
  filePath: string;
  sizeBytes: number;
  maxBytes: number;
}): PdfPreview | UnsupportedPreview {
  if (input.sizeBytes > input.maxBytes) {
    return {
      type: "unsupported",
      reason: "too_large",
      message: `PDF 文件超过 ${formatBytes(input.maxBytes)}，暂不内嵌预览`
    };
  }

  const content = readFileSync(input.filePath);
  return {
    type: "pdf",
    contentBase64: content.toString("base64"),
    encoding: "base64",
    mimeType: "application/pdf",
    maxBytes: input.maxBytes
  };
}

function buildSpreadsheetPreview(input: {
  filePath: string;
  relativePath: string;
  maxRows: number;
  maxColumns: number;
}): SpreadsheetPreview | UnsupportedPreview {
  try {
    const extension = parse(input.relativePath).ext.toLowerCase();
    if (extension === ".csv") {
      const rows = XLSX.utils.sheet_to_json<string[]>(XLSX.utils.aoa_to_sheet(parseCsv(readFileSync(input.filePath, "utf8"))), {
        header: 1,
        raw: false
      });
      return toSpreadsheetPreview([{ name: parse(input.relativePath).base, rows }], input.maxRows, input.maxColumns);
    }

    if (extension !== ".xlsx") {
      return {
        type: "unsupported",
        reason: "unsupported",
        message: "旧版 Excel 格式暂不支持预览，请转换为 .xlsx 后查看"
      };
    }

    const workbook = readXlsxWorkbookWithFallback(input.filePath);
    const sheets = workbook.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json<string[]>(workbook.Sheets[name], { header: 1, raw: false, defval: "" })
    }));
    return toSpreadsheetPreview(sheets, input.maxRows, input.maxColumns);
  } catch (error) {
    return {
      type: "unsupported",
      reason: "parse_failed",
      message: error instanceof Error ? `表格解析失败：${error.message}` : "表格解析失败"
    };
  }
}

function readXlsxWorkbookWithFallback(filePath: string) {
  const bytes = readFileSync(filePath);
  const errors: string[] = [];
  const attempts: Array<() => ReturnType<typeof XLSX.read>> = [
    () => XLSX.read(bytes, { type: "buffer", cellDates: true }),
    () => XLSX.read(bytes.toString("binary"), { type: "binary", cellDates: true }),
    () => XLSX.readFile(filePath, { cellDates: true })
  ];

  for (const attempt of attempts) {
    try {
      return attempt();
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  throw new Error(`XLSX 解析失败: ${errors.join(" | ")}`);
}

function toSpreadsheetPreview(
  sheets: Array<{ name: string; rows: unknown[][] }>,
  maxRows: number,
  maxColumns: number
): SpreadsheetPreview {
  const normalizedSheets = sheets.map((sheet) => {
    const rawRows = sheet.rows.map((row) => row.slice(0, maxColumns).map((cell) => stringifyCell(cell)));
    const rows = rawRows.slice(0, maxRows);
    return {
      name: sheet.name,
      rows,
      truncated: sheet.rows.length > maxRows || sheet.rows.some((row) => row.length > maxColumns)
    };
  });
  return {
    type: "spreadsheet",
    activeSheet: normalizedSheets[0]?.name ?? null,
    maxRows,
    maxColumns,
    sheets: normalizedSheets
  };
}

async function buildDocumentPreview(filePath: string): Promise<DocumentPreview | UnsupportedPreview> {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    return {
      type: "document",
      content: result.value,
      truncated: false
    };
  } catch (error) {
    return {
      type: "unsupported",
      reason: "parse_failed",
      message: error instanceof Error ? `文档解析失败：${error.message}` : "文档解析失败"
    };
  }
}

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];
    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }

  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function stringifyCell(cell: unknown): string {
  if (cell === null || cell === undefined) {
    return "";
  }
  return String(cell);
}

function formatBytes(bytes: number): string {
  const mib = bytes / 1024 / 1024;
  if (mib >= 1) {
    return `${Math.round(mib)} MiB`;
  }
  return `${bytes} bytes`;
}
