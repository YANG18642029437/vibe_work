package com.vibework.controlplane.support;

import com.alibaba.opensandbox.sandbox.Sandbox;
import com.alibaba.opensandbox.sandbox.SandboxManager;
import com.alibaba.opensandbox.sandbox.config.ConnectionConfig;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxApiException;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxException;
import com.alibaba.opensandbox.sandbox.domain.exceptions.SandboxReadyTimeoutException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.exception.AppException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class OpenSandboxClient {

    private final VibeWorkProperties properties;
    @SuppressWarnings("unused")
    private final ObjectMapper objectMapper;

    public SandboxInfo createSandbox(CreateSandboxInput input) throws Exception {
        try (
            Sandbox sandbox = Sandbox.builder()
                .connectionConfig(connectionConfig(properties.isOpenSandboxUseServerProxy()))
                .image(input.imageUri())
                .entrypoint(input.entrypoint())
                .env(input.env())
                .metadata(input.metadata())
                .resource(input.resourceLimits())
                .timeout(Duration.ofSeconds(Math.max(60, input.timeoutSeconds())))
                .readyTimeout(Duration.ofMillis(Math.max(1_000, properties.getSandboxReadyTimeoutMs())))
                .healthCheckPollingInterval(Duration.ofMillis(Math.max(100, properties.getSandboxPollIntervalMs())))
                .healthCheck(value -> isBridgeHealthy(value, properties.getAgentBridgePort()))
                .build()
        ) {
            return toSandboxInfo(sandbox.getInfo());
        } catch (SandboxReadyTimeoutException exception) {
            throw new AppException(
                "OPEN_SANDBOX_TIMEOUT",
                messageOf(exception, "sandbox did not become ready before timeout"),
                504
            );
        } catch (SandboxApiException exception) {
            throw mapApiException(exception);
        } catch (SandboxException exception) {
            throw new AppException("OPEN_SANDBOX_ERROR", messageOf(exception, "opensandbox create sandbox failed"), 502);
        }
    }

    public SandboxInfo getSandbox(String sandboxId) throws Exception {
        try (SandboxManager manager = SandboxManager.builder().connectionConfig(connectionConfig(false)).build()) {
            return toSandboxInfo(manager.getSandboxInfo(sandboxId));
        } catch (SandboxApiException exception) {
            throw mapApiException(exception);
        } catch (SandboxException exception) {
            throw new AppException("OPEN_SANDBOX_ERROR", messageOf(exception, "opensandbox get sandbox failed"), 502);
        }
    }

    public SandboxEndpoint getEndpoint(String sandboxId, int port, boolean useServerProxy) throws Exception {
        try (
            Sandbox sandbox = Sandbox.connector()
                .sandboxId(sandboxId)
                .connectionConfig(connectionConfig(useServerProxy))
                .skipHealthCheck(true)
                .connect()
        ) {
            return toSandboxEndpoint(sandbox.getEndpoint(port));
        } catch (SandboxApiException exception) {
            throw mapApiException(exception);
        } catch (SandboxException exception) {
            throw new AppException("OPEN_SANDBOX_ERROR", messageOf(exception, "opensandbox get endpoint failed"), 502);
        }
    }

    private ConnectionConfig connectionConfig(boolean useServerProxy) {
        ConnectionConfig.Builder builder = ConnectionConfig.builder()
            .domain(normalizeBaseUrl())
            .requestTimeout(Duration.ofMillis(Math.max(1_000, properties.getAgentSessionTimeoutMs())))
            .useServerProxy(useServerProxy);
        if (properties.getOpenSandboxApiKey() != null && !properties.getOpenSandboxApiKey().isBlank()) {
            builder.apiKey(properties.getOpenSandboxApiKey().trim());
        }
        return builder.build();
    }

    private boolean isBridgeHealthy(Sandbox sandbox, int bridgePort) {
        try {
            SandboxEndpoint endpoint = toSandboxEndpoint(sandbox.getEndpoint(bridgePort));
            if (endpoint.url() == null || endpoint.url().isBlank()) {
                return false;
            }
            HttpClientSupport.HttpResponsePayload response = HttpClientSupport.get(
                endpoint.url().endsWith("/") ? endpoint.url() + "healthz" : endpoint.url() + "/healthz",
                Duration.ofSeconds(2),
                endpoint.headers()
            );
            return response.statusCode() >= 200 && response.statusCode() < 300;
        } catch (Exception exception) {
            return false;
        }
    }

    private AppException mapApiException(SandboxApiException exception) {
        int statusCode = exception.getStatusCode() == null ? 502 : exception.getStatusCode();
        if (statusCode == 404) {
            return new AppException(
                "OPEN_SANDBOX_NOT_FOUND",
                messageOf(exception, "opensandbox resource does not exist"),
                404
            );
        }
        return new AppException("OPEN_SANDBOX_ERROR", messageOf(exception, "opensandbox request failed"), 502);
    }

    private SandboxInfo toSandboxInfo(com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxInfo sandboxInfo) {
        return new SandboxInfo(
            sandboxInfo.getId(),
            toSandboxStatus(sandboxInfo.getStatus()),
            sandboxInfo.getMetadata() == null ? Map.of() : Map.copyOf(sandboxInfo.getMetadata()),
            toInstant(sandboxInfo.getExpiresAt()),
            toInstant(sandboxInfo.getCreatedAt()),
            sandboxInfo.getEntrypoint() == null ? List.of() : List.copyOf(sandboxInfo.getEntrypoint())
        );
    }

    private SandboxStatus toSandboxStatus(com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxStatus status) {
        if (status == null) {
            return new SandboxStatus(null, null, null, null);
        }
        return new SandboxStatus(
            status.getState(),
            status.getReason(),
            status.getMessage(),
            toInstant(status.getLastTransitionAt())
        );
    }

    private SandboxEndpoint toSandboxEndpoint(com.alibaba.opensandbox.sandbox.domain.models.sandboxes.SandboxEndpoint endpoint) {
        String resolvedEndpoint = endpoint == null ? null : endpoint.getEndpoint();
        Map<String, String> headers = endpoint == null || endpoint.getHeaders() == null
            ? Map.of()
            : new LinkedHashMap<>(endpoint.getHeaders());
        return new SandboxEndpoint(resolvedEndpoint, toAbsoluteHttpUrl(resolvedEndpoint), headers);
    }

    private String toAbsoluteHttpUrl(String endpoint) {
        if (endpoint == null || endpoint.isBlank()) {
            return null;
        }
        String value = endpoint.trim();
        if (value.startsWith("http://") || value.startsWith("https://")) {
            return value;
        }
        return "http://" + value;
    }

    private Instant toInstant(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }

    private String messageOf(Throwable throwable, String fallback) {
        if (throwable == null) {
            return fallback;
        }
        String message = throwable.getMessage();
        return message == null || message.isBlank() ? fallback : message;
    }

    private String normalizeBaseUrl() {
        String value = properties.getOpenSandboxBaseUrl() == null || properties.getOpenSandboxBaseUrl().isBlank()
            ? "http://127.0.0.1:8080"
            : properties.getOpenSandboxBaseUrl().trim();
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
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
