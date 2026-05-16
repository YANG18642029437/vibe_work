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
  extension: string;
  name: string;
  kind: WorkspacePreviewKind;
  language?: string;
  mimeType?: string;
}

const FILE_NAME_TYPES: Record<string, Omit<WorkspaceFileTypeInfo, "extension" | "name">> = {
  Dockerfile: { kind: "code", language: "dockerfile", mimeType: "text/x-dockerfile" },
  Makefile: { kind: "code", language: "makefile", mimeType: "text/x-makefile" },
  ".babelrc": { kind: "code", language: "json", mimeType: "application/json" },
  ".env": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".env.example": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".gitignore": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".npmrc": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".yarnrc": { kind: "text", language: "plaintext", mimeType: "text/plain" }
};

const EXTENSION_TYPES: Record<string, Omit<WorkspaceFileTypeInfo, "extension" | "name">> = {
  ".java": { kind: "code", language: "java", mimeType: "text/x-java-source" },
  ".ts": { kind: "code", language: "typescript", mimeType: "text/typescript" },
  ".tsx": { kind: "code", language: "typescript", mimeType: "text/typescript" },
  ".js": { kind: "code", language: "javascript", mimeType: "text/javascript" },
  ".jsx": { kind: "code", language: "javascript", mimeType: "text/javascript" },
  ".json": { kind: "code", language: "json", mimeType: "application/json" },
  ".yaml": { kind: "code", language: "yaml", mimeType: "application/yaml" },
  ".yml": { kind: "code", language: "yaml", mimeType: "application/yaml" },
  ".xml": { kind: "code", language: "xml", mimeType: "application/xml" },
  ".toml": { kind: "code", language: "toml", mimeType: "application/toml" },
  ".properties": { kind: "code", language: "properties", mimeType: "text/plain" },
  ".sh": { kind: "code", language: "bash", mimeType: "text/x-shellscript" },
  ".sql": { kind: "code", language: "sql", mimeType: "application/sql" },
  ".html": { kind: "code", language: "html", mimeType: "text/html" },
  ".css": { kind: "code", language: "css", mimeType: "text/css" },
  ".md": { kind: "markdown", language: "markdown", mimeType: "text/markdown" },
  ".txt": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".log": { kind: "text", language: "plaintext", mimeType: "text/plain" },
  ".csv": { kind: "spreadsheet", mimeType: "text/csv" },
  ".xlsx": {
    kind: "spreadsheet",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  },
  ".xls": { kind: "unsupported", mimeType: "application/vnd.ms-excel" },
  ".docx": {
    kind: "document",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  },
  ".doc": { kind: "unsupported", mimeType: "application/msword" },
  ".pdf": { kind: "pdf", mimeType: "application/pdf" },
  ".png": { kind: "image", mimeType: "image/png" },
  ".jpg": { kind: "image", mimeType: "image/jpeg" },
  ".jpeg": { kind: "image", mimeType: "image/jpeg" },
  ".gif": { kind: "image", mimeType: "image/gif" },
  ".webp": { kind: "image", mimeType: "image/webp" },
  ".svg": { kind: "image", mimeType: "image/svg+xml" },
  ".zip": { kind: "binary", mimeType: "application/zip" }
};

export function detectWorkspaceFileType(path: string): WorkspaceFileTypeInfo {
  const name = basename(path);
  const extension = extname(name).toLowerCase();
  const byName = FILE_NAME_TYPES[name];
  if (byName) {
    return { name, extension, ...byName };
  }
  const byExtension = EXTENSION_TYPES[extension];
  if (byExtension) {
    return { name, extension, ...byExtension };
  }
  return { name, extension, kind: "binary", mimeType: "application/octet-stream" };
}
