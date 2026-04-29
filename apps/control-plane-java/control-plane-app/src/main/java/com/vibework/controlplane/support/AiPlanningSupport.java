package com.vibework.controlplane.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.TaskEntity;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class AiPlanningSupport {

    public record CodeReference(String path, String source) {
    }

    public record AiPlanning(
        String mode,
        String prompt,
        String strategy,
        List<String> steps,
        String command,
        List<CodeReference> codeReferences
    ) {
        public AiPlanning(String mode, String prompt, String strategy, List<String> steps, String command) {
            this(mode, prompt, strategy, steps, command, List.of());
        }

        public AiPlanning {
            List<CodeReference> normalizedReferences = normalizeCodeReferences(codeReferences);
            codeReferences = normalizedReferences.isEmpty() ? inferCodeReferencesFromCommand(command) : normalizedReferences;
        }
    }

    private static final List<String> HTML_PROMPT_KEYWORDS = List.of("html", "网页", "页面", "preview", "landing");
    private static final List<String> TS_PROMPT_KEYWORDS = List.of("typescript", "ts", "node", "脚本");
    private static final String HTML_SCAFFOLD_COMMAND = "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html";
    private static final String TS_SCAFFOLD_COMMAND = "mkdir -p src && printf \"export const app = 'hello-from-ai';\\n\" > src/main.ts";
    private static final String README_SEED_COMMAND = "printf '# AI Task Output\\n' > README.md";
    private static final String SYSTEM_PROMPT = """
        你是一个代码执行规划助手。你必须只返回 JSON，不要返回 markdown。
        输出结构：
        {
          "strategy": "short_snake_case_strategy",
          "steps": ["步骤1", "步骤2", "步骤3"],
          "command": "一条可直接执行的 shell 命令"
        }
        约束：
        1) command 必须是单条命令；
        2) 不要包含反引号；
        3) command 不能为空。
        """;

    private final VibeWorkProperties properties;
    private final ObjectMapper objectMapper;
    private final PiAgentPlanningClient piAgentPlanningClient;

    public AiPlanning build(String prompt) {
        return build(null, prompt);
    }

    public AiPlanning build(TaskEntity task, String prompt) {
        if (properties.isPiAgentEnabled()) {
            try {
                return piAgentPlanningClient.build(
                    task == null ? null : task.getProjectId(),
                    task == null ? null : task.getTaskId(),
                    prompt,
                    task == null ? Map.of() : Map.of("taskTitle", task.getTitle())
                );
            } catch (Exception exception) {
                log.warn("pi-agent planning failed, fallback to rule-based: {}", exception.getMessage());
                return buildRuleBased(prompt);
            }
        }
        if (isRemoteAiEnabled()) {
            try {
                return buildFromRemote(prompt);
            } catch (Exception exception) {
                log.warn("remote ai planning failed, fallback to rule-based: {}", exception.getMessage());
            }
        }
        return buildRuleBased(prompt);
    }

    private AiPlanning buildFromRemote(String prompt) throws Exception {
        String baseUrl = normalizeBaseUrl(properties.getAiBaseUrl());
        List<String> modelCandidates = resolveModelCandidates(properties.getAiModel());
        List<String> errors = new ArrayList<>();

        for (String model : modelCandidates) {
            try {
                return buildFromResponses(baseUrl, model, prompt);
            } catch (Exception exception) {
                errors.add("responses(" + model + ")=" + exception.getMessage());
            }
        }

        for (String model : modelCandidates) {
            try {
                return buildFromChatCompletions(baseUrl, model, prompt);
            } catch (Exception exception) {
                errors.add("chat(" + model + ")=" + exception.getMessage());
            }
        }
        throw new IllegalStateException(String.join(", ", errors));
    }

    private AiPlanning buildFromResponses(String baseUrl, String model, String prompt) throws Exception {
        String endpoint = baseUrl + "/responses";
        var requestBody = objectMapper.createObjectNode();
        requestBody.put("model", model);
        requestBody.set("input", objectMapper.createArrayNode()
            .add(objectMapper.createObjectNode()
                .put("role", "system")
                .set("content", objectMapper.createArrayNode()
                    .add(objectMapper.createObjectNode().put("type", "input_text").put("text", SYSTEM_PROMPT))
                ))
            .add(objectMapper.createObjectNode()
                .put("role", "user")
                .set("content", objectMapper.createArrayNode()
                    .add(objectMapper.createObjectNode().put("type", "input_text").put("text", prompt))
                )));
        requestBody.set("text", objectMapper.createObjectNode().set("format", objectMapper.createObjectNode().put("type", "json_object")));
        JsonNode payload = sendRemoteRequest(endpoint, requestBody);
        String content = extractResponsesContent(payload);
        return parsePlanning(content, prompt, "remote-llm");
    }

    private AiPlanning buildFromChatCompletions(String baseUrl, String model, String prompt) throws Exception {
        String endpoint = baseUrl + "/chat/completions";
        var requestBody = objectMapper.createObjectNode();
        requestBody.put("model", model);
        requestBody.put("temperature", 0.2D);
        requestBody.set("messages", objectMapper.createArrayNode()
            .add(objectMapper.createObjectNode().put("role", "system").put("content", SYSTEM_PROMPT))
            .add(objectMapper.createObjectNode().put("role", "user").put("content", prompt))
        );
        requestBody.set("response_format", objectMapper.createObjectNode().put("type", "json_object"));
        JsonNode payload = sendRemoteRequest(endpoint, requestBody);
        String content = extractChatContent(payload);
        return parsePlanning(content, prompt, "remote-llm");
    }

    private JsonNode sendRemoteRequest(String endpoint, JsonNode requestBody) throws Exception {
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.postJson(
            endpoint,
            objectMapper.writeValueAsString(requestBody),
            Duration.ofMillis(Math.max(1_000, properties.getAiTimeoutMs())),
            Map.of("Authorization", "Bearer " + properties.getAiApiKey())
        );
        String responseBody = response.body();
        JsonNode payload = responseBody.isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(responseBody);
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            String detail = payload.path("error").path("message").asText("");
            if (detail.isBlank()) {
                detail = payload.path("detail").asText("");
            }
            throw new IllegalStateException("status=" + response.statusCode() + (detail.isBlank() ? "" : ", detail=" + detail));
        }
        return payload;
    }

    private AiPlanning parsePlanning(String content, String prompt, String mode) throws Exception {
        if (content == null || content.isBlank()) {
            throw new IllegalStateException("remote ai content is empty");
        }

        String normalizedContent = stripJsonFence(content.trim());
        JsonNode planningNode = objectMapper.readTree(normalizedContent);
        String strategy = readText(planningNode, "strategy", "llm_generated");
        String command = readText(planningNode, "command", null);
        if (command == null || command.isBlank()) {
            throw new IllegalStateException("remote ai command is empty");
        }
        List<String> steps = readSteps(planningNode);
        if (steps.isEmpty()) {
            steps = List.of("分析自然语言目标", "生成执行命令", "返回执行计划");
        }
        return new AiPlanning(mode, prompt, strategy, steps, command.trim());
    }

    private AiPlanning buildRuleBased(String prompt) {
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

    private boolean isRemoteAiEnabled() {
        return properties.isAiEnabled()
            && hasText(properties.getAiBaseUrl())
            && hasText(properties.getAiApiKey())
            && hasText(properties.getAiModel());
    }

    private String normalizeBaseUrl(String url) {
        String trimmed = url.trim();
        if (trimmed.endsWith("/")) {
            return trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }

    private List<String> resolveModelCandidates(String configuredModel) {
        String primary = configuredModel == null || configuredModel.isBlank() ? "codex" : configuredModel.trim();
        Set<String> models = new LinkedHashSet<>();
        models.add(primary);
        if ("codex".equalsIgnoreCase(primary)) {
            models.add("gpt-5.4");
        }
        return new ArrayList<>(models);
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static List<CodeReference> normalizeCodeReferences(List<CodeReference> references) {
        if (references == null || references.isEmpty()) {
            return List.of();
        }
        List<CodeReference> output = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (CodeReference reference : references) {
            if (reference == null || reference.path() == null || reference.path().isBlank()) {
                continue;
            }
            String path = reference.path().trim();
            String source = (reference.source() == null || reference.source().isBlank()) ? "pi_agent_planning" : reference.source().trim();
            String key = path + "::" + source;
            if (seen.add(key)) {
                output.add(new CodeReference(path, source));
            }
        }
        return output;
    }

    static List<CodeReference> inferCodeReferencesFromCommand(String command) {
        if (command == null || command.isBlank()) {
            return List.of();
        }
        List<CodeReference> output = new ArrayList<>();
        for (String candidate : List.of("index.html", "README.md", "package.json", "src/main.ts")) {
            if (command.contains(candidate)) {
                output.add(new CodeReference(candidate, "planning.command"));
            }
        }
        return output;
    }

    private String extractChatContent(JsonNode payload) {
        JsonNode contentNode = payload.path("choices").path(0).path("message").path("content");
        if (contentNode.isTextual()) {
            return contentNode.asText();
        }
        if (contentNode.isArray()) {
            StringBuilder buffer = new StringBuilder();
            for (JsonNode chunk : contentNode) {
                String text = chunk.path("text").asText("");
                if (!text.isBlank()) {
                    buffer.append(text);
                }
            }
            return buffer.toString();
        }
        return "";
    }

    private String extractResponsesContent(JsonNode payload) {
        String outputText = payload.path("output_text").asText("");
        if (!outputText.isBlank()) {
            return outputText;
        }
        JsonNode output = payload.path("output");
        if (!output.isArray()) {
            return "";
        }
        StringBuilder buffer = new StringBuilder();
        for (JsonNode item : output) {
            JsonNode contents = item.path("content");
            if (!contents.isArray()) {
                continue;
            }
            for (JsonNode part : contents) {
                if (!"output_text".equals(part.path("type").asText(""))) {
                    continue;
                }
                String text = part.path("text").asText("");
                if (!text.isBlank()) {
                    buffer.append(text);
                }
            }
        }
        return buffer.toString();
    }

    private String stripJsonFence(String value) {
        String trimmed = value.trim();
        if (!trimmed.startsWith("```")) {
            return trimmed;
        }
        String withoutStart = trimmed.replaceFirst("^```(?:json)?\\s*", "");
        return withoutStart.replaceFirst("\\s*```$", "").trim();
    }

    private String readText(JsonNode node, String field, String defaultValue) {
        String value = node.path(field).asText("");
        if (value == null || value.isBlank()) {
            return defaultValue;
        }
        return value.trim();
    }

    private List<String> readSteps(JsonNode planningNode) {
        List<String> steps = new ArrayList<>();
        JsonNode stepsNode = planningNode.path("steps");
        if (!stepsNode.isArray()) {
            return steps;
        }
        for (JsonNode item : stepsNode) {
            String text = item.asText("");
            if (!text.isBlank()) {
                steps.add(text);
            }
        }
        return steps;
    }
}
