package com.vibework.controlplane.dto;

public record CreateSandboxRequest(String image, Integer ttlSeconds) {
}
