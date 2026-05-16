package com.vibework.controlplane.domain.dto;

/**
 * 更新 Skill 主数据请求，空字段表示保持原值。
 */
public record UpdateSkillRequest(
    String displayName,
    String description,
    String sourceType,
    String categoryCode,
    String status
) {
}
