package com.vibework.controlplane.session.service.impl;

import com.vibework.controlplane.domain.entity.AgentSessionRecord;
import com.vibework.controlplane.session.interfaces.AgentSessionRepository;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

public class InMemoryAgentSessionRepository implements AgentSessionRepository {
  private final Map<String, AgentSessionRecord> sessionsByProject = new ConcurrentHashMap<>();

  @Override
  public AgentSessionRecord save(AgentSessionRecord session) {
    sessionsByProject.put(session.projectId(), session);
    return session;
  }

  @Override
  public Optional<AgentSessionRecord> findByProjectId(String projectId) {
    return Optional.ofNullable(sessionsByProject.get(projectId));
  }
}
