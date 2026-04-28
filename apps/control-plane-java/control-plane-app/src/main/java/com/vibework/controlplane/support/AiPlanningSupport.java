package com.vibework.controlplane.support;

import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class AiPlanningSupport {

    public record AiPlanning(
        String mode,
        String prompt,
        String strategy,
        List<String> steps,
        String command
    ) {
    }

    private static final List<String> HTML_PROMPT_KEYWORDS = List.of("html", "网页", "页面", "preview", "landing");
    private static final List<String> TS_PROMPT_KEYWORDS = List.of("typescript", "ts", "node", "脚本");
    private static final String HTML_SCAFFOLD_COMMAND = "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html";
    private static final String TS_SCAFFOLD_COMMAND = "mkdir -p src && printf \"export const app = 'hello-from-ai';\\n\" > src/main.ts";
    private static final String README_SEED_COMMAND = "printf '# AI Task Output\\n' > README.md";

    public AiPlanning build(String prompt) {
        String normalized = prompt.toLowerCase();
        if (HTML_PROMPT_KEYWORDS.stream().anyMatch(normalized::contains)) {
            return new AiPlanning(
                "rule-based",
                prompt,
                "html_scaffold",
                List.of("分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"),
                HTML_SCAFFOLD_COMMAND
            );
        }
        if (TS_PROMPT_KEYWORDS.stream().anyMatch(normalized::contains)) {
            return new AiPlanning(
                "rule-based",
                prompt,
                "ts_scaffold",
                List.of("分析自然语言目标", "识别为 TypeScript 脚手架场景", "生成 src/main.ts 初始化命令"),
                TS_SCAFFOLD_COMMAND
            );
        }
        return new AiPlanning(
            "rule-based",
            prompt,
            "readme_seed",
            List.of("分析自然语言目标", "未命中特定模板", "生成 README 占位命令"),
            README_SEED_COMMAND
        );
    }
}
