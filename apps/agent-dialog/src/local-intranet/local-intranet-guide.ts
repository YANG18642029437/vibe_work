import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { LocalIntranetGuide } from "./local-intranet-types";

const guideSectionSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  steps: z.array(z.string().min(1)).min(1),
  commands: z.array(z.string().min(1)).min(1)
});

const guideSchema = z.object({
  schemaVersion: z.literal(1),
  cliInstall: guideSectionSchema,
  usage: guideSectionSchema
});

export const FALLBACK_LOCAL_INTRANET_GUIDE: LocalIntranetGuide = {
  schemaVersion: 1,
  source: "fallback",
  cliInstall: {
    title: "CLI 安装指引",
    description: "在当前电脑准备 vibe-work CLI，CLI 会主动连接 agent-dialog。",
    steps: [
      "确认当前电脑可以访问目标内网 API。",
      "从平台提供的下载页获取当前系统对应的 vibe-work CLI 二进制文件。",
      "把 vibe-work 可执行文件放入 PATH，或直接使用完整路径启动。"
    ],
    commands: [
      "curl -fsSL \"<vibe-work-cli-download-url>\" -o vibe-work",
      "chmod +x vibe-work && sudo mv vibe-work /usr/local/bin/vibe-work",
      "vibe-work --help"
    ]
  },
  usage: {
    title: "使用指引",
    description: "创建当前 session 的 lease 后，在用户电脑终端启动 CLI 并保持运行。",
    steps: [
      "在配置页保存最小 allowlist，只允许 AI 访问明确授权的 HTTP/HTTPS API。",
      "点击生成 Pairing Code，复制页面提供的 WebSocket URL 或让 AI 给出启动命令。",
      "在用户电脑终端启动 vibe-work CLI，保持终端运行直到业务处理完成。",
      "完成后回到配置页撤销 Lease，并检查最近请求日志。"
    ],
    commands: [
      "vibe-work local-intranet connect --websocket-url \"<ws-url>\""
    ]
  }
};

export async function readLocalIntranetGuide(workspacePath: string): Promise<LocalIntranetGuide> {
  try {
    const guidePath = join(workspacePath, ".skills", "vibe-work-local-intranet", "references", "cli-guide.json");
    const parsed = guideSchema.parse(JSON.parse(await readFile(guidePath, "utf8")));
    return { ...parsed, source: "skill" };
  } catch {
    return FALLBACK_LOCAL_INTRANET_GUIDE;
  }
}
