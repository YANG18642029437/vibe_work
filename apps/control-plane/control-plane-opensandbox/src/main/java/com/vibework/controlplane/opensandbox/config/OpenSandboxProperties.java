package com.vibework.controlplane.opensandbox.config;

import com.alibaba.opensandbox.sandbox.config.ConnectionConfig;
import java.net.URI;
import java.time.Duration;
import java.util.Map;

/**
 * OpenSandbox SDK connection and sandbox runtime settings.
 */
public record OpenSandboxProperties(
    String baseUrl,
    String apiKey,
    boolean useServerProxy,
    String publicEndpointBaseUrl,
    String sandboxImage,
    String startupCommand,
    String codexSandboxMode,
    int agentDialogPort,
    long sandboxTimeoutSeconds,
    Map<String, String> resourceLimits,
    String openaiApiKey,
    String openaiBaseUrl,
    boolean workspacePersistenceEnabled,
    String workspaceVolumeName,
    String workspaceVolumeClaimPrefix,
    boolean workspaceVolumeCreateIfNotExists,
    boolean workspaceVolumeDeleteOnSandboxTermination,
    String workspaceVolumeStorageClass,
    String workspaceVolumeStorage,
    String workspaceVolumeAccessModes,
    String gatewayTimeoutMs,
    String gatewayModelsJson,
    String controlPlaneBaseUrl,
    String controlPlaneCallbackUrl,
    String controlPlaneCallbackToken
) {
  public ConnectionConfig toConnectionConfig() {
    URI uri = URI.create(baseUrl);
    if (uri.getHost() == null || uri.getHost().isBlank()) {
      throw new IllegalArgumentException("OPEN_SANDBOX_BASE_URL must include host, current: " + baseUrl);
    }
    String protocol = uri.getScheme() == null || uri.getScheme().isBlank() ? "http" : uri.getScheme();
    String domain = uri.getPort() > 0 ? uri.getHost() + ":" + uri.getPort() : uri.getHost();

    ConnectionConfig.Builder builder = ConnectionConfig.builder()
        .protocol(protocol)
        .domain(domain)
        .useServerProxy(useServerProxy)
        .requestTimeout(Duration.ofSeconds(30));
    if (apiKey != null && !apiKey.isBlank()) {
      builder.apiKey(apiKey);
    }
    return builder.build();
  }
}
