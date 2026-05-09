package com.vibework.controlplane.session.interfaces;

import com.vibework.controlplane.domain.entity.AgentSessionRecord;
import java.util.Optional;

public interface AgentSessionRepository {
  AgentSessionRecord save(AgentSessionRecord session);

  Optional<AgentSessionRecord> findByProjectId(String projectId);
}
