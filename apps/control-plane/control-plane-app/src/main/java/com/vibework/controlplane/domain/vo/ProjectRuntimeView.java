package com.vibework.controlplane.domain.vo;

import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;

public record ProjectRuntimeView(
    ProjectView project,
    SandboxView sandbox,
    RuntimeAccessView runtimeAccess,
    RestoreConfigSyncView restoreConfigSync
) {
  public record ProjectView(
      String projectId,
      String name,
      Provider provider,
      String runnerMode,
      String status
  ) {}

  public record SandboxView(
      String opensandboxId,
      String sandboxStatus,
      String workspacePath,
      String persistentStorageKind,
      String persistentStorageKey,
      String agentDialogPublicBaseUrl,
      Instant expiresAt
  ) {}

  public record RuntimeAccessView(String authMode) {}

  public record RestoreConfigSyncView(String status, int failedCount) {}
}
