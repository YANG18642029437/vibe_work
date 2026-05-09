package com.vibework.controlplane.domain.entity;

import com.vibework.controlplane.domain.enums.Provider;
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
