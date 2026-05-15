package com.vibework.controlplane.domain.dto;

/**
 * 创建 Skill 主数据请求。
 */
public record CreateSkillRequest(
    String skillCode,
    String displayName,
    String description,
    String sourceType,
    String categoryCode
) {
}
