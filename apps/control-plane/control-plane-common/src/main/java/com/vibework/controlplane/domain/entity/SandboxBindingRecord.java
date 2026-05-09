package com.vibework.controlplane.domain.entity;

import java.time.Instant;

public record SandboxBindingRecord(
    String bindingId,
    String projectId,
    String agentSessionId,
    String opensandboxId,
    String agentDialogBaseUrl,
    String workspacePath,
    String sandboxStatus,
    Instant expiresAt,
    String lastError,
    Instant createdAt,
    Instant updatedAt
) {}
