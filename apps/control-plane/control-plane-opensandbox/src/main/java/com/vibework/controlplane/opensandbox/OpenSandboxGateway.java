package com.vibework.controlplane.opensandbox;

import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import java.time.Clock;

public class OpenSandboxGateway extends AbstractOpenSandboxGateway {
  public OpenSandboxGateway(OpenSandboxProperties properties, Clock clock) {
    super(properties, clock);
  }
}
