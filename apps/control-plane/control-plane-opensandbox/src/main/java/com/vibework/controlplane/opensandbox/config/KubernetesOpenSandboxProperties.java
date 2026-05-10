package com.vibework.controlplane.opensandbox.config;

public record KubernetesOpenSandboxProperties(OpenSandboxProperties value) {
  public OpenSandboxProperties toOpenSandboxProperties() {
    return value;
  }
}
