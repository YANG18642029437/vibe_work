package com.vibework.controlplane.opensandbox;

import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import java.time.Clock;

public class KubernetesOpenSandboxGateway extends AbstractOpenSandboxGateway {
  public KubernetesOpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
    super(properties, clock);
  }
}
