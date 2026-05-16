package com.vibework.controlplane.domain.vo;

import java.time.Instant;

/**
 * Skill 版本展示视图。
 */
public record SkillVersionView(
    Long id,
    String skillCode,
    String versionName,
    String status,
    Long artifactId,
    String sha256,
    Instant publishedAt,
    Instant createdAt
) {
}
