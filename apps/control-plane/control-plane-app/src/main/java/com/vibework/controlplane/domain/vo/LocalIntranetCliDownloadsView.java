package com.vibework.controlplane.domain.vo;

import java.util.List;

/**
 * control-plane 提供给 agent-dialog 的 vibe-work CLI 下载 catalog。
 */
public record LocalIntranetCliDownloadsView(
    String downloadBaseUrl,
    List<LocalIntranetCliDownloadItemView> downloads
) {
}
