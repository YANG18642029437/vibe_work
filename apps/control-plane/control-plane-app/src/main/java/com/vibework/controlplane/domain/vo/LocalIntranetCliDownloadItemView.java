package com.vibework.controlplane.domain.vo;

/**
 * 单个平台的 vibe-work CLI 下载项。
 */
public record LocalIntranetCliDownloadItemView(
    String platform,
    String label,
    String fileName,
    String url
) {
}
