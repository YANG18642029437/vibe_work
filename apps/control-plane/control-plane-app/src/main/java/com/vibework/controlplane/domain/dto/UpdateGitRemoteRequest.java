package com.vibework.controlplane.domain.dto;

public record UpdateGitRemoteRequest(
    String remoteUrl,
    String remoteName,
    String credentialType,
    String username,
    String credentialSecret
) {
}
