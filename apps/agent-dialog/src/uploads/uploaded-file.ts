import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { basename, join, normalize, resolve } from "node:path";
import { z } from "zod";

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_FILES_PER_REQUEST = 5;
export const UPLOADS_DIR_NAME = "uploads";

export const uploadedFileSchema = z.object({
  uploadId: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().min(1),
  storage: z.object({
    kind: z.literal("agent_state"),
    relativePath: z.string().min(1)
  }),
  createdAt: z.string().min(1)
});

export type UploadedFile = z.infer<typeof uploadedFileSchema>;

export interface ResolvedUploadedFile extends UploadedFile {
  absolutePath: string;
}

export function sanitizeUploadFileName(input: string | undefined): string {
  const raw = basename((input ?? "").replaceAll("\\", "/"));
  const safe = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return safe.length > 0 ? safe : `upload-${Date.now()}`;
}

export function uploadRootForState(stateRoot: string): string {
  return join(stateRoot, UPLOADS_DIR_NAME);
}

export async function computeFileSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await new Promise<void>((resolvePromise, reject) => {
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolvePromise());
  });
  return hash.digest("hex");
}

export async function resolveUploadedFiles(stateRoot: string, attachments: UploadedFile[]): Promise<ResolvedUploadedFile[]> {
  const uploadRoot = resolve(uploadRootForState(stateRoot));
  const resolvedFiles: ResolvedUploadedFile[] = [];

  for (const attachment of attachments) {
    const parsed = uploadedFileSchema.parse(attachment);
    const normalizedRelativePath = normalize(parsed.storage.relativePath);
    if (!normalizedRelativePath.startsWith(`${UPLOADS_DIR_NAME}/`) || normalizedRelativePath.includes("..")) {
      throw new Error("UPLOAD_INVALID_PATH");
    }
    const absolutePath = resolve(stateRoot, normalizedRelativePath);
    if (absolutePath !== uploadRoot && !absolutePath.startsWith(`${uploadRoot}/`)) {
      throw new Error("UPLOAD_INVALID_PATH");
    }
    const fileStat = await stat(absolutePath);
    if (!fileStat.isFile() || fileStat.size !== parsed.sizeBytes) {
      throw new Error("UPLOAD_FILE_NOT_FOUND");
    }
    const sha256 = await computeFileSha256(absolutePath);
    if (sha256 !== parsed.sha256) {
      throw new Error("UPLOAD_HASH_MISMATCH");
    }
    resolvedFiles.push({
      ...parsed,
      absolutePath
    });
  }

  return resolvedFiles;
}

export function appendAttachmentContext(text: string, attachments: ResolvedUploadedFile[] | undefined): string {
  if (!attachments || attachments.length === 0) {
    return text;
  }
  const lines = attachments.map(
    (attachment) =>
      `- ${attachment.fileName} (${attachment.mimeType}, ${attachment.sizeBytes} bytes): ${attachment.absolutePath}`
  );
  return `${text}\n\nUser attached files:\n${lines.join("\n")}`;
}
