package com.vibework.controlplane.sandbox.impl;

import com.vibework.controlplane.sandbox.config.SandboxCoreDefaults;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.domain.vo.SandboxEndpointView;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

public class FakeSandboxGateway implements SandboxGateway {
  private final String agentDialogBaseUrl;
  private final Clock clock;
  private final int previewPort;
  private final ConcurrentMap<String, SandboxInstance> instances = new ConcurrentHashMap<>();

  public FakeSandboxGateway(String agentDialogBaseUrl, Clock clock, int previewPort) {
    this.agentDialogBaseUrl = agentDialogBaseUrl;
    this.clock = clock;
    this.previewPort = previewPort;
  }

  @Override
  public SandboxInstance create(CreateSandboxRequest request) {
    SandboxInstance instance = new SandboxInstance(
        "fake-sandbox-" + request.projectId(),
        "ready",
        agentDialogBaseUrl,
        request.workspacePath(),
        new SandboxPersistentStorage("local_path", request.workspacePath()),
        clock.instant().plus(SandboxCoreDefaults.DEFAULT_SANDBOX_TTL)
    );
    instances.put(instance.sandboxId(), instance);
    return instance;
  }

  @Override
  public SandboxInstance inspect(String sandboxId) {
    SandboxInstance instance = instances.get(sandboxId);
    if (instance != null) {
      return instance;
    }
    return new SandboxInstance(sandboxId, "deleted", agentDialogBaseUrl, null, null, clock.instant());
  }

  @Override
  public SandboxEndpointView resolveEndpoint(String sandboxId, int port) {
    int resolvedPort = port > 0 ? port : previewPort;
    return new SandboxEndpointView(
        resolvedPort,
        agentDialogBaseUrl,
        "fake"
    );
  }

  @Override
  public void renew(String sandboxId, Duration ttl) {
    Duration effectiveTtl = ttl == null || ttl.isNegative() || ttl.isZero()
        ? SandboxCoreDefaults.DEFAULT_SANDBOX_TTL
        : ttl;
    instances.computeIfPresent(sandboxId, (id, current) -> new SandboxInstance(
        current.sandboxId(),
        current.status(),
        current.agentDialogBaseUrl(),
        current.workspacePath(),
        current.persistentStorage(),
        Instant.now(clock).plus(effectiveTtl)
    ));
  }

  @Override
  public void delete(String sandboxId) {
    instances.remove(sandboxId);
  }

  @Override
  public PreviewDescriptor getPreview(PreviewRequest request) {
    int resolvedPort = request.port() > 0 ? request.port() : previewPort;
    if (resolvedPort <= 0) {
      return new PreviewDescriptor(
          "not_configured",
          null,
          null,
          "configured",
          clock.instant(),
          null
      );
    }
    return new PreviewDescriptor(
        "ready",
        resolvedPort,
        "http://127.0.0.1:" + resolvedPort,
        request.port() > 0 && request.port() != previewPort ? "requested" : "configured",
        clock.instant(),
        null
    );
  }
}
