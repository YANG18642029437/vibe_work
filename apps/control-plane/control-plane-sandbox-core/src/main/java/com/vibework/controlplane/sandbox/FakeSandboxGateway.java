package com.vibework.controlplane.sandbox;

import java.time.Clock;
import java.time.Duration;

public class FakeSandboxGateway implements SandboxGateway {
  private final String agentDialogBaseUrl;
  private final Clock clock;

  public FakeSandboxGateway(String agentDialogBaseUrl, Clock clock) {
    this.agentDialogBaseUrl = agentDialogBaseUrl;
    this.clock = clock;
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
}
