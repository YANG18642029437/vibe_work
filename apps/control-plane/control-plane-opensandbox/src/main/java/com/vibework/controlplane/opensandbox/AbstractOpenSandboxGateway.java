package com.vibework.controlplane.opensandbox;

import com.alibaba.opensandbox.sandbox.Sandbox;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxException;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxEndpoint;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxInfo;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.domain.vo.SandboxEndpointView;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

public abstract class AbstractOpenSandboxGateway implements SandboxGateway {
  private final OpenSandboxProperties properties;
  private final Clock clock;

  protected AbstractOpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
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

  @Override
  public SandboxInstance inspect(String sandboxId) {
    Sandbox sandbox = null;
    try {
      sandbox = resumeSandbox(sandboxId);
      SandboxInfo info = sandbox.getInfo();
      SandboxEndpoint endpoint = sandbox.getEndpoint(properties.agentDialogPort());
      Instant expiresAt = info.getExpiresAt() == null ? null : info.getExpiresAt().toInstant();
      return new SandboxInstance(
          sandboxId,
          normalizeStatus(info),
          normalizeEndpoint(endpoint.getEndpoint()),
          null,
          expiresAt
      );
    } catch (SandboxException exception) {
      throw new IllegalStateException(formatSandboxException(exception), exception);
    } catch (RuntimeException exception) {
      throw new IllegalStateException("OpenSandbox inspect failed", exception);
    } finally {
      if (sandbox != null) {
        sandbox.close();
      }
    }
  }

  @Override
  public SandboxEndpointView resolveEndpoint(String sandboxId, int port) {
    Sandbox sandbox = null;
    try {
      sandbox = resumeSandbox(sandboxId);
      int resolvedPort = port > 0 ? port : properties.agentDialogPort();
      SandboxEndpoint endpoint = sandbox.getEndpoint(resolvedPort);
      return new SandboxEndpointView(
          resolvedPort,
          normalizeEndpoint(endpoint.getEndpoint()),
          "sdk_endpoint"
      );
    } catch (SandboxException exception) {
      throw new IllegalStateException(formatSandboxException(exception), exception);
    } catch (RuntimeException exception) {
      throw new IllegalStateException("OpenSandbox resolve endpoint failed", exception);
    } finally {
      if (sandbox != null) {
        sandbox.close();
      }
    }
  }

  @Override
  public void renew(String sandboxId, Duration ttl) {
    // TODO: 后续接入 SDK renew 能力。
  }

  @Override
  public void delete(String sandboxId) {
    // TODO: 后续接入 SDK delete 能力。
  }

  @Override
  public PreviewDescriptor getPreview(PreviewRequest request) {
    if (request.port() <= 0) {
      return new PreviewDescriptor("not_configured", null, null, "configured", clock.instant(), null);
    }
    Sandbox sandbox = null;
    try {
      sandbox = resumeSandbox(request.sandboxId());
      SandboxEndpoint endpoint = sandbox.getEndpoint(request.port());
      return new PreviewDescriptor(
          "ready",
          request.port(),
          normalizeEndpoint(endpoint.getEndpoint()),
          "sdk_endpoint",
          clock.instant(),
          null
      );
    } catch (SandboxException exception) {
      return new PreviewDescriptor(
          "failed",
          request.port(),
          null,
          "sdk_endpoint",
          clock.instant(),
          formatSandboxException(exception)
      );
    } catch (RuntimeException exception) {
      return new PreviewDescriptor(
          "failed",
          request.port(),
          null,
          "sdk_endpoint",
          clock.instant(),
          exception.getMessage()
      );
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
    Map<String, String> env = new LinkedHashMap<>();
    env.put("AGENT_DIALOG_HOST", "0.0.0.0");
    env.put("AGENT_DIALOG_PORT", String.valueOf(properties.agentDialogPort()));
    putIfPresent(env, "CODEX_SANDBOX_MODE", properties.codexSandboxMode());
    putIfPresent(env, "OPENAI_API_KEY", properties.openaiApiKey());
    String openaiBaseUrl = trimTrailingSlash(properties.openaiBaseUrl());
    putIfPresent(env, "OPENAI_BASE_URL", openaiBaseUrl);
    putIfPresent(env, "OPENAI_API_BASE_URL", openaiBaseUrl);
    putIfPresent(env, "CODEX_OPENAI_BASE_URL", resolveCodexBaseUrl(openaiBaseUrl));
    return Map.copyOf(env);
  }

  private void putIfPresent(Map<String, String> target, String key, String value) {
    if (value == null || value.isBlank()) {
      return;
    }
    target.put(key, value);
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

  private String resolveCodexBaseUrl(String baseUrl) {
    if (baseUrl == null || baseUrl.isBlank()) {
      return baseUrl;
    }
    try {
      URI uri = URI.create(baseUrl);
      String host = uri.getHost();
      if (!"127.0.0.1".equals(host) && !"localhost".equalsIgnoreCase(host)) {
        return baseUrl;
      }
      int port = uri.getPort();
      String scheme = uri.getScheme() == null ? "http" : uri.getScheme();
      StringBuilder value = new StringBuilder(scheme).append("://host.docker.internal");
      if (port > 0) {
        value.append(":").append(port);
      }
      String path = uri.getPath();
      if (path == null || path.isBlank() || "/".equals(path)) {
        value.append("/v1");
      } else {
        value.append(path);
      }
      return trimTrailingSlash(value.toString());
    } catch (IllegalArgumentException ignored) {
      return baseUrl;
    }
  }

  private Sandbox resumeSandbox(String sandboxId) {
    return Sandbox.resumer()
        .connectionConfig(properties.toConnectionConfig())
        .sandboxId(sandboxId)
        .skipHealthCheck(true)
        .resume();
  }
}
