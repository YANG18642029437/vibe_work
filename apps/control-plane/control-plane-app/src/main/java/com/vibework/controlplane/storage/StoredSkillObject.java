package com.vibework.controlplane.storage;

/**
 * 已写入对象存储的 Skill 包对象元数据。
 */
public record StoredSkillObject(
    String provider,
    String bucketName,
    String objectKey,
    String originalFilename,
    String contentType,
    long fileSize,
    String sha256
) {
}
