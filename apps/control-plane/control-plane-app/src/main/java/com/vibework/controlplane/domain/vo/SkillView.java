package com.vibework.controlplane.domain.vo;

import java.time.Instant;

/**
 * Skill 管理端展示视图。
 */
public record SkillView(
    Long id,
    String skillCode,
    String displayName,
    String description,
    String sourceType,
    SkillCategoryView category,
    String status,
    String latestVersionName,
    Instant createdAt,
    Instant updatedAt
) {
}
