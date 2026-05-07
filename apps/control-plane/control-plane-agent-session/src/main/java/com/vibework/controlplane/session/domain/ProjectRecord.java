package com.vibework.controlplane.session.domain;

import com.vibework.controlplane.common.Provider;
import java.time.Instant;

public record ProjectRecord(
    String projectId,
    String name,
    String description,
    Provider provider,
    String runnerMode,
    String workspaceKey,
    String status,
    Instant createdAt,
    Instant updatedAt
) {}
