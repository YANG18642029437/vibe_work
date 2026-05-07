package com.vibework.controlplane.session;

import java.time.Instant;

record SandboxBindingRecord(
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
