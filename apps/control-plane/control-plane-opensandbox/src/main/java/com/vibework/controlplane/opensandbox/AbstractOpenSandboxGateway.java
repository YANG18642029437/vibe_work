package com.vibework.controlplane.opensandbox;

import com.alibaba.opensandbox.sandbox.Sandbox;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxException;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxEndpoint;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxInfo;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.PVC;
import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.Volume;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.domain.vo.SandboxEndpointView;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

public abstract class AbstractOpenSandboxGateway implements SandboxGateway {
  private static final int DNS_LABEL_MAX_LENGTH = 63;
  private static final Pattern INVALID_DNS_LABEL_CHAR = Pattern.compile("[^a-z0-9-]");
  private static final Pattern REPEATED_DASH = Pattern.compile("-+");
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
      Sandbox.Builder builder = Sandbox.builder()
          .connectionConfig(properties.toConnectionConfig())
          .image(properties.sandboxImage())
          .entrypoint(entrypoint())
          .env(agentDialogEnv())
          .timeout(Duration.ofSeconds(properties.sandboxTimeoutSeconds()))
          .resource(properties.resourceLimits())
          .metadata(metadataFor(request))
          .skipHealthCheck(true);
      List<Volume> volumes = workspaceVolumesFor(request);
      if (!volumes.isEmpty()) {
        builder.volumes(volumes);
      }
      sandbox = builder.build();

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
          persistentStorageFor(request),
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
      sandbox = connectSandbox(sandboxId);
      SandboxInfo info = sandbox.getInfo();
      SandboxEndpoint endpoint = sandbox.getEndpoint(properties.agentDialogPort());
      Instant expiresAt = info.getExpiresAt() == null ? null : info.getExpiresAt().toInstant();
      return new SandboxInstance(
          sandboxId,
          normalizeStatus(info),
          normalizeEndpoint(endpoint.getEndpoint()),
          null,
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
      sandbox = connectSandbox(sandboxId);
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
    Sandbox sandbox = null;
    try {
      sandbox = connectSandbox(sandboxId);
      Duration effectiveTtl = ttl == null || ttl.isNegative() || ttl.isZero()
          ? Duration.ofSeconds(properties.sandboxTimeoutSeconds())
          : ttl;
      sandbox.renew(effectiveTtl);
    } catch (SandboxException exception) {
      throw new IllegalStateException(formatSandboxException(exception), exception);
    } catch (RuntimeException exception) {
      throw new IllegalStateException("OpenSandbox renew failed", exception);
    } finally {
      if (sandbox != null) {
        sandbox.close();
      }
    }
  }

  @Override
  public void delete(String sandboxId) {
    Sandbox sandbox = null;
    try {
      sandbox = connectSandbox(sandboxId);
      sandbox.kill();
    } catch (SandboxException exception) {
      throw new IllegalStateException(formatSandboxException(exception), exception);
    } catch (RuntimeException exception) {
      throw new IllegalStateException("OpenSandbox delete failed", exception);
    } finally {
      if (sandbox != null) {
        sandbox.close();
      }
    }
  }

  @Override
  public void deletePersistentStorage(SandboxPersistentStorage storage) {
    if (storage == null || storage.kind() == null || storage.kind().isBlank()) {
      return;
    }
    throw new UnsupportedOperationException(
        "OpenSandbox persistent storage deletion is not supported by the official SDK: " + storage.kind()
    );
  }

  @Override
  public PreviewDescriptor getPreview(PreviewRequest request) {
    if (request.port() <= 0) {
      return new PreviewDescriptor("not_configured", null, null, "configured", clock.instant(), null);
    }
    Sandbox sandbox = null;
    try {
      sandbox = connectSandbox(request.sandboxId());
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
        "provider", request.provider().name().toLowerCase(Locale.ROOT),
        "runnerMode", request.runnerMode()
    );
  }

  List<Volume> workspaceVolumesFor(CreateSandboxRequest request) {
    if (!properties.workspacePersistenceEnabled()) {
      return Collections.emptyList();
    }
    if (request.workspacePath() == null || request.workspacePath().isBlank()) {
      return Collections.emptyList();
    }
    PVC pvc = PVC.builder()
        .claimName(claimNameFor(request.projectId()))
        .createIfNotExists(properties.workspaceVolumeCreateIfNotExists())
        .deleteOnSandboxTermination(properties.workspaceVolumeDeleteOnSandboxTermination())
        .storageClass(blankToNull(properties.workspaceVolumeStorageClass()))
        .storage(blankToNull(properties.workspaceVolumeStorage()))
        .accessModes(accessModes())
        .build();
    Volume volume = Volume.builder()
        .name(dnsLabel(properties.workspaceVolumeName(), "project-workspace"))
        .pvc(pvc)
        .mountPath(request.workspacePath())
        .readOnly(false)
        .build();
    return List.of(volume);
  }

  private SandboxPersistentStorage persistentStorageFor(CreateSandboxRequest request) {
    if (!properties.workspacePersistenceEnabled()) {
      return null;
    }
    if (request.workspacePath() == null || request.workspacePath().isBlank()) {
      return null;
    }
    return new SandboxPersistentStorage("pvc", claimNameFor(request.projectId()));
  }

  private String claimNameFor(String projectId) {
    String prefix = dnsLabel(properties.workspaceVolumeClaimPrefix(), "vibe-work");
    String suffix = dnsLabel(projectId, "workspace");
    String claimName = prefix + "-" + suffix;
    if (claimName.length() <= DNS_LABEL_MAX_LENGTH) {
      return trimEdgeDashes(claimName);
    }
    return trimEdgeDashes(claimName.substring(0, DNS_LABEL_MAX_LENGTH));
  }

  private String dnsLabel(String value, String fallback) {
    String source = value == null || value.isBlank() ? fallback : value;
    String normalized = INVALID_DNS_LABEL_CHAR.matcher(source.toLowerCase(Locale.ROOT)).replaceAll("-");
    normalized = REPEATED_DASH.matcher(normalized).replaceAll("-");
    normalized = trimEdgeDashes(normalized);
    if (normalized.isBlank()) {
      return fallback;
    }
    if (normalized.length() > DNS_LABEL_MAX_LENGTH) {
      normalized = trimEdgeDashes(normalized.substring(0, DNS_LABEL_MAX_LENGTH));
    }
    return normalized.isBlank() ? fallback : normalized;
  }

  private String trimEdgeDashes(String value) {
    String normalized = value;
    while (normalized.startsWith("-")) {
      normalized = normalized.substring(1);
    }
    while (normalized.endsWith("-")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized;
  }

  private List<String> accessModes() {
    String value = properties.workspaceVolumeAccessModes();
    if (value == null || value.isBlank()) {
      return List.of("ReadWriteOnce");
    }
    List<String> modes = Arrays.stream(value.split(","))
        .map(String::trim)
        .filter(mode -> !mode.isBlank())
        .toList();
    return modes.isEmpty() ? List.of("ReadWriteOnce") : modes;
  }

  private String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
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
    putIfPresent(env, "CONTROL_PLANE_BASE_URL", trimTrailingSlash(properties.controlPlaneBaseUrl()));
    putIfPresent(env, "CONTROL_PLANE_CALLBACK_URL", properties.controlPlaneCallbackUrl());
    putIfPresent(env, "CONTROL_PLANE_CALLBACK_TOKEN", properties.controlPlaneCallbackToken());
    String openaiBaseUrl = trimTrailingSlash(properties.openaiBaseUrl());
    if (openaiBaseUrl != null && !openaiBaseUrl.isBlank()
        && properties.openaiApiKey() != null && !properties.openaiApiKey().isBlank()) {
      env.put("VIBE_WORK_LLM_GATEWAY_ENABLED", "true");
      env.put("VIBE_WORK_LLM_GATEWAY_BASE_URL", openaiBaseUrl);
      env.put("VIBE_WORK_LLM_GATEWAY_API_KEY", properties.openaiApiKey());
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS", properties.gatewayTimeoutMs());
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_MODELS_JSON", properties.gatewayModelsJson());
    }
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
    String normalized;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      normalized = trimmed;
    } else {
      normalized = "http://" + trimmed;
    }
    return applyPublicEndpointBaseUrl(normalized);
  }

  private String applyPublicEndpointBaseUrl(String endpoint) {
    String publicBaseUrl = trimTrailingSlash(properties.publicEndpointBaseUrl());
    if (publicBaseUrl == null || publicBaseUrl.isBlank()) {
      return endpoint;
    }
    URI endpointUri = URI.create(endpoint);
    String pathAndQuery = pathAndQuery(endpointUri);
    if ("same-origin".equalsIgnoreCase(publicBaseUrl)) {
      return pathAndQuery;
    }
    return publicBaseUrl + ("/".equals(pathAndQuery) ? "" : pathAndQuery);
  }

  private String pathAndQuery(URI uri) {
    String path = uri.getRawPath();
    if (path == null || path.isBlank()) {
      path = "/";
    }
    String query = uri.getRawQuery();
    return query == null || query.isBlank() ? path : path + "?" + query;
  }

  private String trimTrailingSlash(String value) {
    if (value == null || value.isBlank()) {
      return value;
    }
    return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
  }

  private Sandbox connectSandbox(String sandboxId) {
    return Sandbox.connector()
        .connectionConfig(properties.toConnectionConfig())
        .sandboxId(sandboxId)
        .skipHealthCheck(true)
        .connect();
  }
}
