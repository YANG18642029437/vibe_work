package com.vibework.controlplane.sandbox;

import java.time.Clock;
import java.time.Duration;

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
        clock.instant().plus(Duration.ofHours(1))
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
