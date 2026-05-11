import type { MultipartFile } from "@fastify/multipart";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { nanoid } from "nanoid";
import {
  MAX_UPLOAD_FILE_BYTES,
  sanitizeUploadFileName,
  type UploadedFile,
  uploadRootForState
} from "./uploaded-file";

const REJECTED_EXTENSIONS = new Set([".app", ".bat", ".cmd", ".com", ".exe", ".msi", ".scr", ".sh"]);

export async function storeUploadedPart(input: {
  stateRoot: string;
  part: MultipartFile;
}): Promise<UploadedFile> {
  const fileName = sanitizeUploadFileName(input.part.filename);
  rejectExecutableFileName(fileName);
  const uploadId = `upload_${nanoid(12)}`;
  const relativePath = `uploads/${uploadId}/${fileName}`;
  const targetDir = join(uploadRootForState(input.stateRoot), uploadId);
  const targetPath = join(input.stateRoot, relativePath);
  await mkdir(targetDir, { recursive: true });

  const hash = createHash("sha256");
  let sizeBytes = 0;

  try {
    await new Promise<void>((resolvePromise, reject) => {
      const output = createWriteStream(targetPath, { flags: "wx" });
      input.part.file.on("data", (chunk: Buffer) => {
        sizeBytes += chunk.length;
        if (sizeBytes > MAX_UPLOAD_FILE_BYTES) {
          input.part.file.destroy(new Error("UPLOAD_FILE_TOO_LARGE"));
          return;
        }
        hash.update(chunk);
      });
      input.part.file.on("error", reject);
      output.on("error", reject);
      output.on("finish", () => resolvePromise());
      input.part.file.pipe(output);
    });
  } catch (error) {
    await rm(targetDir, { recursive: true, force: true });
    throw error;
  }

  if (sizeBytes === 0) {
    await rm(targetDir, { recursive: true, force: true });
    throw new Error("UPLOAD_FILE_EMPTY");
  }

  return {
    uploadId,
    fileName,
    mimeType: input.part.mimetype || "application/octet-stream",
    sizeBytes,
    sha256: hash.digest("hex"),
    storage: {
      kind: "agent_state",
      relativePath
    },
    createdAt: new Date().toISOString()
  };
}

function rejectExecutableFileName(fileName: string) {
  const lower = fileName.toLowerCase();
  for (const extension of REJECTED_EXTENSIONS) {
    if (lower.endsWith(extension)) {
      throw new Error("UPLOAD_FILE_TYPE_REJECTED");
    }
  }
}
