package com.vibework.controlplane.domain.vo;

import java.time.Instant;

public record GitRemoteConfigView(
    String remoteUrl,
    String remoteName,
    String credentialType,
    boolean credentialConfigured,
    String usernameHint,
    String secretHint,
    Instant configuredAt
) {
}
