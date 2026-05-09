package com.vibework.controlplane.sandbox.config;

import java.time.Duration;

public final class SandboxCoreDefaults {
  public static final Duration DEFAULT_SANDBOX_TTL = Duration.ofHours(1);

  private SandboxCoreDefaults() {
  }
}
