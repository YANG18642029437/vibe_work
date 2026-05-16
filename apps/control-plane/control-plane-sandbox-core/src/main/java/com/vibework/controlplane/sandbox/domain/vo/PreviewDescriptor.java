package com.vibework.controlplane.sandbox.domain.vo;

import java.time.Instant;

public record PreviewDescriptor(
    String status,
    Integer port,
    String url,
    String source,
    Instant checkedAt,
    String message
) {}
