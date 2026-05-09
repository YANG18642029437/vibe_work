package com.vibework.controlplane.session.domain.vo;

import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;

public record ProjectCardView(
    String projectId,
    String name,
    String description,
    Provider provider,
    String runnerMode,
    String projectStatus,
    String sandboxStatus,
    String lastError,
    Instant lastEditedAt
) {}
