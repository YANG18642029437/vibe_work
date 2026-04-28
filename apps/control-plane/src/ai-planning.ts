export type AiPlanningStrategy = "html_scaffold" | "ts_scaffold" | "readme_seed";

export interface AiPlanning {
  mode: "rule-based";
  prompt: string;
  strategy: AiPlanningStrategy;
  steps: string[];
  command: string;
}

const htmlPromptKeywords = ["html", "网页", "页面", "preview", "landing"];
const tsPromptKeywords = ["typescript", "ts", "node", "脚本"];
const htmlScaffoldCommand = "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html";
const tsScaffoldCommand = "mkdir -p src && printf \"export const app = 'hello-from-ai';\\n\" > src/main.ts";
const readmeSeedCommand = "printf '# AI Task Output\\n' > README.md";

export const buildAiPlanning = (prompt: string): AiPlanning => {
  const normalizedPrompt = prompt.toLowerCase();
  if (htmlPromptKeywords.some((keyword) => normalizedPrompt.includes(keyword))) {
    return {
      mode: "rule-based",
      prompt,
      strategy: "html_scaffold",
      steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
      command: htmlScaffoldCommand
    };
  }

  if (tsPromptKeywords.some((keyword) => normalizedPrompt.includes(keyword))) {
    return {
      mode: "rule-based",
      prompt,
      strategy: "ts_scaffold",
      steps: ["分析自然语言目标", "识别为 TypeScript 脚手架场景", "生成 src/main.ts 初始化命令"],
      command: tsScaffoldCommand
    };
  }

  return {
    mode: "rule-based",
    prompt,
    strategy: "readme_seed",
    steps: ["分析自然语言目标", "未命中特定模板", "生成 README 占位命令"],
    command: readmeSeedCommand
  };
};
