package com.vibework.controlplane.session;

import com.vibework.controlplane.common.Provider;
import java.time.Instant;

record AgentSessionRecord(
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
  AgentSessionRecord withBrowser(String browserClientId, Instant now) {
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

  AgentSessionRecord ready(String nextAgentDialogSessionId, String nextExternalSessionId, Instant now) {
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
