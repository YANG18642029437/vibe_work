package com.vibework.controlplane.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.exception.AppException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AgentBridgeClient {

    private final VibeWorkProperties properties;
    private final ObjectMapper objectMapper;

    public BridgeSessionView createSession(String bridgeBaseUrl, CreateBridgeSessionInput input) throws Exception {
        JsonNode request = objectMapper.valueToTree(input);
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.postJson(
            normalizeBaseUrl(bridgeBaseUrl) + "/v1/sessions",
            objectMapper.writeValueAsString(request),
            timeout(),
            headers()
        );
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "agent-bridge create session");
        return new BridgeSessionView(
            readText(payload, "bridgeSessionId"),
            readText(payload, "provider"),
            readText(payload, "runnerMode"),
            readText(payload, "status"),
            readText(payload, "workspacePath")
        );
    }

    public BridgeSessionView readSession(String bridgeBaseUrl, String bridgeSessionId) throws Exception {
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.get(
            normalizeBaseUrl(bridgeBaseUrl) + "/v1/sessions/" + bridgeSessionId,
            timeout(),
            headers()
        );
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "agent-bridge read session");
        return new BridgeSessionView(
            readText(payload, "bridgeSessionId"),
            readText(payload, "provider"),
            readText(payload, "runnerMode"),
            readText(payload, "status"),
            readText(payload, "workspacePath")
        );
    }

    public SendBridgeMessageResult sendMessage(
        String bridgeBaseUrl,
        String bridgeSessionId,
        SendBridgeMessageInput input
    ) throws Exception {
        JsonNode request = objectMapper.valueToTree(input);
        HttpClientSupport.HttpResponsePayload response = HttpClientSupport.postJson(
            normalizeBaseUrl(bridgeBaseUrl) + "/v1/sessions/" + bridgeSessionId + "/messages",
            objectMapper.writeValueAsString(request),
            timeout(),
            headers()
        );
        JsonNode payload = readPayload(response.body());
        ensureSuccess(response.statusCode(), payload, "agent-bridge send message");
        return new SendBridgeMessageResult(payload.path("accepted").asBoolean(false), readText(payload, "runId"));
    }

    public InputStream openEventStream(String bridgeBaseUrl, String bridgeSessionId, Long afterSeq) throws Exception {
        String endpoint = normalizeBaseUrl(bridgeBaseUrl) + "/v1/sessions/" + bridgeSessionId + "/events/stream";
        if (afterSeq != null && afterSeq > 0) {
            endpoint = endpoint + "?afterSeq=" + afterSeq;
        }
        HttpClientSupport.StreamingHttpResponse response = HttpClientSupport.openGetStream(endpoint, timeout(), headers());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            try (response) {
                JsonNode payload = readPayload(new String(response.body().readAllBytes(), StandardCharsets.UTF_8));
                ensureSuccess(response.statusCode(), payload, "agent-bridge open event stream");
            }
        }
        return response.body();
    }

    private Duration timeout() {
        return Duration.ofMillis(Math.max(1_000, properties.getAgentSessionTimeoutMs()));
    }

    private Map<String, String> headers() {
        Map<String, String> headers = new LinkedHashMap<>();
        if (properties.getAgentBridgeToken() != null && !properties.getAgentBridgeToken().isBlank()) {
            headers.put("X-Agent-Bridge-Token", properties.getAgentBridgeToken());
        }
        return headers;
    }

    private String normalizeBaseUrl(String bridgeBaseUrl) {
        String value = bridgeBaseUrl == null || bridgeBaseUrl.isBlank()
            ? properties.getAgentBridgeBaseUrl()
            : bridgeBaseUrl.trim();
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
        String code = statusCode == 404 ? "BRIDGE_SESSION_NOT_FOUND" : "AGENT_BRIDGE_ERROR";
        throw new AppException(code, message, mappedStatus);
    }

    private String readText(JsonNode node, String field) {
        String value = node.path(field).asText("");
        return value == null || value.isBlank() ? null : value.trim();
    }

    public record CreateBridgeSessionInput(
        String provider,
        String runnerMode,
        String workspacePath,
        String externalSessionId
    ) {
    }

    public record BridgeSessionView(
        String bridgeSessionId,
        String provider,
        String runnerMode,
        String status,
        String workspacePath
    ) {
    }

    public record SendBridgeMessageInput(
        String messageId,
        String text
    ) {
    }

    public record SendBridgeMessageResult(
        boolean accepted,
        String runId
    ) {
    }
}
