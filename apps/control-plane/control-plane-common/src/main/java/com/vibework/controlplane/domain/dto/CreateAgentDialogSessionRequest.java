package com.vibework.controlplane.domain.dto;

import com.vibework.controlplane.domain.enums.Provider;

public record CreateAgentDialogSessionRequest(
    String agentDialogBaseUrl,
    String projectId,
    String agentSessionId,
    Provider provider,
    String runnerMode,
    String workspacePath,
    String stateRoot,
    RuntimeDefaults defaults,
    String requestedSessionId,
    String externalSessionId,
    String restorePolicy
) {
  public record RuntimeDefaults(
      String model,
      String permissionMode,
      boolean thinkingEnabled
  ) {
  }
}
