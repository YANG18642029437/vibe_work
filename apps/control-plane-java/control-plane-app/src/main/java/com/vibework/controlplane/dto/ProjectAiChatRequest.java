package com.vibework.controlplane.dto;

public record ProjectAiChatRequest(
    String prompt,
    String mode,
    String sandboxId,
    String image,
    Integer ttlSeconds,
    Integer timeoutMs
) {
}
