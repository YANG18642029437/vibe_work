package com.vibework.controlplane.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.exception.AppException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class OpenSandboxClient {

    private final VibeWorkProperties properties;
    private final ObjectMapper objectMapper;

    public SandboxInfo createSandbox(CreateSandboxInput input) throws Exception {
        ObjectNode request = objectMapper.createObjectNode();
        request.set("image", objectMapper.valueToTree(Map.of("uri", input.imageUri())));
        request.set("entrypoint", objectMapper.valueToTree(input.entrypoint()));
        request.put("timeout", input.timeoutSeconds());
        request.set("resourceLimits", objectMapper.valueToTree(input.resourceLimits()));
        request.set("env", objectMapper.valueToTree(input.env()));
        request.set("metadata", objectMapper.valueToTree(input.metadata()));

        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.postJson(
            normalizeBaseUrl() + "/v1/sandboxes",
            objectMapper.writeValueAsString(request),
            timeout(),
            headers()
        );
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "opensandbox create sandbox");
        return readSandbox(payload);
    }

    public SandboxInfo getSandbox(String sandboxId) throws Exception {
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.get(
            normalizeBaseUrl() + "/v1/sandboxes/" + sandboxId,
            timeout(),
            headers()
        );
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "opensandbox get sandbox");
        return readSandbox(payload);
    }

    public SandboxEndpoint getEndpoint(String sandboxId, int port, boolean useServerProxy) throws Exception {
        String endpoint = normalizeBaseUrl() + "/v1/sandboxes/" + sandboxId + "/endpoints/" + port;
        if (useServerProxy) {
            endpoint += "?use_server_proxy=true";
        }
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.get(endpoint, timeout(), headers());
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "opensandbox get endpoint");
        return new SandboxEndpoint(
            readText(payload, "endpoint"),
            readText(payload, "url"),
            readStringMap(payload.path("headers"))
        );
    }

    private Duration timeout() {
        return Duration.ofMillis(Math.max(1_000, properties.getAgentSessionTimeoutMs()));
    }

    private Map<String, String> headers() {
        Map<String, String> headers = new LinkedHashMap<>();
        if (properties.getOpenSandboxApiKey() != null && !properties.getOpenSandboxApiKey().isBlank()) {
            headers.put("OPEN-SANDBOX-API-KEY", properties.getOpenSandboxApiKey());
        }
        return headers;
    }

    private String normalizeBaseUrl() {
        String value = properties.getOpenSandboxBaseUrl() == null || properties.getOpenSandboxBaseUrl().isBlank()
            ? "http://127.0.0.1:8080"
            : properties.getOpenSandboxBaseUrl().trim();
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    private JsonNode readPayload(String body) throws Exception {
        return body == null || body.isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(body);
    }

    private void ensureSuccess(int statusCode, JsonNode payload, String action) {
        if (statusCode >= 200 && statusCode < 300) {
            return;
        }
        String message = readText(payload.path("error"), "message");
        if (message == null) {
            message = readText(payload, "message");
        }
        if (message == null) {
            message = action + " failed with status=" + statusCode;
        }
        int mappedStatus = statusCode == 404 ? 404 : 502;
        String code = statusCode == 404 ? "OPEN_SANDBOX_NOT_FOUND" : "OPEN_SANDBOX_ERROR";
        throw new AppException(code, message, mappedStatus);
    }

    private SandboxInfo readSandbox(JsonNode payload) {
        return new SandboxInfo(
            readText(payload, "id"),
            readStatus(payload.path("status")),
            readStringMap(payload.path("metadata")),
            readInstant(payload, "expiresAt"),
            readInstant(payload, "createdAt"),
            readStringList(payload.path("entrypoint"))
        );
    }

    private SandboxStatus readStatus(JsonNode node) {
        return new SandboxStatus(
            readText(node, "state"),
            readText(node, "reason"),
            readText(node, "message"),
            readInstant(node, "lastTransitionAt")
        );
    }

    private String readText(JsonNode node, String field) {
        String value = node.path(field).asText("");
        return value == null || value.isBlank() ? null : value.trim();
    }

    private Instant readInstant(JsonNode node, String field) {
        String value = readText(node, field);
        return value == null ? null : Instant.parse(value);
    }

    private Map<String, String> readStringMap(JsonNode node) {
        Map<String, String> values = new LinkedHashMap<>();
        if (node == null || !node.isObject()) {
            return values;
        }
        node.fields().forEachRemaining(entry -> {
            String value = entry.getValue().asText("");
            if (!value.isBlank()) {
                values.put(entry.getKey(), value);
            }
        });
        return values;
    }

    private List<String> readStringList(JsonNode node) {
        List<String> values = new ArrayList<>();
        if (node == null || !node.isArray()) {
            return values;
        }
        for (JsonNode item : node) {
            String value = item.asText("");
            if (!value.isBlank()) {
                values.add(value);
            }
        }
        return values;
    }

    public record CreateSandboxInput(
        String imageUri,
        List<String> entrypoint,
        int timeoutSeconds,
        Map<String, String> resourceLimits,
        Map<String, String> env,
        Map<String, String> metadata
    ) {
    }

    public record SandboxInfo(
        String id,
        SandboxStatus status,
        Map<String, String> metadata,
        Instant expiresAt,
        Instant createdAt,
        List<String> entrypoint
    ) {
    }

    public record SandboxStatus(
        String state,
        String reason,
        String message,
        Instant lastTransitionAt
    ) {
    }

    public record SandboxEndpoint(
        String endpoint,
        String url,
        Map<String, String> headers
    ) {
    }
}
