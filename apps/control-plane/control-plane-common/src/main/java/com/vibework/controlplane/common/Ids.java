package com.vibework.controlplane.common;

import java.util.UUID;

public final class Ids {
  private Ids() {}

  public static String newId(String prefix) {
    String value = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    return prefix + "_" + value;
  }
}
