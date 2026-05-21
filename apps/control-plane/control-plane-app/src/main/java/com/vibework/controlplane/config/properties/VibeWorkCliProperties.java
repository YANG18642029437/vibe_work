package com.vibework.controlplane.config.properties;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * vibe-work CLI 分发配置。版本路径包含在 downloadBaseUrl 中，平台文件名由 control-plane 固定生成。
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "vibe-work.cli")
public class VibeWorkCliProperties {
  /** CLI 下载目录 URL，通常包含环境和版本路径，例如 https://host/vibe-work-cli/0.1.3。 */
  private String downloadBaseUrl;
}
