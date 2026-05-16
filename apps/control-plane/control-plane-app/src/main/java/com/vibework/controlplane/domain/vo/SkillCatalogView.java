package com.vibework.controlplane.domain.vo;

import java.util.List;

/**
 * control-plane 提供给 agent-dialog 的 Skill catalog。
 */
public record SkillCatalogView(
    List<SkillCatalogItemView> skills
) {
}
