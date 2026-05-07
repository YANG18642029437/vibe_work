package com.vibework.controlplane.sandbox;

import com.vibework.controlplane.common.Provider;

public record CreateSandboxRequest(
    String projectId,
    String agentSessionId,
    Provider provider,
    String runnerMode,
    String workspacePath
) {}
