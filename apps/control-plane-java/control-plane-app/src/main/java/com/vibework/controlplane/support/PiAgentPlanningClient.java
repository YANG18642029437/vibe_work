package com.vibework.controlplane.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.vibework.controlplane.config.VibeWorkProperties;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PiAgentPlanningClient {

    private final VibeWorkProperties properties;
    private final ObjectMapper objectMapper;

    public AiPlanningSupport.AiPlanning build(String projectId, String taskId, String prompt, Map<String, Object> context) throws Exception {
        ObjectNode requestBody = objectMapper.createObjectNode();
        putText(requestBody, "projectId", projectId);
        putText(requestBody, "taskId", taskId);
        requestBody.put("sessionKey", buildSessionKey(projectId, taskId));
        requestBody.put("prompt", prompt);
        requestBody.set("context", objectMapper.valueToTree(context == null ? Map.of() : context));

        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.postJson(
            normalizeBaseUrl(properties.getPiAgentBaseUrl()) + "/v1/planning/build",
            objectMapper.writeValueAsString(requestBody),
            Duration.ofMillis(Math.max(1_000, properties.getPiAgentTimeoutMs())),
            Map.of()
        );
        JsonNode payload = response.body().isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(response.body());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            String detail = payload.path("error").path("message").asText("");
            throw new IllegalStateException("pi-agent status=" + response.statusCode() + (detail.isBlank() ? "" : ", detail=" + detail));
        }

        String mode = readText(payload, "mode", null);
        String strategy = readText(payload, "strategy", null);
        String command = readText(payload, "command", null);
        if (mode == null || strategy == null || command == null) {
            throw new IllegalStateException("pi-agent planning response is missing required fields");
        }
        List<String> steps = readSteps(payload.path("steps"));
        if (steps.isEmpty()) {
            throw new IllegalStateException("pi-agent planning steps are empty");
        }
        List<AiPlanningSupport.CodeReference> codeReferences = readCodeReferences(payload.path("codeReferences"));
        return new AiPlanningSupport.AiPlanning(mode, prompt, strategy, steps, command, codeReferences);
    }

    private void putText(ObjectNode node, String field, String value) {
        if (value != null && !value.isBlank()) {
            node.put(field, value);
        }
    }

    private String normalizeBaseUrl(String url) {
        String trimmed = url == null || url.isBlank() ? "http://127.0.0.1:8357" : url.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    private String buildSessionKey(String projectId, String taskId) {
        String projectSegment = sanitizeSessionSegment(projectId, "default_project");
        String taskSegment = sanitizeSessionSegment(taskId, "default_task");
        return "project_" + projectSegment + "__task_" + taskSegment;
    }

    private String sanitizeSessionSegment(String value, String fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        return value.trim().replaceAll("[^a-zA-Z0-9._-]+", "_");
    }

    private String readText(JsonNode node, String field, String defaultValue) {
        String value = node.path(field).asText("");
        return value == null || value.isBlank() ? defaultValue : value.trim();
    }

    private List<String> readSteps(JsonNode node) {
        List<String> steps = new ArrayList<>();
        if (!node.isArray()) {
            return steps;
        }
        for (JsonNode item : node) {
            String text = item.asText("");
            if (!text.isBlank()) {
                steps.add(text);
            }
        }
        return steps;
    }

    private List<AiPlanningSupport.CodeReference> readCodeReferences(JsonNode node) {
        List<AiPlanningSupport.CodeReference> references = new ArrayList<>();
        if (!node.isArray()) {
            return references;
        }
        for (JsonNode item : node) {
            String path = readText(item, "path", null);
            if (path == null) {
                continue;
            }
            String source = readText(item, "source", "pi_agent_planning");
            references.add(new AiPlanningSupport.CodeReference(path, source == null ? "pi_agent_planning" : source));
        }
        return references;
    }
}
