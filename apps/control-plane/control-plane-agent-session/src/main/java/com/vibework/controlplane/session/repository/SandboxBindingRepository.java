package com.vibework.controlplane.session.repository;

import com.vibework.controlplane.session.domain.SandboxBindingRecord;
import java.util.Optional;

public interface SandboxBindingRepository {
  SandboxBindingRecord save(SandboxBindingRecord binding);

  Optional<SandboxBindingRecord> findByProjectId(String projectId);
}
