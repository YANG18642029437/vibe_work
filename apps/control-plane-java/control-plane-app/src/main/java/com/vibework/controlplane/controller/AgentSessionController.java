package com.vibework.controlplane.controller;

import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import com.vibework.controlplane.dto.CreateAgentSessionRequest;
import com.vibework.controlplane.dto.SendAgentSessionMessageRequest;
import com.vibework.controlplane.service.AgentSessionService;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequiredArgsConstructor
public class AgentSessionController {

    private final AgentSessionService agentSessionService;

    @PostMapping("/projects/{projectId}/agent-sessions")
    public Map<String, Object> createSession(
        @PathVariable("projectId") String projectId,
        @RequestBody(required = false) CreateAgentSessionRequest request
    ) throws Exception {
        return Map.of("agentSession", agentSessionView(agentSessionService.createSession(projectId, request)));
    }

    @GetMapping("/projects/{projectId}/agent-sessions")
    public Map<String, Object> listSessions(@PathVariable("projectId") String projectId) {
        return Map.of(
            "agentSessions",
            agentSessionService.listSessionsByProject(projectId).stream().map(this::agentSessionView).toList()
        );
    }

    @GetMapping("/agent-sessions/{agentSessionId}")
    public Map<String, Object> getSession(@PathVariable("agentSessionId") String agentSessionId) {
        return Map.of("agentSession", agentSessionView(agentSessionService.getSession(agentSessionId)));
    }

    @PostMapping("/agent-sessions/{agentSessionId}/messages")
    public Map<String, Object> sendMessage(
        @PathVariable("agentSessionId") String agentSessionId,
        @RequestBody(required = false) SendAgentSessionMessageRequest request
    ) throws Exception {
        AgentSessionService.SendMessageResult result = agentSessionService.sendMessage(agentSessionId, request);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("accepted", result.accepted());
        response.put("runId", result.runId());
        response.put("agentSession", agentSessionView(result.agentSession()));
        return response;
    }

    @GetMapping(value = "/agent-sessions/{agentSessionId}/events/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamEvents(
        @PathVariable("agentSessionId") String agentSessionId,
        @RequestParam(value = "afterSeq", required = false) Long afterSeq
    ) throws Exception {
        AgentSessionService.EventStreamHandle handle = agentSessionService.openEventStream(agentSessionId, afterSeq);
        SseEmitter emitter = new SseEmitter(0L);
        AtomicBoolean closed = new AtomicBoolean(false);
        Runnable close = () -> {
            closed.set(true);
            try {
                handle.close();
            } catch (Exception ignored) {
            }
        };
        emitter.onCompletion(close);
        emitter.onTimeout(close);
        emitter.onError(error -> close.run());
        CompletableFuture.runAsync(() -> proxyEventStream(handle, emitter, closed));
        return emitter;
    }

    private Map<String, Object> agentSessionView(AgentSessionEntity session) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("agentSessionId", session.getAgentSessionId());
        view.put("projectId", session.getProjectId());
        view.put("provider", session.getProvider());
        view.put("runnerMode", session.getRunnerMode());
        view.put("sandboxId", session.getSandboxId());
        view.put("bridgeSessionId", session.getBridgeSessionId());
        view.put("bridgeBaseUrl", session.getBridgeBaseUrl());
        view.put("bridgePort", session.getBridgePort());
        view.put("workspacePath", session.getWorkspacePath());
        view.put("externalSessionId", session.getExternalSessionId());
        view.put("sandboxStatus", session.getSandboxStatus());
        view.put("sessionStatus", session.getSessionStatus());
        view.put("expiresAt", session.getExpiresAt() == null ? null : session.getExpiresAt().toString());
        view.put("lastActiveAt", session.getLastActiveAt() == null ? null : session.getLastActiveAt().toString());
        view.put("envFingerprint", session.getEnvFingerprint());
        view.put("createdAt", session.getCreatedAt() == null ? null : session.getCreatedAt().toString());
        view.put("updatedAt", session.getUpdatedAt() == null ? null : session.getUpdatedAt().toString());
        return view;
    }

    private void proxyEventStream(
        AgentSessionService.EventStreamHandle handle,
        SseEmitter emitter,
        AtomicBoolean closed
    ) {
        try (
            handle;
            BufferedReader reader = new BufferedReader(new InputStreamReader(handle.inputStream(), StandardCharsets.UTF_8))
        ) {
            String line;
            String eventId = null;
            String eventName = null;
            StringBuilder data = new StringBuilder();
            while (!closed.get() && (line = reader.readLine()) != null) {
                if (line.isEmpty()) {
                    sendEvent(emitter, eventId, eventName, data.toString());
                    eventId = null;
                    eventName = null;
                    data.setLength(0);
                    continue;
                }
                if (line.startsWith("id:")) {
                    eventId = line.substring(3).trim();
                    continue;
                }
                if (line.startsWith("event:")) {
                    eventName = line.substring(6).trim();
                    continue;
                }
                if (line.startsWith("data:")) {
                    if (!data.isEmpty()) {
                        data.append('\n');
                    }
                    data.append(line.substring(5).trim());
                }
            }
            if (!closed.get() && (!data.isEmpty() || eventId != null || eventName != null)) {
                sendEvent(emitter, eventId, eventName, data.toString());
            }
            if (!closed.get()) {
                emitter.complete();
            }
        } catch (Exception exception) {
            if (!closed.get()) {
                emitter.completeWithError(exception);
            }
        }
    }

    private void sendEvent(SseEmitter emitter, String eventId, String eventName, String data) throws Exception {
        if ((eventId == null || eventId.isBlank()) && (eventName == null || eventName.isBlank()) && (data == null || data.isBlank())) {
            return;
        }
        SseEmitter.SseEventBuilder builder = SseEmitter.event();
        if (eventId != null && !eventId.isBlank()) {
            builder.id(eventId);
        }
        if (eventName != null && !eventName.isBlank()) {
            builder.name(eventName);
        }
        builder.data(data == null ? "" : data);
        emitter.send(builder);
    }
}
