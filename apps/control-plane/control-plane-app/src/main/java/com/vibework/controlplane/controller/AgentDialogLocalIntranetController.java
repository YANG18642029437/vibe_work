package com.vibework.controlplane.controller;

import com.vibework.controlplane.common.response.ResultData;
import com.vibework.controlplane.config.properties.VibeWorkCliProperties;
import com.vibework.controlplane.domain.vo.LocalIntranetCliDownloadItemView;
import com.vibework.controlplane.domain.vo.LocalIntranetCliDownloadsView;
import com.vibework.controlplane.domain.vo.LocalIntranetConfigView;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * agent-dialog 读取的本机内网平台配置。
 */
@RestController
public class AgentDialogLocalIntranetController {
  private static final List<PlatformFile> PLATFORM_FILES = List.of(
      new PlatformFile("darwin-arm64", "macOS Apple Silicon", "vibe-work-darwin-arm64"),
      new PlatformFile("darwin-amd64", "macOS Intel", "vibe-work-darwin-amd64"),
      new PlatformFile("linux-arm64", "Linux ARM64", "vibe-work-linux-arm64"),
      new PlatformFile("linux-amd64", "Linux x64", "vibe-work-linux-amd64"),
      new PlatformFile("windows-amd64", "Windows x64", "vibe-work-windows-amd64.exe"),
      new PlatformFile("windows-arm64", "Windows ARM64", "vibe-work-windows-arm64.exe")
  );

  private final VibeWorkCliProperties cliProperties;

  public AgentDialogLocalIntranetController(VibeWorkCliProperties cliProperties) {
    this.cliProperties = cliProperties;
  }

  @GetMapping("/agent-dialog/local-intranet/config")
  public ResultData<LocalIntranetConfigView> config() {
    String baseUrl = trimTrailingSlash(cliProperties.getDownloadBaseUrl());
    LocalIntranetCliDownloadsView cliDownloads = baseUrl == null
        ? new LocalIntranetCliDownloadsView(null, List.of())
        : new LocalIntranetCliDownloadsView(baseUrl, PLATFORM_FILES.stream()
            .map(platform -> new LocalIntranetCliDownloadItemView(
                platform.platform(),
                platform.label(),
                platform.fileName(),
                baseUrl + "/" + platform.fileName()
            ))
            .toList());
    return ResultData.success(new LocalIntranetConfigView(cliDownloads));
  }

  private static String trimTrailingSlash(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.replaceAll("/+$", "");
  }

  private record PlatformFile(String platform, String label, String fileName) {
  }
}
