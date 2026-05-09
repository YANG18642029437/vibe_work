package com.vibework.controlplane.sandbox.interfaces;

import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;

public interface SandboxGateway {
  SandboxInstance create(CreateSandboxRequest request);

  PreviewDescriptor getPreview(PreviewRequest request);
}
