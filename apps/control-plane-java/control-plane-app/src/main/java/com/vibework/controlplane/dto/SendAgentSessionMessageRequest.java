package com.vibework.controlplane.dto;

public record SendAgentSessionMessageRequest(
    String messageId,
    String text
) {
}
