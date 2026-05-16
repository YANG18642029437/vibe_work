package com.vibework.controlplane.domain.enums;

import com.baomidou.mybatisplus.annotation.EnumValue;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Locale;

public enum Provider {
  CODEX("codex", "codex_app_server"),
  CLAUDE("claude", "claude_sdk");

  @EnumValue
  private final String wireValue;
  private final String defaultRunnerMode;

  Provider(String wireValue, String defaultRunnerMode) {
    this.wireValue = wireValue;
    this.defaultRunnerMode = defaultRunnerMode;
  }

  public String wireValue() {
    return wireValue;
  }

  @JsonValue
  public String jsonValue() {
    return wireValue;
  }

  public String defaultRunnerMode() {
    return defaultRunnerMode;
  }

  public static Provider fromWireValue(String value) {
    String normalized = value == null ? "" : value.toLowerCase(Locale.ROOT);
    for (Provider provider : values()) {
      if (provider.wireValue.equals(normalized)) {
        return provider;
      }
    }
    throw new IllegalArgumentException("UNSUPPORTED_PROVIDER");
  }
}
