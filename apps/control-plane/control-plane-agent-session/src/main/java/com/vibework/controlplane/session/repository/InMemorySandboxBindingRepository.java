package com.vibework.controlplane.session.repository;

import com.vibework.controlplane.session.domain.SandboxBindingRecord;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

public class InMemorySandboxBindingRepository implements SandboxBindingRepository {
  private final Map<String, SandboxBindingRecord> bindingsByProject = new ConcurrentHashMap<>();

  @Override
  public SandboxBindingRecord save(SandboxBindingRecord binding) {
    bindingsByProject.put(binding.projectId(), binding);
    return binding;
  }

  @Override
  public Optional<SandboxBindingRecord> findByProjectId(String projectId) {
    return Optional.ofNullable(bindingsByProject.get(projectId));
  }
}
