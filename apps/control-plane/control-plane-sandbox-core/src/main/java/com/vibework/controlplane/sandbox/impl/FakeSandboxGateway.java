package com.vibework.controlplane.sandbox.impl;

import com.vibework.controlplane.sandbox.config.SandboxCoreDefaults;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import java.time.Clock;

public class FakeSandboxGateway implements SandboxGateway {
  private final String agentDialogBaseUrl;
  private final Clock clock;
  private final int previewPort;

  public FakeSandboxGateway(String agentDialogBaseUrl, Clock clock, int previewPort) {
    this.agentDialogBaseUrl = agentDialogBaseUrl;
    this.clock = clock;
    this.previewPort = previewPort;
  }

  @Override
  public SandboxInstance create(CreateSandboxRequest request) {
    return new SandboxInstance(
        "fake-sandbox-" + request.projectId(),
        "ready",
        agentDialogBaseUrl,
        request.workspacePath(),
        clock.instant().plus(SandboxCoreDefaults.DEFAULT_SANDBOX_TTL)
    );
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
