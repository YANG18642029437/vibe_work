package com.vibework.controlplane.sandbox.domain.enums;

import java.util.Locale;

public enum SandboxMode {
  FAKE_SANDBOX("fakeSandbox"),
  OPEN_SANDBOX("openSandbox");

  private final String wireValue;

  SandboxMode(String wireValue) {
    this.wireValue = wireValue;
  }

  public String wireValue() {
    return wireValue;
  }

  public static SandboxMode fromWireValue(String value) {
    if (value == null || value.isBlank()) {
      throw new IllegalArgumentException("UNSUPPORTED_SANDBOX_MODE");
    }
    String normalized = value.trim().toLowerCase(Locale.ROOT);
    if ("dockeropensandbox".equals(normalized) || "kubernetesopensandbox".equals(normalized)) {
      return OPEN_SANDBOX;
    }
    for (SandboxMode mode : values()) {
      if (mode.wireValue.toLowerCase(Locale.ROOT).equals(normalized)) {
        return mode;
      }
    }
    throw new IllegalArgumentException("UNSUPPORTED_SANDBOX_MODE:" + value);
  }
}
