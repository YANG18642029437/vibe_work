package com.vibework.controlplane.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import com.vibework.controlplane.dto.CreateAgentSessionRequest;
import com.vibework.controlplane.dto.SendAgentSessionMessageRequest;
import com.vibework.controlplane.service.AgentSessionService;
import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

class AgentSessionControllerTest {

    @Test
    void createSessionReturnsAgentSessionView() throws Exception {
        AgentSessionService agentSessionService = mock(AgentSessionService.class);
        AgentSessionController controller = new AgentSessionController(agentSessionService);
        AgentSessionEntity session = session("agent_session_1");
        when(agentSessionService.createSession("project_1", new CreateAgentSessionRequest("codex", null, null))).thenReturn(session);

        Map<String, Object> response = controller.createSession("project_1", new CreateAgentSessionRequest("codex", null, null));

        @SuppressWarnings("unchecked")
        Map<String, Object> view = (Map<String, Object>) response.get("agentSession");
        assertEquals("agent_session_1", view.get("agentSessionId"));
        assertEquals("codex", view.get("provider"));
    }

    @Test
    void listSessionsReturnsOrderedViews() {
        AgentSessionService agentSessionService = mock(AgentSessionService.class);
        AgentSessionController controller = new AgentSessionController(agentSessionService);
        when(agentSessionService.listSessionsByProject("project_1")).thenReturn(List.of(session("agent_session_1")));

        Map<String, Object> response = controller.listSessions("project_1");

        assertEquals(1, ((List<?>) response.get("agentSessions")).size());
    }

    @Test
    void sendMessageReturnsAcceptedPayload() throws Exception {
        AgentSessionService agentSessionService = mock(AgentSessionService.class);
        AgentSessionController controller = new AgentSessionController(agentSessionService);
        AgentSessionEntity session = session("agent_session_1");
        when(
            agentSessionService.sendMessage("agent_session_1", new SendAgentSessionMessageRequest("msg_1", "hello"))
        ).thenReturn(new AgentSessionService.SendMessageResult(session, true, "run-msg_1"));

        Map<String, Object> response = controller.sendMessage(
            "agent_session_1",
            new SendAgentSessionMessageRequest("msg_1", "hello")
        );

        assertEquals(true, response.get("accepted"));
        assertEquals("run-msg_1", response.get("runId"));
        assertNotNull(response.get("agentSession"));
    }

    @Test
    void streamEventsReturnsEmitter() throws Exception {
        AgentSessionService agentSessionService = mock(AgentSessionService.class);
        AgentSessionController controller = new AgentSessionController(agentSessionService);
        when(agentSessionService.openEventStream("agent_session_1", 7L)).thenReturn(
            new AgentSessionService.EventStreamHandle(
                session("agent_session_1"),
                new ByteArrayInputStream(
                    (
                        "id: 8\n" +
                        "event: assistant_message\n" +
                        "data: {\"seq\":8}\n\n"
                    ).getBytes()
                )
            )
        );

        SseEmitter emitter = controller.streamEvents("agent_session_1", 7L);

        assertNotNull(emitter);
    }

    private AgentSessionEntity session(String agentSessionId) {
        return AgentSessionEntity.builder()
            .agentSessionId(agentSessionId)
            .projectId("project_1")
            .provider("codex")
            .runnerMode("codex_exec_resume")
            .bridgeSessionId("bridge_1")
            .bridgeBaseUrl("http://127.0.0.1:18787")
            .bridgePort(8787)
            .workspacePath("/workspace")
            .sandboxStatus("local")
            .sessionStatus("ready")
            .lastActiveAt(Instant.parse("2026-04-30T05:00:00Z"))
            .createdAt(Instant.parse("2026-04-30T05:00:00Z"))
            .updatedAt(Instant.parse("2026-04-30T05:00:00Z"))
            .build();
    }
}
