package com.vibework.controlplane.sandbox.domain.vo;

public record SandboxEndpointView(
    int port,
    String endpoint,
    String source
) {}
