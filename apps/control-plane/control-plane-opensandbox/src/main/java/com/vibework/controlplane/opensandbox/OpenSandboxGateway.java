package com.vibework.controlplane.opensandbox;

import com.alibaba.opensandbox.sandbox.Sandbox;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxException;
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
          .entrypoint(entrypoint())
          .env(agentDialogEnv())
          .timeout(Duration.ofSeconds(properties.sandboxTimeoutSeconds()))
          .resource(properties.resourceLimits())
          .metadata(metadataFor(request))
          .skipHealthCheck(true)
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
    } catch (SandboxException exception) {
      throw new IllegalStateException(formatSandboxException(exception), exception);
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
        "runnerMode", request.runnerMode()
    );
  }

  private String[] entrypoint() {
    String startupCommand = properties.startupCommand();
    if (startupCommand == null || startupCommand.isBlank()) {
      return new String[] {"tail", "-f", "/dev/null"};
    }
    return new String[] {"bash", "-lc", startupCommand};
  }

  private Map<String, String> agentDialogEnv() {
    return Map.of(
        "AGENT_DIALOG_HOST", "0.0.0.0",
        "AGENT_DIALOG_PORT", String.valueOf(properties.agentDialogPort())
    );
  }

  private String formatSandboxException(SandboxException exception) {
    if (exception.getError() == null) {
      return "OpenSandbox create failed: " + exception.getMessage();
    }
    String requestId = exception.getRequestId() == null ? "" : ", requestId=" + exception.getRequestId();
    return "OpenSandbox create failed: code=" + exception.getError().getCode()
        + ", message=" + exception.getError().getMessage()
        + requestId;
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
