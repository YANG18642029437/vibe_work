package com.vibework.controlplane.sandbox.interfaces;

import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.domain.vo.SandboxEndpointView;
import java.time.Duration;

public interface SandboxGateway {
  SandboxInstance create(CreateSandboxRequest request);

  SandboxInstance inspect(String sandboxId);

  SandboxEndpointView resolveEndpoint(String sandboxId, int port);

  void renew(String sandboxId, Duration ttl);

  void delete(String sandboxId);

  void deletePersistentStorage(SandboxPersistentStorage storage);

  PreviewDescriptor getPreview(PreviewRequest request);
}
