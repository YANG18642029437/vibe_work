package com.vibework.controlplane.opensandbox;

import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import java.time.Clock;

/**
 * Backward-compatible facade. Prefer DockerOpenSandboxGateway or KubernetesOpenSandboxGateway.
 */
@Deprecated
public class OpenSandboxGateway extends DockerOpenSandboxGateway {
  public OpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
    super(properties, clock);
  }
}
