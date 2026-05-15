import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { InstalledSkillRecord } from "./skill-types";

export async function rebuildSkillIndex(
  workspacePath: string,
  skills: InstalledSkillRecord[],
  generatedAt = new Date().toISOString()
): Promise<string> {
  const skillsRoot = join(workspacePath, ".skills");
  await mkdir(skillsRoot, { recursive: true });
  const indexPath = join(skillsRoot, "index.yml");
  await atomicWrite(indexPath, renderSkillIndex(skills, generatedAt));
  return indexPath;
}

function renderSkillIndex(skills: InstalledSkillRecord[], generatedAt: string): string {
  const lines = [
    "schemaVersion: 1",
    `generatedAt: ${yamlScalar(generatedAt)}`,
    "skills:"
  ];
  for (const skill of [...skills].sort((left, right) => left.skillCode.localeCompare(right.skillCode))) {
    lines.push(
      `  - skillCode: ${skill.skillCode}`,
      `    displayName: ${yamlScalar(skill.displayName)}`,
      `    description: ${yamlScalar(skill.description)}`,
      `    sourceType: ${skill.sourceType}`,
      "    category:",
      `      categoryCode: ${skill.category.categoryCode}`,
      `      displayName: ${yamlScalar(skill.category.displayName)}`,
      `    versionName: ${skill.versionName}`,
      `    entryPath: ${skill.entryPath}`
    );
  }
  return `${lines.join("\n")}\n`;
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function yamlScalar(value: string): string {
  if (/^[A-Za-z0-9._ -]+$/.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}
