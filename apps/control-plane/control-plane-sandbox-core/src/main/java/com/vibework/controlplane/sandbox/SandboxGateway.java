package com.vibework.controlplane.sandbox;

public interface SandboxGateway {
  SandboxInstance create(CreateSandboxRequest request);

  PreviewDescriptor getPreview(PreviewRequest request);
}
