package com.vibework.controlplane.domain.vo;

/**
 * control-plane 提供给 agent-dialog 的本机内网平台配置。
 */
public record LocalIntranetConfigView(
    LocalIntranetCliDownloadsView cliDownloads
) {
}
