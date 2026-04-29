import type { PlanningBuildResponse } from "./planning-schema.js";

type SessionlessPlanning = Omit<PlanningBuildResponse, "sessionKey" | "runtime">;

const HTML_PROMPT_KEYWORDS = ["html", "网页", "页面", "preview", "landing"];
const TS_PROMPT_KEYWORDS = ["typescript", "ts", "node", "脚本"];

const HTML_SCAFFOLD_COMMAND = "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html";
const TS_SCAFFOLD_COMMAND = "mkdir -p src && printf \"export const app = 'hello-from-pi-agent';\\n\" > src/main.ts";
const README_SEED_COMMAND = "printf '# AI Task Output\\n' > README.md";

export const buildRuleBasedPlanning = (prompt: string, latencyMs = 0): SessionlessPlanning => {
  const normalized = prompt.toLowerCase();
  if (HTML_PROMPT_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return {
      mode: "pi-rule-based",
      prompt,
      strategy: "html_scaffold",
      steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
      command: HTML_SCAFFOLD_COMMAND,
      codeReferences: [{ path: "index.html", source: "rule_based_template" }],
      latencyMs
    };
  }

  if (TS_PROMPT_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return {
      mode: "pi-rule-based",
      prompt,
      strategy: "ts_scaffold",
      steps: ["分析自然语言目标", "识别为 TypeScript 脚手架场景", "生成 src/main.ts 初始化命令"],
      command: TS_SCAFFOLD_COMMAND,
      codeReferences: [{ path: "src/main.ts", source: "rule_based_template" }],
      latencyMs
    };
  }

  return {
    mode: "pi-rule-based",
    prompt,
    strategy: "readme_seed",
    steps: ["分析自然语言目标", "未命中特定模板", "生成 README 占位命令"],
    command: README_SEED_COMMAND,
    codeReferences: [{ path: "README.md", source: "rule_based_template" }],
    latencyMs
  };
};

export const buildMockPlanning = (prompt: string, latencyMs = 0): SessionlessPlanning => ({
  mode: "pi-mock",
  prompt,
  strategy: "mock_planning",
  steps: ["接收 mock 请求", "生成固定命令"],
  command: "printf '# Mock Planning\\n' > README.md",
  codeReferences: [{ path: "README.md", source: "mock_template" }],
  provider: "mock",
  model: "mock",
  latencyMs
});
