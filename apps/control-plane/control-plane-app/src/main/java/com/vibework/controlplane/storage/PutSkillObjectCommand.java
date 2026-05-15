package com.vibework.controlplane.storage;

import java.io.InputStream;

/**
 * 上传 Skill 包对象的命令参数。
 */
public record PutSkillObjectCommand(
    String objectKey,
    InputStream inputStream,
    long contentLength,
    String contentType,
    String originalFilename,
    String sha256
) {
}
