package com.vibework.controlplane.session;

import java.util.Optional;

interface AgentSessionRepository {
  AgentSessionRecord save(AgentSessionRecord session);

  Optional<AgentSessionRecord> findByProjectId(String projectId);
}
