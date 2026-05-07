package com.vibework.controlplane.session;

import com.vibework.controlplane.common.Provider;
import java.time.Instant;

record ProjectRecord(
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
