package com.vibework.controlplane.storage;

import com.aliyun.oss.OSS;
import com.aliyun.oss.OSSClientBuilder;
import com.aliyun.oss.OSSException;
import com.aliyun.oss.model.OSSObject;
import com.aliyun.oss.model.ObjectMetadata;
import com.aliyun.oss.model.PutObjectRequest;
import com.vibework.controlplane.common.exception.BizException;
import com.vibework.controlplane.config.properties.SkillStorageProperties;

/**
 * 基于阿里云 OSS 的 Skill 包存储实现，调用时才校验凭证配置。
 */
public class AliyunOssSkillObjectStorage implements SkillObjectStorage {
  private static final String PROVIDER = "aliyun_oss";

  private final SkillStorageProperties properties;

  public AliyunOssSkillObjectStorage(SkillStorageProperties properties) {
    this.properties = properties;
  }

  @Override
  public StoredSkillObject put(PutSkillObjectCommand command) {
    validateConfigured();
    ObjectMetadata metadata = new ObjectMetadata();
    metadata.setContentLength(command.contentLength());
    metadata.setContentType(defaultString(command.contentType(), "application/zip"));
    metadata.addUserMetadata("sha256", command.sha256());
    OSS client = client();
    try {
      client.putObject(new PutObjectRequest(properties.getBucket(), normalizeObjectKey(command.objectKey()), command.inputStream(), metadata));
      return new StoredSkillObject(
          PROVIDER,
          properties.getBucket(),
          normalizeObjectKey(command.objectKey()),
          command.originalFilename(),
          metadata.getContentType(),
          command.contentLength(),
          command.sha256()
      );
    } finally {
      client.shutdown();
    }
  }

  @Override
  public SkillObjectStream openStream(String objectKey) {
    validateConfigured();
    OSS client = client();
    try {
      OSSObject object = client.getObject(properties.getBucket(), normalizeObjectKey(objectKey));
      ObjectMetadata metadata = object.getObjectMetadata();
      return new SkillObjectStream(
          new OssInputStream(object.getObjectContent(), client),
          metadata == null ? "application/zip" : defaultString(metadata.getContentType(), "application/zip"),
          metadata == null ? -1 : metadata.getContentLength()
      );
    } catch (RuntimeException error) {
      client.shutdown();
      throw error;
    }
  }

  @Override
  public boolean exists(String objectKey) {
    validateConfigured();
    OSS client = client();
    try {
      return client.doesObjectExist(properties.getBucket(), normalizeObjectKey(objectKey));
    } finally {
      client.shutdown();
    }
  }

  @Override
  public void delete(String objectKey) {
    validateConfigured();
    OSS client = client();
    try {
      client.deleteObject(properties.getBucket(), normalizeObjectKey(objectKey));
    } catch (OSSException error) {
      if (!"NoSuchKey".equals(error.getErrorCode())) {
        throw error;
      }
    } finally {
      client.shutdown();
    }
  }

  private OSS client() {
    return new OSSClientBuilder().build(
        properties.getAliyunEndpoint(),
        properties.getAccessKeyId(),
        properties.getAccessKeySecret()
    );
  }

  private void validateConfigured() {
    if (!PROVIDER.equals(properties.getProvider())) {
      throw new BizException("SKILL_STORAGE_PROVIDER_UNSUPPORTED", "unsupported skill storage provider", 400);
    }
    requireConfigured(properties.getAliyunEndpoint(), "VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT");
    requireConfigured(properties.getBucket(), "VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET");
    requireConfigured(properties.getAccessKeyId(), "VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID");
    requireConfigured(properties.getAccessKeySecret(), "VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET");
  }

  private void requireConfigured(String value, String name) {
    if (value == null || value.isBlank()) {
      throw new BizException("SKILL_STORAGE_NOT_CONFIGURED", name + " is required for skill storage", 400);
    }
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
