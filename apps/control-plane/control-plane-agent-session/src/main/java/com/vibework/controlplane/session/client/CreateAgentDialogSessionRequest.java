package com.vibework.controlplane.session.client;

import com.vibework.controlplane.common.Provider;

public record CreateAgentDialogSessionRequest(
    String agentDialogBaseUrl,
    String projectId,
    String agentSessionId,
    Provider provider,
    String runnerMode,
    String workspacePath
) {}
