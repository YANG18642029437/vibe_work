package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import com.vibework.controlplane.dto.CreateAgentSessionRequest;
import com.vibework.controlplane.dto.SendAgentSessionMessageRequest;
import java.io.InputStream;
import java.util.List;

public interface AgentSessionService {

    AgentSessionEntity createSession(String projectId, CreateAgentSessionRequest request) throws Exception;

    List<AgentSessionEntity> listSessionsByProject(String projectId);

    AgentSessionEntity getSession(String agentSessionId);

    SendMessageResult sendMessage(String agentSessionId, SendAgentSessionMessageRequest request) throws Exception;

    EventStreamHandle openEventStream(String agentSessionId, Long afterSeq) throws Exception;

    record SendMessageResult(
        AgentSessionEntity agentSession,
        boolean accepted,
        String runId
    ) {
    }

    record EventStreamHandle(
        AgentSessionEntity agentSession,
        InputStream inputStream
    ) implements AutoCloseable {

        @Override
        public void close() throws Exception {
            if (inputStream != null) {
                inputStream.close();
            }
        }
    }
}
