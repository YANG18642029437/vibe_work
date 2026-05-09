package com.vibework.controlplane.session.domain.vo;

import java.time.Instant;

public record ProjectPreviewView(
    String projectId,
    String status,
    Integer port,
    String url,
    String source,
    Instant checkedAt,
    String message
) {}
