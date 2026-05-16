import { readFileSync, statSync } from "node:fs";
import { isWorkspaceObservablePath } from "./workspace-ignore";
import { detectWorkspaceFileType } from "./workspace-file-types";
import { resolveWorkspacePath } from "./workspace-path";

const DEFAULT_MAX_RAW_BYTES = 10 * 1024 * 1024;
const RAW_ALLOWED_KINDS = new Set(["pdf", "image"]);

export interface WorkspaceRawFile {
  path: string;
  contentType: string;
  bytes: Buffer;
}

export function readWorkspaceRawFile(input: {
  workspacePath: string;
  path: string;
  maxBytes?: number;
  includeHidden?: boolean;
}): WorkspaceRawFile {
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
  const detected = detectWorkspaceFileType(resolved.relativePath);
  if (!RAW_ALLOWED_KINDS.has(detected.kind)) {
    throw new Error("UNSUPPORTED_RAW_FILE");
  }
  const stat = statSync(resolved.target);
  if (stat.size > (input.maxBytes ?? DEFAULT_MAX_RAW_BYTES)) {
    throw new Error("PREVIEW_TOO_LARGE");
  }
  return {
    path: resolved.relativePath,
    contentType: detected.mimeType ?? "application/octet-stream",
    bytes: readFileSync(resolved.target)
  };
}
