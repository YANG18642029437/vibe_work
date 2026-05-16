package com.vibework.controlplane.domain.vo;

import java.util.List;

/**
 * Skill 管理端列表视图。
 */
public record SkillListView(
    List<SkillView> skills
) {
}
