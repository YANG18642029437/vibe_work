package com.vibework.controlplane.domain.vo;

import java.time.Instant;

/**
 * agent-dialog 可消费的 Skill catalog 条目。
 */
public record SkillCatalogItemView(
    String skillCode,
    String displayName,
    String description,
    String sourceType,
    SkillCategoryView category,
    String latestVersionName,
    Long artifactId,
    String sha256,
    Instant updatedAt
) {
}
