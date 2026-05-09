package com.vibework.controlplane.sandbox.domain.dto;

import com.vibework.controlplane.domain.enums.Provider;

public record CreateSandboxRequest(
    String projectId,
    String agentSessionId,
    Provider provider,
    String runnerMode,
    String workspacePath
) {}
