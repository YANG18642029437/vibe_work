package com.vibework.controlplane.opensandbox.config;

public record DockerOpenSandboxProperties(OpenSandboxProperties value) {
  public OpenSandboxProperties toOpenSandboxProperties() {
    return value;
  }
}
