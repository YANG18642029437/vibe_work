package com.vibework.controlplane.sandbox.domain;

import java.time.Instant;

public record SandboxInstance(
    String sandboxId,
    String status,
    String agentDialogBaseUrl,
    String workspacePath,
    Instant expiresAt
) {}
