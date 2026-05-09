package com.vibework.controlplane.session.interfaces;

import com.vibework.controlplane.domain.entity.SandboxBindingRecord;
import java.util.Optional;

public interface SandboxBindingRepository {
  SandboxBindingRecord save(SandboxBindingRecord binding);

  Optional<SandboxBindingRecord> findByProjectId(String projectId);
}
