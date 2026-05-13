package com.vibework.controlplane.domain.vo;

import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;

public record ProjectSessionView(
    ProjectView project,
    SessionView session,
    SandboxView sandbox,
    RuntimeDefaultsView runtimeDefaults,
    CapabilitiesView capabilities,
    RuntimeAccessView runtimeAccess,
    BrowserLeaseView browserLease
) {
  public record ProjectView(
      String projectId,
      String name,
      Provider provider,
      String runnerMode,
      String status
  ) {}

  public record SessionView(
      String agentSessionId,
      String agentDialogSessionId,
      Provider provider,
      String runnerMode,
      String sessionStatus,
      String externalSessionId,
      Instant lastActiveAt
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

  public record RuntimeDefaultsView(
      String model,
      String permissionMode,
      boolean thinkingEnabled
  ) {}

  public record CapabilitiesView(
      boolean supportsInterrupt,
      boolean supportsApproval,
      boolean supportsReasoning,
      boolean supportsAttachments,
      boolean supportsSlashTools
  ) {}

  public record RuntimeAccessView(String authMode) {}

  public record BrowserLeaseView(String browserClientId, boolean replacedPrevious) {}
}
