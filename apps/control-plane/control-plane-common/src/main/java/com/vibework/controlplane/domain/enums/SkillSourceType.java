package com.vibework.controlplane.domain.enums;

/**
 * Skill 来源类型，第一版只区分官方和社区。
 */
public enum SkillSourceType {
  /** 本项目维护和发布的官方 Skill。 */
  OFFICIAL("official"),
  /** 管理员录入的社区 Skill，第一版仍只作为文档能力使用。 */
  COMMUNITY("community");

  private final String value;

  SkillSourceType(String value) {
    this.value = value;
  }

  public String value() {
    return value;
  }

  public static SkillSourceType fromValue(String value) {
    for (SkillSourceType type : values()) {
      if (type.value.equals(value)) {
        return type;
      }
    }
    throw new IllegalArgumentException("Unsupported skill source type: " + value);
  }
}
