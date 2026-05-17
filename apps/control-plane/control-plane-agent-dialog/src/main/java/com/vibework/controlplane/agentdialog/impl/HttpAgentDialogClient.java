package com.vibework.controlplane.agentdialog.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.agentdialog.AgentDialogClient;
import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class HttpAgentDialogClient implements AgentDialogClient {
  private final HttpClient httpClient = HttpClient.newBuilder()
      .connectTimeout(Duration.ofSeconds(3))
      .build();
  private final ObjectMapper objectMapper;
  private final String relativeEndpointBaseUrl;

  public HttpAgentDialogClient(
      ObjectMapper objectMapper,
      @Value("${vibe-work.agent-dialog.relative-endpoint-base-url:}") String relativeEndpointBaseUrl
  ) {
    this.objectMapper = objectMapper;
    this.relativeEndpointBaseUrl = relativeEndpointBaseUrl == null ? "" : relativeEndpointBaseUrl;
  }

  @Override
  public AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input) {
    Exception lastError = null;
    for (int attempt = 1; attempt <= 30; attempt++) {
      try {
        return tryCreateSession(input);
      } catch (InterruptedException error) {
        Thread.currentThread().interrupt();
        throw new IllegalStateException("AGENT_DIALOG_UNAVAILABLE", error);
      } catch (Exception error) {
        lastError = error;
        if (!shouldRetry(error, attempt)) {
          break;
        }
        sleepBeforeRetry();
      }
    }
    throw new IllegalStateException(
        "AGENT_DIALOG_UNAVAILABLE:" + (lastError == null ? "unknown" : lastError.getMessage()),
        lastError
    );
  }

  private AgentDialogSessionResult tryCreateSession(CreateAgentDialogSessionRequest input) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("projectId", input.projectId());
    body.put("agentSessionId", input.agentSessionId());
    body.put("provider", input.provider().wireValue());
    body.put("runnerMode", input.runnerMode());
    body.put("workspacePath", input.workspacePath());
    body.put("stateRoot", input.stateRoot());
    body.put("defaults", Map.of(
        "model", input.defaults().model(),
        "permissionMode", input.defaults().permissionMode(),
        "thinkingEnabled", input.defaults().thinkingEnabled()
    ));
    if (input.requestedSessionId() != null && !input.requestedSessionId().isBlank()) {
      body.put("requestedSessionId", input.requestedSessionId());
    }
    if (input.externalSessionId() != null && !input.externalSessionId().isBlank()) {
      body.put("externalSessionId", input.externalSessionId());
    }
    if (input.restorePolicy() != null && !input.restorePolicy().isBlank()) {
      body.put("restorePolicy", input.restorePolicy());
    }
    String requestBody = objectMapper.writeValueAsString(body);
    HttpRequest request = HttpRequest.newBuilder()
        .uri(resolveCreateSessionUri(input.agentDialogBaseUrl()))
        .version(HttpClient.Version.HTTP_1_1)
        .timeout(Duration.ofSeconds(5))
        .header("Content-Type", "application/json; charset=utf-8")
        .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
        .build();
    HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    if (response.statusCode() < 200 || response.statusCode() >= 300) {
      throw new IllegalStateException("AGENT_DIALOG_SESSION_CREATE_FAILED:" + response.statusCode() + ":" + response.body());
    }
    JsonNode json = objectMapper.readTree(response.body());
    String agentDialogSessionId = json.path("agentDialogSessionId").asText(null);
    if (agentDialogSessionId == null || agentDialogSessionId.isBlank()) {
      throw new IllegalStateException("AGENT_DIALOG_SESSION_ID_MISSING");
    }
    String externalSessionId = json.path("externalSessionId").isMissingNode()
        || json.path("externalSessionId").isNull()
        ? null
        : json.path("externalSessionId").asText();
    return new AgentDialogSessionResult(agentDialogSessionId, externalSessionId);
  }

  URI resolveCreateSessionUri(String agentDialogBaseUrl) {
    String normalizedBaseUrl = trimTrailingSlash(agentDialogBaseUrl);
    if (normalizedBaseUrl == null || normalizedBaseUrl.isBlank()) {
      throw new IllegalStateException("AGENT_DIALOG_BASE_URL_MISSING");
    }
    URI endpoint = URI.create(normalizedBaseUrl);
    if (endpoint.getScheme() != null && !endpoint.getScheme().isBlank()) {
      return URI.create(normalizedBaseUrl + "/v1/sessions");
    }
    if (!normalizedBaseUrl.startsWith("/")) {
      throw new IllegalStateException("AGENT_DIALOG_BASE_URL_INVALID:" + normalizedBaseUrl);
    }
    String baseUrl = trimTrailingSlash(relativeEndpointBaseUrl);
    if (baseUrl == null || baseUrl.isBlank()) {
      throw new IllegalStateException("AGENT_DIALOG_RELATIVE_ENDPOINT_BASE_URL_MISSING");
    }
    URI base = URI.create(baseUrl);
    if (base.getScheme() == null || base.getScheme().isBlank()) {
      throw new IllegalStateException("AGENT_DIALOG_RELATIVE_ENDPOINT_BASE_URL_INVALID:" + baseUrl);
    }
    return URI.create(baseUrl + normalizedBaseUrl + "/v1/sessions");
  }

  private boolean shouldRetry(Exception error, int attempt) {
    if (attempt >= 30) {
      return false;
    }
    String message = error.getMessage();
    return message == null || !message.startsWith("AGENT_DIALOG_SESSION_CREATE_FAILED:4");
  }

  private void sleepBeforeRetry() {
    try {
      Thread.sleep(1000);
    } catch (InterruptedException error) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("AGENT_DIALOG_UNAVAILABLE", error);
    }
  }

  private String trimTrailingSlash(String value) {
    if (value == null || value.isBlank()) {
      return value;
    }
    String normalized = value.trim();
    while (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized;
  }
}
