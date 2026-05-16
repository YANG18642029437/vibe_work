import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, posix, resolve } from "node:path";
import AdmZip from "adm-zip";

export interface InstallSkillPackageInput {
  workspacePath: string;
  stateRoot: string;
  skillCode: string;
  zipBytes: Buffer;
  expectedSha256: string;
}

export interface InstalledSkillPackagePaths {
  installPath: string;
  entryPath: string;
}

export async function installSkillPackage(input: InstallSkillPackageInput): Promise<InstalledSkillPackagePaths> {
  const actualSha256 = sha256(input.zipBytes);
  if (actualSha256 !== input.expectedSha256) {
    throw new Error("skill package sha256 mismatch");
  }

  const zip = new AdmZip(input.zipBytes);
  const files = zip.getEntries()
    .filter((entry) => !entry.isDirectory)
    .map((entry) => ({
      zipPath: normalizeZipPath(entry.entryName),
      bytes: entry.getData()
    }));
  if (files.length === 0) {
    throw new Error("skill package is empty");
  }

  const strippedFiles = stripCommonRoot(files);
  const entryPath = resolveEntryPath(strippedFiles.map((file) => file.zipPath));
  const skillsRoot = join(input.workspacePath, ".skills");
  const tempRoot = join(input.stateRoot, "skills", "tmp");
  const targetDir = join(skillsRoot, input.skillCode);
  const tempDir = join(tempRoot, `${input.skillCode}-${Date.now()}`);
  const backupDir = join(tempRoot, `${input.skillCode}-backup-${Date.now()}`);

  await mkdir(tempDir, { recursive: true });
  try {
    for (const file of strippedFiles) {
      const destination = resolve(tempDir, file.zipPath);
      assertInside(tempDir, destination);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, file.bytes);
    }

    await mkdir(skillsRoot, { recursive: true });
    await rm(backupDir, { recursive: true, force: true });
    let hadExisting = false;
    try {
      await rename(targetDir, backupDir);
      hadExisting = true;
    } catch {
      hadExisting = false;
    }
    try {
      await rename(tempDir, targetDir);
      await rm(backupDir, { recursive: true, force: true });
    } catch (error) {
      if (hadExisting) {
        await rename(backupDir, targetDir);
      }
      throw error;
    }
    await ensureWorkspaceGitignore(input.workspacePath);
    return {
      installPath: `.skills/${input.skillCode}`,
      entryPath: `.skills/${input.skillCode}/${entryPath}`
    };
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true });
    throw error;
  }
}

async function ensureWorkspaceGitignore(workspacePath: string): Promise<void> {
  const gitignorePath = join(workspacePath, ".gitignore");
  let content = "";
  try {
    content = await readFile(gitignorePath, "utf8");
  } catch {
    content = "";
  }
  const lines = new Set(content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
  let next = content;
  for (const line of [".skills/", ".agent-state/"]) {
    if (!lines.has(line)) {
      next = `${next}${next.endsWith("\n") || next.length === 0 ? "" : "\n"}${line}\n`;
    }
  }
  if (next !== content) {
    await writeFile(gitignorePath, next, "utf8");
  }
}

function normalizeZipPath(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || normalized.includes("\0")) {
    throw new Error(`unsafe zip entry: ${path}`);
  }
  const compact = posix.normalize(normalized);
  if (compact === "." || compact.startsWith("../") || compact === "..") {
    throw new Error(`unsafe zip entry: ${path}`);
  }
  return compact;
}

function stripCommonRoot<T extends { zipPath: string }>(files: T[]): T[] {
  const firstSegments = files.map((file) => file.zipPath.split("/")[0]).filter(Boolean);
  if (firstSegments.length === 0 || new Set(firstSegments).size !== 1) {
    return files;
  }
  const root = firstSegments[0]!;
  if (files.some((file) => file.zipPath === root)) {
    return files;
  }
  return files.map((file) => ({
    ...file,
    zipPath: file.zipPath.slice(root.length + 1)
  }));
}

function resolveEntryPath(paths: string[]): string {
  for (const candidate of ["SKILL.md", "skill.yaml", "README.md"]) {
    if (paths.includes(candidate)) {
      return candidate;
    }
  }
  const skillMarkdown = paths.find((path) => basename(path) === "SKILL.md");
  if (skillMarkdown) {
    return skillMarkdown;
  }
  throw new Error("skill package must contain SKILL.md, skill.yaml, or README.md");
}

function assertInside(root: string, target: string): void {
  const resolvedRoot = resolve(root);
  const resolvedTarget = resolve(target);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}/`)) {
    throw new Error(`unsafe zip entry: ${target}`);
  }
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
