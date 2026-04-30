package com.vibework.controlplane.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.dto.CreateAgentSessionRequest;
import com.vibework.controlplane.dto.SendAgentSessionMessageRequest;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.service.AgentSessionService;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.support.AgentBridgeClient;
import com.vibework.controlplane.support.OpenSandboxClient;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AgentSessionServiceImplTest {

    @Test
    void createSessionInLocalModeCreatesBridgeSessionAndPersistsMetadata() throws Exception {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        AgentSessionMapper agentSessionMapper = mock(AgentSessionMapper.class);
        AgentBridgeClient agentBridgeClient = mock(AgentBridgeClient.class);
        OpenSandboxClient openSandboxClient = mock(OpenSandboxClient.class);

        when(projectTaskService.getProject("project_1")).thenReturn(project("project_1"));
        when(
            agentBridgeClient.createSession(
                "http://127.0.0.1:18787",
                new AgentBridgeClient.CreateBridgeSessionInput("codex", "codex_exec_resume", null, null)
            )
        ).thenReturn(new AgentBridgeClient.BridgeSessionView(
            "bridge_1",
            "codex",
            "codex_exec_resume",
            "ready",
            "/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work"
        ));

        AgentSessionService service = new AgentSessionServiceImpl(
            properties(),
            projectTaskService,
            agentSessionMapper,
            agentBridgeClient,
            openSandboxClient
        );

        AgentSessionEntity session = service.createSession("project_1", new CreateAgentSessionRequest("codex", null, null));

        assertEquals("project_1", session.getProjectId());
        assertEquals("codex", session.getProvider());
        assertEquals("codex_exec_resume", session.getRunnerMode());
        assertEquals("bridge_1", session.getBridgeSessionId());
        assertEquals("http://127.0.0.1:18787", session.getBridgeBaseUrl());
        assertEquals("/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work", session.getWorkspacePath());
        assertEquals("local", session.getSandboxStatus());
        assertEquals("ready", session.getSessionStatus());
        assertNotNull(session.getAgentSessionId());
        assertNotNull(session.getLastActiveAt());

        ArgumentCaptor<AgentSessionEntity> captor = ArgumentCaptor.forClass(AgentSessionEntity.class);
        verify(agentSessionMapper).insert(captor.capture());
        assertEquals("bridge_1", captor.getValue().getBridgeSessionId());
        assertEquals("local", captor.getValue().getSandboxStatus());
    }

    @Test
    void sendMessageUpdatesSessionStatusAndLastActiveAt() throws Exception {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        AgentSessionMapper agentSessionMapper = mock(AgentSessionMapper.class);
        AgentBridgeClient agentBridgeClient = mock(AgentBridgeClient.class);
        OpenSandboxClient openSandboxClient = mock(OpenSandboxClient.class);

        AgentSessionEntity existing = AgentSessionEntity.builder()
            .agentSessionId("agent_session_1")
            .projectId("project_1")
            .provider("codex")
            .runnerMode("codex_exec_resume")
            .bridgeSessionId("bridge_1")
            .bridgeBaseUrl("http://127.0.0.1:18787")
            .bridgePort(18787)
            .workspacePath("/workspace")
            .sandboxStatus("local")
            .sessionStatus("ready")
            .lastActiveAt(Instant.parse("2026-04-30T05:00:00Z"))
            .createdAt(Instant.parse("2026-04-30T05:00:00Z"))
            .updatedAt(Instant.parse("2026-04-30T05:00:00Z"))
            .build();
        when(agentSessionMapper.selectById("agent_session_1")).thenReturn(existing);
        when(
            agentBridgeClient.sendMessage(
                "http://127.0.0.1:18787",
                "bridge_1",
                new AgentBridgeClient.SendBridgeMessageInput("msg_1", "hello")
            )
        ).thenReturn(new AgentBridgeClient.SendBridgeMessageResult(true, "run-msg_1"));

        AgentSessionService service = new AgentSessionServiceImpl(
            properties(),
            projectTaskService,
            agentSessionMapper,
            agentBridgeClient,
            openSandboxClient
        );

        AgentSessionService.SendMessageResult result = service.sendMessage(
            "agent_session_1",
            new SendAgentSessionMessageRequest("msg_1", "hello")
        );

        assertEquals("run-msg_1", result.runId());
        assertEquals("running", result.agentSession().getSessionStatus());
        assertNotNull(result.agentSession().getLastActiveAt());

        ArgumentCaptor<AgentSessionEntity> captor = ArgumentCaptor.forClass(AgentSessionEntity.class);
        verify(agentSessionMapper).updateById(captor.capture());
        assertEquals("running", captor.getValue().getSessionStatus());
        assertEquals("agent_session_1", captor.getValue().getAgentSessionId());
    }

    @Test
    void listSessionsByProjectLoadsPersistedRows() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        AgentSessionMapper agentSessionMapper = mock(AgentSessionMapper.class);
        AgentBridgeClient agentBridgeClient = mock(AgentBridgeClient.class);
        OpenSandboxClient openSandboxClient = mock(OpenSandboxClient.class);

        when(projectTaskService.getProject("project_1")).thenReturn(project("project_1"));
        when(agentSessionMapper.selectList(any())).thenReturn(List.of(
            AgentSessionEntity.builder().agentSessionId("agent_session_1").projectId("project_1").build()
        ));

        AgentSessionService service = new AgentSessionServiceImpl(
            properties(),
            projectTaskService,
            agentSessionMapper,
            agentBridgeClient,
            openSandboxClient
        );

        List<AgentSessionEntity> sessions = service.listSessionsByProject("project_1");

        assertEquals(1, sessions.size());
        assertEquals("agent_session_1", sessions.get(0).getAgentSessionId());
    }

    @Test
    void createSessionInOpenSandboxModeUsesSdkReadyBindingWithoutLifecyclePolling() throws Exception {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        AgentSessionMapper agentSessionMapper = mock(AgentSessionMapper.class);
        AgentBridgeClient agentBridgeClient = mock(AgentBridgeClient.class);
        OpenSandboxClient openSandboxClient = mock(OpenSandboxClient.class);

        when(projectTaskService.getProject("project_1")).thenReturn(project("project_1"));
        when(openSandboxClient.createSandbox(any())).thenReturn(new OpenSandboxClient.SandboxInfo(
            "sbx_1",
            new OpenSandboxClient.SandboxStatus("Pending", "CREATING", "sandbox is creating", Instant.parse("2026-04-30T05:00:00Z")),
            java.util.Map.of("projectId", "project_1"),
            Instant.parse("2026-04-30T06:00:00Z"),
            Instant.parse("2026-04-30T05:00:00Z"),
            java.util.List.of("node", "apps/agent-bridge/dist/index.js")
        ));
        when(openSandboxClient.getEndpoint("sbx_1", 8787, true)).thenReturn(new OpenSandboxClient.SandboxEndpoint(
            "127.0.0.1:30123/proxy/8787",
            "http://127.0.0.1:30123/proxy/8787",
            java.util.Map.of("X-Forwarded-Test", "1")
        ));
        when(
            agentBridgeClient.createSession(
                "http://127.0.0.1:30123/proxy/8787",
                new AgentBridgeClient.CreateBridgeSessionInput("codex", "codex_exec_resume", "/workspace", null)
            )
        ).thenReturn(new AgentBridgeClient.BridgeSessionView(
            "bridge_1",
            "codex",
            "codex_exec_resume",
            "ready",
            "/workspace"
        ));

        AgentSessionService service = new AgentSessionServiceImpl(
            opensandboxProperties(),
            projectTaskService,
            agentSessionMapper,
            agentBridgeClient,
            openSandboxClient
        );

        AgentSessionEntity session = service.createSession("project_1", new CreateAgentSessionRequest("codex", null, null));

        assertEquals("sbx_1", session.getSandboxId());
        assertEquals("bridge_1", session.getBridgeSessionId());
        assertEquals("http://127.0.0.1:30123/proxy/8787", session.getBridgeBaseUrl());
        verify(openSandboxClient, never()).getSandbox("sbx_1");
    }

    private VibeWorkProperties properties() {
        VibeWorkProperties properties = new VibeWorkProperties();
        properties.setAgentBridgeBaseUrl("http://127.0.0.1:18787");
        properties.setAgentBridgePort(8787);
        properties.setAgentBridgeWorkspacePath("/workspace");
        properties.setAgentBridgeDefaultProvider("codex");
        properties.setAgentBridgeDefaultRunnerMode("codex_exec_resume");
        properties.setAgentSessionTimeoutMs(15_000);
        return properties;
    }

    private VibeWorkProperties opensandboxProperties() {
        VibeWorkProperties properties = properties();
        properties.setOpenSandboxEnabled(true);
        properties.setOpenSandboxUseServerProxy(true);
        properties.setOpenSandboxImage("vibe-work/agent-bridge:local");
        return properties;
    }

    private ProjectEntity project(String projectId) {
        ProjectEntity project = new ProjectEntity();
        project.setProjectId(projectId);
        project.setName("Demo");
        project.setType("agent");
        project.setPrompt("build");
        project.setCreatedAt(Instant.parse("2026-04-30T05:00:00Z"));
        project.setUpdatedAt(Instant.parse("2026-04-30T05:00:00Z"));
        return project;
    }
}
