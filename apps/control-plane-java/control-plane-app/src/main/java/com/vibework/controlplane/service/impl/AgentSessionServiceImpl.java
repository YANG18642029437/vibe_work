package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import com.vibework.controlplane.dto.CreateAgentSessionRequest;
import com.vibework.controlplane.dto.SendAgentSessionMessageRequest;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.service.AgentSessionService;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.support.AgentBridgeClient;
import com.vibework.controlplane.support.IdGenerator;
import com.vibework.controlplane.support.OpenSandboxClient;
import java.net.URI;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class AgentSessionServiceImpl implements AgentSessionService {

    private static final Set<String> PROVIDERS = Set.of("codex", "claude");
    private static final Set<String> SESSION_STATUSES = Set.of("starting", "ready", "running", "disconnected", "failed", "terminated");
    private static final Set<String> SANDBOX_STATUSES = Set.of("local", "creating", "ready", "expired", "deleted", "failed");

    private final VibeWorkProperties properties;
    private final ProjectTaskService projectTaskService;
    private final AgentSessionMapper agentSessionMapper;
    private final AgentBridgeClient agentBridgeClient;
    private final OpenSandboxClient openSandboxClient;

    @Override
    public AgentSessionEntity createSession(String projectId, CreateAgentSessionRequest request) throws Exception {
        projectTaskService.getProject(projectId);
        String provider = resolveProvider(request == null ? null : request.provider());
        String runnerMode = resolveRunnerMode(provider, request == null ? null : request.runnerMode());
        String requestedWorkspacePath = optionalWorkspacePath(request == null ? null : request.workspacePath());
        Instant now = Instant.now();

        BridgeBinding binding = properties.isOpenSandboxEnabled()
            ? createOpenSandboxBinding(projectId, provider, runnerMode, resolveOpenSandboxWorkspacePath(requestedWorkspacePath))
            : createLocalBinding(provider, runnerMode, requestedWorkspacePath);

        AgentSessionEntity entity = AgentSessionEntity.builder()
            .agentSessionId(IdGenerator.nextId("agent_session"))
            .projectId(projectId)
            .provider(provider)
            .runnerMode(runnerMode)
            .sandboxId(binding.sandboxId())
            .bridgeSessionId(binding.bridgeSessionId())
            .bridgeBaseUrl(binding.bridgeBaseUrl())
            .bridgePort(binding.bridgePort())
            .workspacePath(binding.workspacePath())
            .externalSessionId(null)
            .sandboxStatus(binding.sandboxStatus())
            .sessionStatus(binding.sessionStatus())
            .expiresAt(binding.expiresAt())
            .lastActiveAt(now)
            .envFingerprint(binding.envFingerprint())
            .createdAt(now)
            .updatedAt(now)
            .build();
        agentSessionMapper.insert(entity);
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AgentSessionEntity> listSessionsByProject(String projectId) {
        projectTaskService.getProject(projectId);
        return agentSessionMapper.selectList(new LambdaQueryWrapper<AgentSessionEntity>()
            .eq(AgentSessionEntity::getProjectId, projectId)
            .orderByDesc(AgentSessionEntity::getCreatedAt));
    }

    @Override
    @Transactional(readOnly = true)
    public AgentSessionEntity getSession(String agentSessionId) {
        AgentSessionEntity session = agentSessionMapper.selectById(agentSessionId);
        if (session == null) {
            throw new AppException("AGENT_SESSION_NOT_FOUND", "agent session " + agentSessionId + " does not exist", 404);
        }
        return session;
    }

    @Override
    public SendMessageResult sendMessage(String agentSessionId, SendAgentSessionMessageRequest request) throws Exception {
        if (request == null || request.text() == null || request.text().isBlank()) {
            throw new AppException("INVALID_REQUEST", "text is required", 400);
        }
        AgentSessionEntity session = getSession(agentSessionId);
        AgentBridgeClient.SendBridgeMessageResult bridgeResult = agentBridgeClient.sendMessage(
            session.getBridgeBaseUrl(),
            session.getBridgeSessionId(),
            new AgentBridgeClient.SendBridgeMessageInput(request.messageId(), request.text().trim())
        );

        if (bridgeResult.accepted()) {
            session.setSessionStatus("running");
        }
        touchSession(session);
        agentSessionMapper.updateById(session);
        return new SendMessageResult(session, bridgeResult.accepted(), bridgeResult.runId());
    }

    @Override
    public EventStreamHandle openEventStream(String agentSessionId, Long afterSeq) throws Exception {
        AgentSessionEntity session = getSession(agentSessionId);
        touchSession(session);
        agentSessionMapper.updateById(session);
        return new EventStreamHandle(
            session,
            agentBridgeClient.openEventStream(session.getBridgeBaseUrl(), session.getBridgeSessionId(), afterSeq)
        );
    }

    private BridgeBinding createLocalBinding(String provider, String runnerMode, String workspacePath) throws Exception {
        String bridgeBaseUrl = normalizeBaseUrl(properties.getAgentBridgeBaseUrl());
        AgentBridgeClient.BridgeSessionView bridgeSession = agentBridgeClient.createSession(
            bridgeBaseUrl,
            new AgentBridgeClient.CreateBridgeSessionInput(provider, runnerMode, workspacePath, null)
        );
        return new BridgeBinding(
            null,
            bridgeBaseUrl,
            resolvePort(bridgeBaseUrl, properties.getAgentBridgePort()),
            bridgeSession.bridgeSessionId(),
            bridgeSession.workspacePath(),
            "local",
            resolveSessionStatus(bridgeSession.status(), "ready"),
            null,
            "mode=local;provider=" + provider + ";runnerMode=" + runnerMode + ";bridgeBaseUrl=" + bridgeBaseUrl
        );
    }

    private BridgeBinding createOpenSandboxBinding(String projectId, String provider, String runnerMode, String workspacePath) throws Exception {
        Map<String, String> env = buildOpenSandboxEnv(provider, runnerMode, workspacePath);
        OpenSandboxClient.SandboxInfo created = openSandboxClient.createSandbox(
            new OpenSandboxClient.CreateSandboxInput(
                properties.getOpenSandboxImage(),
                List.of("node", "apps/agent-bridge/dist/index.js"),
                Math.max(60, properties.getOpenSandboxTimeoutSeconds()),
                Map.of(
                    "cpu", properties.getOpenSandboxCpu(),
                    "memory", properties.getOpenSandboxMemory()
                ),
                env,
                Map.of(
                    "projectId", projectId,
                    "provider", provider,
                    "runnerMode", runnerMode
                )
            )
        );
        OpenSandboxClient.SandboxInfo readySandbox = waitUntilSandboxReady(created);
        OpenSandboxClient.SandboxEndpoint endpoint = openSandboxClient.getEndpoint(
            readySandbox.id(),
            properties.getAgentBridgePort(),
            properties.isOpenSandboxUseServerProxy()
        );
        String bridgeBaseUrl = resolveBridgeBaseUrl(endpoint);
        AgentBridgeClient.BridgeSessionView bridgeSession = agentBridgeClient.createSession(
            bridgeBaseUrl,
            new AgentBridgeClient.CreateBridgeSessionInput(provider, runnerMode, workspacePath, null)
        );
        return new BridgeBinding(
            readySandbox.id(),
            bridgeBaseUrl,
            resolvePort(bridgeBaseUrl, properties.getAgentBridgePort()),
            bridgeSession.bridgeSessionId(),
            workspacePath,
            "ready",
            resolveSessionStatus(bridgeSession.status(), "ready"),
            readySandbox.expiresAt(),
            "mode=opensandbox;provider=" + provider + ";runnerMode=" + runnerMode + ";envKeys=" + String.join(",", new TreeSet<>(env.keySet()))
        );
    }

    private OpenSandboxClient.SandboxInfo waitUntilSandboxReady(OpenSandboxClient.SandboxInfo initial) throws Exception {
        OpenSandboxClient.SandboxInfo current = initial;
        long deadline = System.currentTimeMillis() + Math.max(5_000L, properties.getSandboxReadyTimeoutMs());
        while (!"Running".equalsIgnoreCase(current.status().state()) && System.currentTimeMillis() < deadline) {
            if ("Failed".equalsIgnoreCase(current.status().state()) || "Terminated".equalsIgnoreCase(current.status().state())) {
                throw new AppException(
                    "OPEN_SANDBOX_NOT_READY",
                    "sandbox " + current.id() + " entered state " + current.status().state(),
                    502
                );
            }
            Thread.sleep(Math.max(200, properties.getSandboxPollIntervalMs()));
            current = openSandboxClient.getSandbox(current.id());
        }
        if (!"Running".equalsIgnoreCase(current.status().state())) {
            throw new AppException("OPEN_SANDBOX_TIMEOUT", "sandbox " + current.id() + " is not ready yet", 504);
        }
        return current;
    }

    private Map<String, String> buildOpenSandboxEnv(String provider, String runnerMode, String workspacePath) {
        Map<String, String> env = new LinkedHashMap<>();
        env.put("AGENT_BRIDGE_HOST", "0.0.0.0");
        env.put("AGENT_BRIDGE_PORT", Integer.toString(properties.getAgentBridgePort()));
        env.put("AGENT_BRIDGE_WORKSPACE_PATH", workspacePath);
        env.put("AGENT_BRIDGE_DEFAULT_PROVIDER", provider);
        env.put("AGENT_BRIDGE_DEFAULT_RUNNER_MODE", runnerMode);
        copyIfPresent(env, "AGENT_BRIDGE_TOKEN");
        copyIfPresent(env, "AGENT_BRIDGE_DEFAULT_MODEL");
        copyIfPresent(env, "OPENAI_API_KEY");
        copyIfPresent(env, "OPENAI_BASE_URL");
        copyIfPresent(env, "OPENAI_MODEL");
        copyIfPresent(env, "ANTHROPIC_API_KEY");
        return env;
    }

    private void copyIfPresent(Map<String, String> target, String envName) {
        String value = System.getenv(envName);
        if (value != null && !value.isBlank()) {
            target.put(envName, value);
        }
    }

    private String resolveBridgeBaseUrl(OpenSandboxClient.SandboxEndpoint endpoint) {
        if (endpoint.url() != null && !endpoint.url().isBlank()) {
            return normalizeBaseUrl(endpoint.url());
        }
        if (endpoint.endpoint() != null && !endpoint.endpoint().isBlank()) {
            return normalizeBaseUrl("http://" + endpoint.endpoint());
        }
        throw new AppException("OPEN_SANDBOX_ENDPOINT_INVALID", "opensandbox endpoint is empty", 502);
    }

    private String resolveProvider(String provider) {
        String resolved = provider == null || provider.isBlank()
            ? properties.getAgentBridgeDefaultProvider()
            : provider.trim();
        if (!PROVIDERS.contains(resolved)) {
            throw new AppException("INVALID_REQUEST", "provider must be one of codex, claude", 400);
        }
        return resolved;
    }

    private String resolveRunnerMode(String provider, String runnerMode) {
        String resolved = runnerMode == null || runnerMode.isBlank()
            ? defaultRunnerMode(provider)
            : runnerMode.trim();
        if ("claude".equals(provider) && !"claude_sdk".equals(resolved)) {
            throw new AppException("INVALID_REQUEST", "claude provider only supports claude_sdk", 400);
        }
        if ("codex".equals(provider) && "claude_sdk".equals(resolved)) {
            throw new AppException("INVALID_REQUEST", "codex provider does not support claude_sdk", 400);
        }
        return resolved;
    }

    private String defaultRunnerMode(String provider) {
        if ("claude".equals(provider)) {
            return "claude_sdk";
        }
        String configured = properties.getAgentBridgeDefaultRunnerMode();
        return configured == null || configured.isBlank() ? "codex_exec_resume" : configured.trim();
    }

    private String optionalWorkspacePath(String workspacePath) {
        if (workspacePath == null || workspacePath.isBlank()) {
            return null;
        }
        return workspacePath.trim();
    }

    private String resolveOpenSandboxWorkspacePath(String workspacePath) {
        String resolved = workspacePath == null || workspacePath.isBlank()
            ? properties.getAgentBridgeWorkspacePath()
            : workspacePath.trim();
        if (resolved == null || resolved.isBlank()) {
            throw new AppException("INVALID_REQUEST", "workspacePath is required", 400);
        }
        return resolved;
    }

    private String resolveSessionStatus(String status, String fallback) {
        String resolved = status == null || status.isBlank() ? fallback : status.trim();
        if (!SESSION_STATUSES.contains(resolved)) {
            return fallback;
        }
        return resolved;
    }

    private void touchSession(AgentSessionEntity session) {
        session.setLastActiveAt(Instant.now());
        session.setUpdatedAt(nextTimestamp(session.getUpdatedAt()));
    }

    private Instant nextTimestamp(Instant previous) {
        Instant base = previous == null ? Instant.now() : previous;
        Instant now = Instant.now();
        if (!now.isAfter(base)) {
            return base.plusMillis(1);
        }
        return now;
    }

    private int resolvePort(String baseUrl, int fallback) {
        try {
            int port = URI.create(baseUrl).getPort();
            if (port > 0) {
                return port;
            }
        } catch (Exception ignored) {
        }
        return fallback > 0 ? fallback : 8787;
    }

    private String normalizeBaseUrl(String url) {
        String value = url == null || url.isBlank() ? "" : url.trim();
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    private record BridgeBinding(
        String sandboxId,
        String bridgeBaseUrl,
        int bridgePort,
        String bridgeSessionId,
        String workspacePath,
        String sandboxStatus,
        String sessionStatus,
        Instant expiresAt,
        String envFingerprint
    ) {
    }
}
