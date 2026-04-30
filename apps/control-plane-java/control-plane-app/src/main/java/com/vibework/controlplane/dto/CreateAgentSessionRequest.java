package com.vibework.controlplane.dto;

public record CreateAgentSessionRequest(
    String provider,
    String runnerMode,
    String workspacePath
) {
}
