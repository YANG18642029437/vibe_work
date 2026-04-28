package com.vibework.controlplane.dto;

public record UpdateTaskRequest(
    String status,
    String planPath,
    String summaryPath,
    String sandboxId,
    String verificationStatus,
    String commitHash
) {
}
