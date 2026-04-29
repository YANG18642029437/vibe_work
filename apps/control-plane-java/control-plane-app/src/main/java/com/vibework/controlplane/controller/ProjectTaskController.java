package com.vibework.controlplane.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.biz.TaskExecutionBiz;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.DeploymentEntity;
import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.dto.CreateProjectRequest;
import com.vibework.controlplane.dto.CreateTaskRequest;
import com.vibework.controlplane.dto.DeployTaskRequest;
import com.vibework.controlplane.dto.ProjectAiChatRequest;
import com.vibework.controlplane.dto.RunTaskCommandRequest;
import com.vibework.controlplane.dto.RunTaskWithAiRequest;
import com.vibework.controlplane.dto.WriteFileRequest;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.service.DeploymentService;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.service.SandboxService;
import com.vibework.controlplane.service.TaskConversationService;
import com.vibework.controlplane.support.AiPlanningSupport;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
public class ProjectTaskController {

    private static final List<String> TASK_UPDATE_FIELDS = List.of("status", "planPath", "summaryPath", "sandboxId", "verificationStatus", "commitHash");

    private final VibeWorkProperties properties;
    private final ProjectTaskService projectTaskService;
    private final TaskExecutionBiz taskExecutionBiz;
    private final SandboxService sandboxService;
    private final DeploymentService deploymentService;
    private final TaskConversationService taskConversationService;
    private final AiPlanningSupport aiPlanningSupport;
    private final ObjectMapper objectMapper;

    public ProjectTaskController(
        VibeWorkProperties properties,
        ProjectTaskService projectTaskService,
        TaskExecutionBiz taskExecutionBiz,
        SandboxService sandboxService,
        DeploymentService deploymentService,
        TaskConversationService taskConversationService,
        AiPlanningSupport aiPlanningSupport,
        ObjectMapper objectMapper
    ) {
        this.properties = properties;
        this.projectTaskService = projectTaskService;
        this.taskExecutionBiz = taskExecutionBiz;
        this.sandboxService = sandboxService;
        this.deploymentService = deploymentService;
        this.taskConversationService = taskConversationService;
        this.aiPlanningSupport = aiPlanningSupport;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/projects")
    public Map<String, Object> createProject(@RequestBody CreateProjectRequest request) {
        ProjectEntity project = projectTaskService.createProject(request.name(), request.type(), request.prompt());
        return Map.of("project", projectView(project));
    }

    @GetMapping("/projects")
    public Map<String, Object> listProjects() {
        return Map.of("projects", projectTaskService.listProjects().stream().map(this::projectView).toList());
    }

    @GetMapping("/projects/{id}")
    public Map<String, Object> getProject(@PathVariable("id") String projectId) {
        return Map.of("project", projectView(projectTaskService.getProject(projectId)));
    }

    @PostMapping("/projects/{id}/tasks")
    public Map<String, Object> createTask(@PathVariable("id") String projectId, @RequestBody CreateTaskRequest request) {
        TaskEntity task = projectTaskService.createTask(projectId, request.title(), request.prompt());
        return Map.of("task", taskView(task));
    }

    @GetMapping("/projects/{id}/tasks")
    public Map<String, Object> listTasks(@PathVariable("id") String projectId) {
        return Map.of("tasks", projectTaskService.listTasksByProject(projectId).stream().map(this::taskView).toList());
    }

    @PostMapping("/projects/{id}/ai-chat")
    public Map<String, Object> projectAiChat(@PathVariable("id") String projectId, @RequestBody(required = false) ProjectAiChatRequest request) {
        ProjectEntity project = projectTaskService.getProject(projectId);
        String prompt = request == null ? null : request.prompt();
        if (prompt == null || prompt.isBlank()) {
            throw new AppException("INVALID_REQUEST", "prompt is required", 400);
        }
        String normalizedPrompt = prompt.trim();
        String mode = resolveProjectAiChatMode(request.mode());
        Integer timeoutMs = request.timeoutMs() == null ? properties.getDefaultExecTimeoutMs() : request.timeoutMs();
        if (timeoutMs <= 0) {
            throw new AppException("INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
        }
        Integer ttlSeconds = request.ttlSeconds();
        if (ttlSeconds != null && ttlSeconds <= 0) {
            throw new AppException("INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
        }

        TaskEntity task = projectTaskService.createTask(projectId, deriveTaskTitleFromPrompt(normalizedPrompt), normalizedPrompt);
        AiPlanningSupport.AiPlanning planning = aiPlanningSupport.build(task, normalizedPrompt);
        appendPlanningConversationEvents(task.getTaskId(), normalizedPrompt, planning);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("project", projectView(project));
        response.put("mode", mode);
        response.put("planning", planningView(planning));

        if ("plan".equals(mode)) {
            response.put("task", taskView(task));
            response.put("tasks", projectTaskService.listTasksByProject(projectId).stream().map(this::taskView).toList());
            return response;
        }

        TaskExecutionBiz.CommandExecutionResult result = taskExecutionBiz.executeTaskCommand(
            task.getTaskId(),
            planning.command(),
            timeoutMs,
            request.image(),
            ttlSeconds,
            request.sandboxId(),
            "assistant"
        );
        response.put("task", taskView(result.task()));
        response.put("tasks", projectTaskService.listTasksByProject(projectId).stream().map(this::taskView).toList());
        response.put("sandbox", Map.of("sandboxId", result.sandboxId(), "created", result.created()));
        response.put(
            "execution",
            Map.of(
                "command", result.command(),
                "exitCode", result.execution().exitCode(),
                "stdout", result.execution().stdout(),
                "stderr", result.execution().stderr(),
                "durationMs", result.execution().durationMs(),
                "truncated", result.execution().truncated()
            )
        );
        return response;
    }

    @GetMapping("/tasks/{id}")
    public Map<String, Object> getTask(@PathVariable("id") String taskId) {
        return Map.of("task", taskView(projectTaskService.getTask(taskId)));
    }

    @PatchMapping("/tasks/{id}")
    public Map<String, Object> updateTask(@PathVariable("id") String taskId, @RequestBody Map<String, Object> payload) {
        if (payload == null) {
            throw new AppException("INVALID_REQUEST", "at least one task execution metadata field is required", 400);
        }
        boolean hasAny = TASK_UPDATE_FIELDS.stream().anyMatch(payload::containsKey);
        if (!hasAny) {
            throw new AppException("INVALID_REQUEST", "at least one task execution metadata field is required", 400);
        }

        ProjectTaskService.TaskUpdateInput input = new ProjectTaskService.TaskUpdateInput(
            payload.containsKey("status"),
            parseNullableString(payload.get("status"), "status"),
            payload.containsKey("planPath"),
            parseNullableString(payload.get("planPath"), "planPath"),
            payload.containsKey("summaryPath"),
            parseNullableString(payload.get("summaryPath"), "summaryPath"),
            payload.containsKey("sandboxId"),
            parseNullableString(payload.get("sandboxId"), "sandboxId"),
            payload.containsKey("verificationStatus"),
            parseNullableString(payload.get("verificationStatus"), "verificationStatus"),
            payload.containsKey("commitHash"),
            parseNullableString(payload.get("commitHash"), "commitHash")
        );
        TaskEntity task = projectTaskService.updateTask(taskId, input);
        return Map.of("task", taskView(task));
    }

    @PostMapping("/tasks/{id}/run-command")
    public Map<String, Object> runTaskCommand(@PathVariable("id") String taskId, @RequestBody RunTaskCommandRequest request) {
        if (request == null || request.command() == null || request.command().isBlank()) {
            throw new AppException("INVALID_REQUEST", "command must be a non-empty string", 400);
        }
        Integer timeoutMs = request.timeoutMs() == null ? properties.getDefaultExecTimeoutMs() : request.timeoutMs();
        if (timeoutMs <= 0) {
            throw new AppException("INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
        }
        Integer ttlSeconds = request.ttlSeconds();
        if (ttlSeconds != null && ttlSeconds <= 0) {
            throw new AppException("INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
        }
        TaskExecutionBiz.CommandExecutionResult result = taskExecutionBiz.executeTaskCommand(
            taskId,
            request.command(),
            timeoutMs,
            request.image(),
            ttlSeconds,
            request.sandboxId(),
            "user"
        );
        return Map.of(
            "task", taskView(result.task()),
            "sandbox", Map.of("sandboxId", result.sandboxId(), "created", result.created()),
            "execution", Map.of(
                "command", result.command(),
                "exitCode", result.execution().exitCode(),
                "stdout", result.execution().stdout(),
                "stderr", result.execution().stderr(),
                "durationMs", result.execution().durationMs(),
                "truncated", result.execution().truncated()
            )
        );
    }

    @PostMapping("/tasks/{id}/ai-run")
    public Map<String, Object> runTaskWithAi(@PathVariable("id") String taskId, @RequestBody(required = false) RunTaskWithAiRequest request) {
        TaskEntity task = projectTaskService.getTask(taskId);
        String prompt = resolveAiPrompt(task, request);
        AiPlanningSupport.AiPlanning planning = aiPlanningSupport.build(task, prompt);
        appendPlanningConversationEvents(taskId, prompt, planning);

        Integer timeoutMs = request == null || request.timeoutMs() == null ? properties.getDefaultExecTimeoutMs() : request.timeoutMs();
        if (timeoutMs <= 0) {
            throw new AppException("INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
        }
        Integer ttlSeconds = request == null ? null : request.ttlSeconds();
        if (ttlSeconds != null && ttlSeconds <= 0) {
            throw new AppException("INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
        }

        TaskExecutionBiz.CommandExecutionResult result = taskExecutionBiz.executeTaskCommand(
            taskId,
            planning.command(),
            timeoutMs,
            request == null ? null : request.image(),
            ttlSeconds,
            request == null ? null : request.sandboxId(),
            "assistant"
        );

        return Map.of(
            "task", taskView(result.task()),
            "sandbox", Map.of("sandboxId", result.sandboxId(), "created", result.created()),
            "planning", planningView(planning),
            "execution", Map.of(
                "command", result.command(),
                "exitCode", result.execution().exitCode(),
                "stdout", result.execution().stdout(),
                "stderr", result.execution().stderr(),
                "durationMs", result.execution().durationMs(),
                "truncated", result.execution().truncated()
            )
        );
    }

    @PostMapping("/tasks/{id}/ai-plan")
    public Map<String, Object> planTaskWithAi(@PathVariable("id") String taskId, @RequestBody(required = false) RunTaskWithAiRequest request) {
        TaskEntity task = projectTaskService.getTask(taskId);
        String prompt = resolveAiPrompt(task, request);
        AiPlanningSupport.AiPlanning planning = aiPlanningSupport.build(task, prompt);
        appendPlanningConversationEvents(taskId, prompt, planning);
        return Map.of(
            "task", taskView(task),
            "planning", planningView(planning)
        );
    }

    @GetMapping("/tasks/{id}/files/list")
    public Map<String, Object> listTaskFiles(@PathVariable("id") String taskId, @RequestParam(value = "path", required = false) String path) {
        String resolvedPath = (path == null || path.isBlank()) ? "." : path;
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);
        JsonNode files = sandboxService.callRuntime(pair.sandbox(), "/files/list?path=" + encode(resolvedPath), "GET", null, null);
        return Map.of(
            "task", taskView(pair.task()),
            "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
            "files", files
        );
    }

    @PostMapping("/tasks/{id}/files/write")
    public Map<String, Object> writeTaskFile(@PathVariable("id") String taskId, @RequestBody WriteFileRequest request) {
        if (request == null || request.path() == null || request.path().isBlank()) {
            throw new AppException("INVALID_REQUEST", "path is required", 400);
        }
        if (request.content() == null) {
            throw new AppException("INVALID_REQUEST", "content must be a string", 400);
        }
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);
        JsonNode file = sandboxService.callRuntime(
            pair.sandbox(),
            "/files/write",
            "POST",
            null,
            Map.of("path", request.path(), "content", request.content())
        );
        String writtenPath = file.path("path").asText(request.path());
        boolean written = file.path("written").asBoolean(false);
        taskConversationService.append(taskId, "assistant", "runtime_command", "write_file path=" + request.path() + " | source=workspace.editor");
        taskConversationService.append(taskId, "system", "runtime_output", "path=" + writtenPath + " | written=" + written);
        return Map.of(
            "task", taskView(pair.task()),
            "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
            "file", file
        );
    }

    @GetMapping("/tasks/{id}/files/read")
    public Map<String, Object> readTaskFile(@PathVariable("id") String taskId, @RequestParam("path") String path) {
        ensurePath(path);
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);
        JsonNode file = sandboxService.callRuntime(pair.sandbox(), "/files/read?path=" + encode(path), "GET", null, null);
        taskConversationService.append(taskId, "assistant", "file_read_event", "path=" + path + " | source=workspace.file_open");
        return Map.of(
            "task", taskView(pair.task()),
            "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
            "file", file
        );
    }

    @GetMapping("/tasks/{id}/preview")
    public Map<String, Object> preview(@PathVariable("id") String taskId, @RequestParam(value = "path", required = false) String path) {
        String entryPath = (path == null || path.isBlank()) ? "index.html" : path;
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);

        try {
            JsonNode file = sandboxService.callRuntime(pair.sandbox(), "/files/read?path=" + encode(entryPath), "GET", null, null);
            return Map.of(
                "task", taskView(pair.task()),
                "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
                "preview", Map.of(
                    "status", "ready",
                    "entryPath", entryPath,
                    "contentType", "text/html",
                    "html", file.path("content").asText("")
                )
            );
        } catch (AppException exception) {
            String message = exception.getMessage() == null ? "" : exception.getMessage();
            if (message.contains("FILE_NOT_FOUND") || message.contains("NotFound")) {
                return Map.of(
                    "task", taskView(pair.task()),
                    "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
                    "preview", Map.of(
                        "status", "missing",
                        "entryPath", entryPath,
                        "contentType", "text/html",
                        "html", ""
                    )
                );
            }
            throw exception;
        }
    }

    @PostMapping("/tasks/{id}/deploy")
    public Map<String, Object> deploy(@PathVariable("id") String taskId, @RequestBody(required = false) DeployTaskRequest request) {
        String target = request == null ? null : request.target();
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);
        DeploymentEntity deployment = deploymentService.create(pair.task(), pair.sandbox().getSandboxId(), target);
        return Map.of("task", taskView(pair.task()), "deployment", deploymentView(deployment));
    }

    @GetMapping("/tasks/{id}/deployments")
    public Map<String, Object> listDeployments(@PathVariable("id") String taskId, @RequestParam(value = "limit", required = false) Integer limit) {
        TaskEntity task = projectTaskService.getTask(taskId);
        if (task.getSandboxId() == null || task.getSandboxId().isBlank()) {
            throw new AppException("TASK_SANDBOX_NOT_BOUND", "task " + taskId + " is not bound to a sandbox", 409);
        }
        int clampedLimit = Math.max(1, Math.min(limit == null ? 20 : limit, 50));
        List<Map<String, Object>> deployments = deploymentService.listByTask(taskId, clampedLimit).stream().map(this::deploymentView).toList();
        return Map.of("task", taskView(task), "deployments", deployments);
    }

    @GetMapping("/tasks/{id}/deployments/latest")
    public Map<String, Object> latestDeployment(@PathVariable("id") String taskId) {
        TaskEntity task = projectTaskService.getTask(taskId);
        if (task.getSandboxId() == null || task.getSandboxId().isBlank()) {
            throw new AppException("TASK_SANDBOX_NOT_BOUND", "task " + taskId + " is not bound to a sandbox", 409);
        }
        DeploymentEntity deployment = deploymentService.getLatest(taskId);
        return Map.of("task", taskView(task), "deployment", deploymentView(deployment));
    }

    @GetMapping("/tasks/{id}/deployments/{deploymentId}")
    public Map<String, Object> deploymentDetail(@PathVariable("id") String taskId, @PathVariable("deploymentId") String deploymentId) {
        TaskEntity task = projectTaskService.getTask(taskId);
        if (task.getSandboxId() == null || task.getSandboxId().isBlank()) {
            throw new AppException("TASK_SANDBOX_NOT_BOUND", "task " + taskId + " is not bound to a sandbox", 409);
        }
        DeploymentEntity deployment = deploymentService.getByTaskAndDeploymentId(taskId, deploymentId);
        return Map.of("task", taskView(task), "deployment", deploymentView(deployment));
    }

    @GetMapping("/tasks/{id}/logs")
    public Map<String, Object> logs(@PathVariable("id") String taskId, @RequestParam(value = "limit", required = false) Integer limit) {
        int clampedLimit = Math.min(limit == null ? 50 : limit, properties.getMaxLogsLimit());
        TaskExecutionBiz.TaskWithSandbox pair = taskExecutionBiz.resolveTaskWithSandbox(taskId);
        JsonNode logs = sandboxService.callRuntime(pair.sandbox(), "/logs?limit=" + clampedLimit, "GET", null, null);
        return Map.of(
            "task", taskView(pair.task()),
            "sandbox", Map.of("sandboxId", pair.sandbox().getSandboxId()),
            "logs", logs
        );
    }

    @GetMapping("/tasks/{id}/conversations")
    public Map<String, Object> conversations(@PathVariable("id") String taskId, @RequestParam(value = "limit", required = false) Integer limit) {
        TaskEntity task = projectTaskService.getTask(taskId);
        int clampedLimit = clampInt(limit, 1, 200, 100);
        List<Map<String, Object>> messages = taskConversationService.list(taskId, clampedLimit).stream().map(this::conversationView).toList();
        return Map.of("task", taskView(task), "messages", messages);
    }

    @GetMapping(value = "/tasks/{id}/conversations/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter conversationStream(
        @PathVariable("id") String taskId,
        @RequestParam(value = "afterId", required = false) Long afterId,
        @RequestParam(value = "pollIntervalMs", required = false) Integer pollIntervalMs,
        @RequestParam(value = "maxDurationMs", required = false) Long maxDurationMs
    ) {
        projectTaskService.getTask(taskId);

        long initialCursor = Math.max(afterId == null ? 0L : afterId, 0L);
        int resolvedPollIntervalMs = clampInt(pollIntervalMs, 200, 3000, 500);
        long resolvedMaxDurationMs = clampLong(maxDurationMs, 10_000L, 120_000L, 60_000L);
        SseEmitter emitter = new SseEmitter(resolvedMaxDurationMs + 5_000L);
        AtomicBoolean closed = new AtomicBoolean(false);

        Runnable close = () -> closed.set(true);
        emitter.onCompletion(close);
        emitter.onTimeout(close);
        emitter.onError((error) -> close.run());

        CompletableFuture.runAsync(() -> streamConversations(taskId, initialCursor, resolvedPollIntervalMs, resolvedMaxDurationMs, emitter, closed));
        return emitter;
    }

    private Map<String, Object> projectView(ProjectEntity project) {
        return Map.of(
            "projectId", project.getProjectId(),
            "name", project.getName(),
            "type", project.getType(),
            "prompt", project.getPrompt(),
            "createdAt", project.getCreatedAt().toString(),
            "updatedAt", project.getUpdatedAt().toString()
        );
    }

    private Map<String, Object> taskView(TaskEntity task) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("taskId", task.getTaskId());
        map.put("projectId", task.getProjectId());
        map.put("title", task.getTitle());
        map.put("status", task.getStatus());
        map.put("prompt", task.getPrompt());
        map.put("planPath", task.getPlanPath());
        map.put("summaryPath", task.getSummaryPath());
        map.put("sandboxId", task.getSandboxId());
        map.put("verificationStatus", task.getVerificationStatus());
        map.put("commitHash", task.getCommitHash());
        map.put("createdAt", task.getCreatedAt().toString());
        map.put("updatedAt", task.getUpdatedAt().toString());
        return map;
    }

    private Map<String, Object> deploymentView(DeploymentEntity deployment) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("deploymentId", deployment.getDeploymentId());
        map.put("taskId", deployment.getTaskId());
        map.put("sandboxId", deployment.getSandboxId());
        map.put("target", deployment.getTarget());
        map.put("status", deployment.getStatus());
        map.put("message", deployment.getMessage());
        map.put("logs", parseLogs(deployment.getLogsJson()));
        map.put("previewPath", deployment.getPreviewPath());
        map.put(
            "taskSnapshot",
            Map.of(
                "taskStatus", deployment.getTaskStatus(),
                "verificationStatus", deployment.getVerificationStatus(),
                "planPath", deployment.getPlanPath(),
                "summaryPath", deployment.getSummaryPath(),
                "commitHash", deployment.getCommitHash()
            )
        );
        map.put("createdAt", deployment.getCreatedAt().toString());
        map.put("updatedAt", deployment.getUpdatedAt().toString());
        return map;
    }

    private Map<String, Object> conversationView(TaskConversationEntity conversation) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", conversation.getId());
        map.put("messageId", conversation.getMessageId());
        map.put("taskId", conversation.getTaskId());
        map.put("role", conversation.getRole());
        map.put("kind", conversation.getKind());
        map.put("content", conversation.getContent());
        map.put("createdAt", conversation.getCreatedAt().toString());
        return map;
    }

    private List<String> parseLogs(String logsJson) {
        try {
            return objectMapper.readValue(logsJson, new TypeReference<>() {
            });
        } catch (Exception exception) {
            return List.of();
        }
    }

    private String parseNullableString(Object value, String fieldName) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof String stringValue)) {
            throw new AppException("INVALID_REQUEST", fieldName + " must be a string or null", 400);
        }
        return stringValue;
    }

    private String resolveAiPrompt(TaskEntity task, RunTaskWithAiRequest request) {
        String requestPrompt = request == null ? null : request.prompt();
        String prompt = requestPrompt == null || requestPrompt.isBlank() ? task.getPrompt() : requestPrompt;
        if (prompt == null || prompt.isBlank()) {
            throw new AppException("INVALID_REQUEST", "prompt is required", 400);
        }
        return prompt;
    }

    private void appendPlanningConversationEvents(String taskId, String prompt, AiPlanningSupport.AiPlanning planning) {
        taskConversationService.append(taskId, "user", "prompt", prompt);
        taskConversationService.append(
            taskId,
            "assistant",
            "assistant_thought",
            "prompt=" + prompt + " | strategy=" + planning.strategy() + " | mode=" + planning.mode()
        );
        taskConversationService.append(taskId, "assistant", "planning_result", "strategy=" + planning.strategy() + " | command=" + planning.command());
        taskConversationService.append(taskId, "assistant", "command_suggestion", planning.command());
        for (AiPlanningSupport.CodeReference reference : planning.codeReferences()) {
            taskConversationService.append(
                taskId,
                "assistant",
                "code_reference",
                "path=" + reference.path() + " | source=" + reference.source()
            );
        }
    }

    private Map<String, Object> planningView(AiPlanningSupport.AiPlanning planning) {
        return Map.of(
            "mode", planning.mode(),
            "prompt", planning.prompt(),
            "strategy", planning.strategy(),
            "steps", planning.steps(),
            "command", planning.command()
        );
    }

    private String deriveTaskTitleFromPrompt(String prompt) {
        String compactPrompt = prompt.replaceAll("\\s+", " ").trim();
        String snippet = compactPrompt.length() > 24 ? compactPrompt.substring(0, 24) + "..." : compactPrompt;
        return "AI 对话：" + snippet;
    }

    private String resolveProjectAiChatMode(String mode) {
        if (mode == null || mode.isBlank()) {
            return "run";
        }
        if (!List.of("plan", "run").contains(mode)) {
            throw new AppException("INVALID_REQUEST", "mode must be one of plan, run", 400);
        }
        return mode;
    }

    private void ensurePath(String path) {
        if (path == null || path.isBlank()) {
            throw new AppException("INVALID_REQUEST", "query.path is required", 400);
        }
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private void streamConversations(
        String taskId,
        long initialCursor,
        int pollIntervalMs,
        long maxDurationMs,
        SseEmitter emitter,
        AtomicBoolean closed
    ) {
        long cursor = initialCursor;
        long deadline = System.currentTimeMillis() + maxDurationMs;
        try {
            emitter.send(SseEmitter.event().name("ready").data(Map.of("taskId", taskId, "cursor", cursor)));
            while (!closed.get() && System.currentTimeMillis() < deadline) {
                List<TaskConversationEntity> deltaMessages = taskConversationService.listAfterId(taskId, cursor, 100);
                if (!deltaMessages.isEmpty()) {
                    cursor = resolveCursor(deltaMessages, cursor);
                    Map<String, Object> payload = new LinkedHashMap<>();
                    payload.put("task", taskView(projectTaskService.getTask(taskId)));
                    payload.put("messages", deltaMessages.stream().map(this::conversationView).toList());
                    payload.put("cursor", cursor);
                    emitter.send(SseEmitter.event().name("conversation").data(payload));
                } else {
                    emitter.send(SseEmitter.event().name("heartbeat").data(Map.of("taskId", taskId, "cursor", cursor)));
                }
                Thread.sleep(pollIntervalMs);
            }
            if (!closed.get()) {
                emitter.complete();
            }
        } catch (InterruptedException interruptedException) {
            Thread.currentThread().interrupt();
            if (!closed.get()) {
                emitter.completeWithError(interruptedException);
            }
        } catch (Exception exception) {
            if (!closed.get()) {
                emitter.completeWithError(exception);
            }
        }
    }

    private long resolveCursor(List<TaskConversationEntity> messages, long fallback) {
        if (messages.isEmpty()) {
            return fallback;
        }
        List<Long> ids = new ArrayList<>();
        for (TaskConversationEntity message : messages) {
            if (message.getId() != null) {
                ids.add(message.getId());
            }
        }
        if (ids.isEmpty()) {
            return fallback;
        }
        return ids.get(ids.size() - 1);
    }

    private int clampInt(Integer value, int min, int max, int defaultValue) {
        int resolved = value == null ? defaultValue : value;
        return Math.max(min, Math.min(max, resolved));
    }

    private long clampLong(Long value, long min, long max, long defaultValue) {
        long resolved = value == null ? defaultValue : value;
        return Math.max(min, Math.min(max, resolved));
    }
}
