package com.vibework.controlplane.config.properties;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Skill 包对象存储配置，第一版 provider 固定为阿里云 OSS。
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "vibe-work.skill-storage")
public class SkillStorageProperties {
  /** 存储 provider，第一版只允许 aliyun_oss。 */
  private String provider = "aliyun_oss";
  /** 阿里云 OSS endpoint。 */
  private String aliyunEndpoint;
  /** 阿里云区域，用于排查和后续扩展。 */
  private String aliyunRegion;
  /** 保存 Skill 包的 bucket。 */
  private String bucket;
  /** Skill 包对象 Key 前缀。 */
  private String basePath = "vibe-work/skills";
  /** 阿里云 AccessKey ID，必须由环境变量或 Secret 注入。 */
  private String accessKeyId;
  /** 阿里云 AccessKey Secret，必须由环境变量或 Secret 注入。 */
  private String accessKeySecret;
  /** 单个 Skill zip 包最大字节数，默认 50MiB。 */
  private long maxUploadBytes = 52_428_800L;
}
