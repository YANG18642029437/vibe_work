package com.vibework.controlplane.dto;

public record RunTaskCommandRequest(
    String sandboxId,
    String command,
    String image,
    Integer ttlSeconds,
    Integer timeoutMs
) {
}
