package com.vibework.controlplane.session.service.impl;

import com.vibework.controlplane.domain.entity.SandboxBindingRecord;
import com.vibework.controlplane.session.interfaces.SandboxBindingRepository;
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
