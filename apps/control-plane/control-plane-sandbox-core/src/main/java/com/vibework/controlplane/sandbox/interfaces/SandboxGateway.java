package com.vibework.controlplane.sandbox.interfaces;

import com.vibework.controlplane.sandbox.domain.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.PreviewDescriptor;
import com.vibework.controlplane.sandbox.domain.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.SandboxInstance;

public interface SandboxGateway {
  SandboxInstance create(CreateSandboxRequest request);

  PreviewDescriptor getPreview(PreviewRequest request);
}
