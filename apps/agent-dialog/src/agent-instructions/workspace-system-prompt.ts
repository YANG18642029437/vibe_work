import { createHash } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const PROMPT_RELATIVE_PATH = ".agent-state/agent-instructions/workspace-system-prompt.md";

export interface WorkspaceSystemPromptResult {
  promptPath: string;
  manifestPath: string;
  content: string;
  contentSha256: string;
}

export async function rebuildWorkspaceSystemPrompt(
  stateRoot: string,
  updatedAt = new Date().toISOString()
): Promise<WorkspaceSystemPromptResult> {
  const dir = join(stateRoot, "agent-instructions");
  await mkdir(dir, { recursive: true });
  const content = renderPrompt();
  const contentSha256 = sha256(content);
  const promptPath = join(dir, "workspace-system-prompt.md");
  const manifestPath = join(dir, "manifest.json");
  await atomicWrite(promptPath, content);
  await atomicWrite(manifestPath, `${JSON.stringify({
    schemaVersion: 1,
    promptFile: PROMPT_RELATIVE_PATH,
    contentSha256,
    sections: [
      {
        sectionKey: "workspace-skills",
        title: "Workspace Skills",
        source: "skill_center"
      }
    ],
    updatedAt
  }, null, 2)}\n`);
  return { promptPath, manifestPath, content, contentSha256 };
}

export function ensureWorkspaceSystemPromptSync(
  stateRoot: string,
  updatedAt = new Date().toISOString()
): WorkspaceSystemPromptResult {
  const dir = join(stateRoot, "agent-instructions");
  mkdirSync(dir, { recursive: true });
  const content = renderPrompt();
  const contentSha256 = sha256(content);
  const promptPath = join(dir, "workspace-system-prompt.md");
  const manifestPath = join(dir, "manifest.json");
  atomicWriteSync(promptPath, content);
  atomicWriteSync(manifestPath, `${JSON.stringify(renderManifest(contentSha256, updatedAt), null, 2)}\n`);
  return { promptPath, manifestPath, content, contentSha256 };
}

export async function readWorkspaceSystemPrompt(stateRoot: string): Promise<string | undefined> {
  try {
    return await readFile(join(stateRoot, "agent-instructions", "workspace-system-prompt.md"), "utf8");
  } catch {
    return undefined;
  }
}

export function prependWorkspaceSystemPrompt(text: string, workspaceSystemPrompt?: string): string {
  const trimmed = workspaceSystemPrompt?.trim();
  if (!trimmed) {
    return text;
  }
  return `<workspace_runtime_instructions>\n${trimmed}\n</workspace_runtime_instructions>\n\n${text}`;
}

function renderPrompt(): string {
  return `# Workspace Runtime Instructions

## Workspace Skills

当前 workspace 可能安装了本地 Skills。

- Skill 索引文件：\`.skills/index.yml\`
- Skill 根目录：\`.skills/<skillCode>/\`
- 当用户任务需要某个 Skill 时，先读取 \`.skills/index.yml\`，再读取对应 \`entryPath\` 的 \`SKILL.md\`
- 不要执行 Skill 包内脚本或二进制

## 本机内网访问

如果当前 session 安装了 \`vibe-work-local-intranet\`，访问用户电脑内网 HTTP API 前必须读取该 Skill，并只通过 agent-dialog local-intranet API 发起请求。不得扫描网段、不得访问未在 allowlist 中的 host、不得输出 token/cookie。
`;
}

function renderManifest(contentSha256: string, updatedAt: string) {
  return {
    schemaVersion: 1,
    promptFile: PROMPT_RELATIVE_PATH,
    contentSha256,
    sections: [
      {
        sectionKey: "workspace-skills",
        title: "Workspace Skills",
        source: "skill_center"
      }
    ],
    updatedAt
  };
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function atomicWriteSync(path: string, content: string): void {
  const tempPath = `${path}.tmp`;
  writeFileSync(tempPath, content, "utf8");
  renameSync(tempPath, path);
}

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
