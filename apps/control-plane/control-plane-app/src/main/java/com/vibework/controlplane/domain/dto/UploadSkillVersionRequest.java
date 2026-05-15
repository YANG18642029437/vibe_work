package com.vibework.controlplane.domain.dto;

/**
 * Skill 版本上传元数据，zip 文件通过 multipart file 传输。
 */
public record UploadSkillVersionRequest(
    String versionName,
    String changeLog,
    String createdBy,
    Boolean upsertDraft
) {
}
