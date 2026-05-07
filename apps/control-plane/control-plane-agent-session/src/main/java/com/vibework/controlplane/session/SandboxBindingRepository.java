package com.vibework.controlplane.session;

import java.util.Optional;

interface SandboxBindingRepository {
  SandboxBindingRecord save(SandboxBindingRecord binding);

  Optional<SandboxBindingRecord> findByProjectId(String projectId);
}
