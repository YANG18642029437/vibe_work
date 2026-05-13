package com.vibework.controlplane.sandbox.domain.bo;

import java.time.Instant;

public record SandboxInstance(
    String sandboxId,
    String status,
    String agentDialogBaseUrl,
    String workspacePath,
    SandboxPersistentStorage persistentStorage,
    Instant expiresAt
) {}
