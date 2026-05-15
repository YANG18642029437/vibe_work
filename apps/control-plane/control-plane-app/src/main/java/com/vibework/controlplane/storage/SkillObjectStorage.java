package com.vibework.controlplane.storage;

/**
 * Skill 包对象存储抽象，避免业务层直接依赖具体云厂商 SDK。
 */
public interface SkillObjectStorage {
  StoredSkillObject put(PutSkillObjectCommand command);

  SkillObjectStream openStream(String objectKey);

  boolean exists(String objectKey);

  void delete(String objectKey);
}
