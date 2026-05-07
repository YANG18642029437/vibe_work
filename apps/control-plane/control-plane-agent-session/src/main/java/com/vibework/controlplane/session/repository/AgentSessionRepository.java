package com.vibework.controlplane.session.repository;

import com.vibework.controlplane.session.domain.AgentSessionRecord;
import java.util.Optional;

public interface AgentSessionRepository {
  AgentSessionRecord save(AgentSessionRecord session);

  Optional<AgentSessionRecord> findByProjectId(String projectId);
}
