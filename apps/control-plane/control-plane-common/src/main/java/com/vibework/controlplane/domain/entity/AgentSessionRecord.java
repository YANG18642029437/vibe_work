package com.vibework.controlplane.domain.entity;

import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;

public record AgentSessionRecord(
    String agentSessionId,
    String projectId,
    Provider provider,
    String runnerMode,
    String agentDialogSessionId,
    String externalSessionId,
    String sessionStatus,
    String lastError,
    Instant lastActiveAt,
    String activeBrowserClientId,
    Instant browserConnectedAt,
    Instant createdAt,
    Instant updatedAt
) {
  public AgentSessionRecord withBrowser(String browserClientId, Instant now) {
    return new AgentSessionRecord(
        agentSessionId,
        projectId,
        provider,
        runnerMode,
        agentDialogSessionId,
        externalSessionId,
        sessionStatus,
        lastError,
        lastActiveAt,
        browserClientId,
        now,
        createdAt,
        now
    );
  }

  public AgentSessionRecord ready(String nextAgentDialogSessionId, String nextExternalSessionId, Instant now) {
    return new AgentSessionRecord(
        agentSessionId,
        projectId,
        provider,
        runnerMode,
        nextAgentDialogSessionId,
        nextExternalSessionId,
        "ready",
        null,
        now,
        activeBrowserClientId,
        browserConnectedAt,
        createdAt,
        now
    );
  }
}
