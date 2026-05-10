package com.vibework.controlplane.opensandbox;

import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import java.time.Clock;

public class DockerOpenSandboxGateway extends AbstractOpenSandboxGateway {
  public DockerOpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
    super(properties, clock);
  }
}
