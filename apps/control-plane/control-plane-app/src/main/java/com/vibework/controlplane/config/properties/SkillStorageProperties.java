package com.vibework.controlplane.config.properties;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Skill 包对象存储配置，本地 fake 模式可用文件存储，sandbox/准生产推荐 OSS。
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "vibe-work.skill-storage")
public class SkillStorageProperties {
  /** 存储 provider：aliyun_oss 或 local_file。 */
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
  /** 本地 fake 模式保存 Skill 包的根目录。 */
  private String localRoot = "/tmp/vibe-work-skill-storage";
}
