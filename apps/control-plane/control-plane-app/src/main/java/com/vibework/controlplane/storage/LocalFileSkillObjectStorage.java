package com.vibework.controlplane.storage;

import com.vibework.controlplane.config.properties.SkillStorageProperties;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/**
 * 本地 fake 模式使用的 Skill 包存储，方便无 OSS 凭证时完整验证 Skill Center 链路。
 */
public class LocalFileSkillObjectStorage implements SkillObjectStorage {
  private static final String PROVIDER = "local_file";
  private static final String BUCKET_NAME = "local-dev";

  private final SkillStorageProperties properties;

  public LocalFileSkillObjectStorage(SkillStorageProperties properties) {
    this.properties = properties;
  }

  @Override
  public StoredSkillObject put(PutSkillObjectCommand command) {
    Path target = resolveObjectPath(command.objectKey());
    try {
      Files.createDirectories(target.getParent());
      Files.copy(command.inputStream(), target, StandardCopyOption.REPLACE_EXISTING);
      return new StoredSkillObject(
          PROVIDER,
          BUCKET_NAME,
          normalizeObjectKey(command.objectKey()),
          defaultString(command.originalFilename(), target.getFileName().toString()),
          defaultString(command.contentType(), "application/zip"),
          command.contentLength(),
          command.sha256()
      );
    } catch (IOException error) {
      throw new IllegalStateException("failed to store skill package locally", error);
    }
  }

  @Override
  public SkillObjectStream openStream(String objectKey) {
    Path path = resolveObjectPath(objectKey);
    try {
      InputStream inputStream = Files.newInputStream(path);
      return new SkillObjectStream(inputStream, "application/zip", Files.size(path));
    } catch (IOException error) {
      throw new IllegalStateException("failed to open local skill package", error);
    }
  }

  @Override
  public boolean exists(String objectKey) {
    return Files.exists(resolveObjectPath(objectKey));
  }

  @Override
  public void delete(String objectKey) {
    try {
      Files.deleteIfExists(resolveObjectPath(objectKey));
    } catch (IOException error) {
      throw new IllegalStateException("failed to delete local skill package", error);
    }
  }

  private Path resolveObjectPath(String objectKey) {
    Path root = Path.of(defaultString(properties.getLocalRoot(), "/tmp/vibe-work-skill-storage")).toAbsolutePath().normalize();
    Path target = root.resolve(normalizeObjectKey(objectKey)).normalize();
    if (!target.startsWith(root)) {
      throw new IllegalArgumentException("invalid skill object key");
    }
    return target;
  }

  private String normalizeObjectKey(String objectKey) {
    if (objectKey == null || objectKey.isBlank() || objectKey.startsWith("/") || objectKey.contains("..")) {
      throw new IllegalArgumentException("invalid skill object key");
    }
    String basePath = defaultString(properties.getBasePath(), "vibe-work/skills").replaceAll("^/+|/+$", "");
    return objectKey.startsWith(basePath + "/") ? objectKey : basePath + "/" + objectKey;
  }

  private static String defaultString(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }
}
