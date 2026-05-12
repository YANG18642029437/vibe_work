import { basename, extname } from "node:path";

export type WorkspacePreviewKind =
  | "code"
  | "markdown"
  | "text"
  | "image"
  | "pdf"
  | "spreadsheet"
  | "document"
  | "binary"
  | "unsupported";

export interface WorkspaceFileTypeInfo {
  name: string;
  extension: string;
  kind: WorkspacePreviewKind;
  mimeType: string;
  language?: string;
}

const CODE_BY_EXTENSION: Record<string, { language: string; mimeType: string }> = {
  ".java": { language: "java", mimeType: "text/x-java-source" },
  ".ts": { language: "typescript", mimeType: "text/typescript" },
  ".tsx": { language: "tsx", mimeType: "text/typescript" },
  ".js": { language: "javascript", mimeType: "text/javascript" },
  ".jsx": { language: "jsx", mimeType: "text/javascript" },
  ".css": { language: "css", mimeType: "text/css" },
  ".html": { language: "html", mimeType: "text/html" },
  ".json": { language: "json", mimeType: "application/json" },
  ".xml": { language: "xml", mimeType: "application/xml" },
  ".yaml": { language: "yaml", mimeType: "text/yaml" },
  ".yml": { language: "yaml", mimeType: "text/yaml" },
  ".toml": { language: "toml", mimeType: "text/toml" },
  ".sql": { language: "sql", mimeType: "application/sql" },
  ".sh": { language: "bash", mimeType: "text/x-shellscript" },
  ".properties": { language: "properties", mimeType: "text/plain" }
};

const BINARY_MIME_BY_EXTENSION: Record<string, string> = {
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".tar": "application/x-tar",
  ".7z": "application/x-7z-compressed",
  ".rar": "application/vnd.rar",
  ".bin": "application/octet-stream"
};

export function detectWorkspaceFileType(path: string): WorkspaceFileTypeInfo {
  const name = basename(path);
  const extension = extname(path).toLowerCase();
  const code = CODE_BY_EXTENSION[extension];
  if (code) {
    return { name, extension, kind: "code", language: code.language, mimeType: code.mimeType };
  }
  if (extension === ".md" || extension === ".mdx") {
    return { name, extension, kind: "markdown", language: "markdown", mimeType: "text/markdown" };
  }
  if (extension === ".txt" || extension === ".log") {
    return { name, extension, kind: "text", mimeType: "text/plain" };
  }
  if (extension === ".pdf") {
    return { name, extension, kind: "pdf", mimeType: "application/pdf" };
  }
  if (extension === ".csv") {
    return { name, extension, kind: "spreadsheet", mimeType: "text/csv" };
  }
  if (extension === ".xlsx") {
    return {
      name,
      extension,
      kind: "spreadsheet",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    };
  }
  if (extension === ".xls") {
    return { name, extension, kind: "spreadsheet", mimeType: "application/vnd.ms-excel" };
  }
  if (extension === ".docx") {
    return {
      name,
      extension,
      kind: "document",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    };
  }
  if (extension === ".png") {
    return { name, extension, kind: "image", mimeType: "image/png" };
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return { name, extension, kind: "image", mimeType: "image/jpeg" };
  }
  if (extension === ".gif") {
    return { name, extension, kind: "image", mimeType: "image/gif" };
  }
  if (extension === ".webp") {
    return { name, extension, kind: "image", mimeType: "image/webp" };
  }
  if (extension === ".svg") {
    return { name, extension, kind: "image", mimeType: "image/svg+xml" };
  }
  if (BINARY_MIME_BY_EXTENSION[extension]) {
    return { name, extension, kind: "binary", mimeType: BINARY_MIME_BY_EXTENSION[extension] };
  }
  return { name, extension, kind: "unsupported", mimeType: "application/octet-stream" };
}
