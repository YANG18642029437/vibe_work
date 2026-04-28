package com.vibework.controlplane.dto;

public record RunTaskWithAiRequest(
    String prompt,
    String sandboxId,
    String image,
    Integer ttlSeconds,
    Integer timeoutMs
) {
}
