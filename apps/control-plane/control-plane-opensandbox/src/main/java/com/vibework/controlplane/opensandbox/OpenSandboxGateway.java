package com.vibework.controlplane.opensandbox;

import com.alibaba.opensandbox.sandbox.Sandbox;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxEndpoint;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxInfo;
import com.vibework.controlplane.sandbox.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.sandbox.SandboxInstance;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;

public class OpenSandboxGateway implements SandboxGateway {
  private final OpenSandboxProperties properties;
  private final Clock clock;

  public OpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
    this.properties = properties;
    this.clock = clock;
  }

  @Override
  public SandboxInstance create(CreateSandboxRequest request) {
    Sandbox sandbox = null;
    try {
      sandbox = Sandbox.builder()
          .connectionConfig(properties.toConnectionConfig())
          .image(properties.sandboxImage())
          .timeout(Duration.ofSeconds(properties.sandboxTimeoutSeconds()))
          .metadata(metadataFor(request))
          .build();

      SandboxInfo info = sandbox.getInfo();
      SandboxEndpoint endpoint = sandbox.getEndpoint(properties.agentDialogPort());
      Instant expiresAt = info.getExpiresAt() == null
          ? clock.instant().plus(Duration.ofSeconds(properties.sandboxTimeoutSeconds()))
          : info.getExpiresAt().toInstant();

      return new SandboxInstance(
          sandbox.getId(),
          normalizeStatus(info),
          normalizeEndpoint(endpoint.getEndpoint()),
          request.workspacePath(),
          expiresAt
      );
    } catch (RuntimeException exception) {
      throw new IllegalStateException("OpenSandbox create failed", exception);
    } finally {
      if (sandbox != null) {
        sandbox.close();
      }
    }
  }

  private Map<String, String> metadataFor(CreateSandboxRequest request) {
    return Map.of(
        "projectId", request.projectId(),
        "agentSessionId", request.agentSessionId(),
        "provider", request.provider().name().toLowerCase(Locale.ROOT),
        "runnerMode", request.runnerMode(),
        "workspacePath", request.workspacePath()
    );
  }

  private String normalizeStatus(SandboxInfo info) {
    String state = info.getStatus() == null ? null : info.getStatus().getState();
    if (state == null) {
      return "creating";
    }
    String value = state.toLowerCase(Locale.ROOT);
    if ("running".equals(value)) {
      return "ready";
    }
    if ("terminated".equals(value)) {
      return "deleted";
    }
    if ("failed".equals(value)) {
      return "failed";
    }
    return "creating";
  }

  private String normalizeEndpoint(String endpoint) {
    String trimmed = trimTrailingSlash(endpoint);
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
    return "http://" + trimmed;
  }

  private String trimTrailingSlash(String value) {
    if (value == null || value.isBlank()) {
      return value;
    }
    return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
  }
}
