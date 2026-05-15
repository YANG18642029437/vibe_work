package com.vibework.controlplane.domain.vo;

/**
 * agent-dialog 安装 Skill 前解析到的目标包信息。
 */
public record SkillResolveView(
    String skillCode,
    String displayName,
    String description,
    String sourceType,
    SkillCategoryView category,
    String versionName,
    Long artifactId,
    String sha256,
    String downloadUrl
) {
}
