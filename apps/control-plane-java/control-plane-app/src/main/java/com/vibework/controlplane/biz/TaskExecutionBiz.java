package com.vibework.controlplane.biz;

import com.fasterxml.jackson.databind.JsonNode;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.service.SandboxService;
import com.vibework.controlplane.service.TaskConversationService;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class TaskExecutionBiz {

    public record RuntimeExecResult(
        int exitCode,
        String stdout,
        String stderr,
        long durationMs,
        boolean truncated
    ) {
    }

    public record TaskWithSandbox(TaskEntity task, SandboxEntity sandbox) {
    }

    public record CommandExecutionResult(TaskEntity task, String sandboxId, boolean created, String command, RuntimeExecResult execution) {
    }

    private final ProjectTaskService projectTaskService;
    private final SandboxService sandboxService;
    private final TaskConversationService taskConversationService;
    private final VibeWorkProperties properties;

    public TaskExecutionBiz(
        ProjectTaskService projectTaskService,
        SandboxService sandboxService,
        TaskConversationService taskConversationService,
        VibeWorkProperties properties
    ) {
        this.projectTaskService = projectTaskService;
        this.sandboxService = sandboxService;
        this.taskConversationService = taskConversationService;
        this.properties = properties;
    }

    public TaskWithSandbox resolveTaskWithSandbox(String taskId) {
        TaskEntity task = projectTaskService.getTask(taskId);
        if (task.getSandboxId() == null || task.getSandboxId().isBlank()) {
            throw new AppException("TASK_SANDBOX_NOT_BOUND", "task " + taskId + " is not bound to a sandbox", 409);
        }
        SandboxEntity sandbox = sandboxService.getSandbox(task.getSandboxId());
        return new TaskWithSandbox(task, sandbox);
    }

    public CommandExecutionResult executeTaskCommand(
        String taskId,
        String command,
        Integer timeoutMs,
        String image,
        Integer ttlSeconds,
        String requestedSandboxId,
        String commandRole
    ) {
        if (command == null || command.isBlank()) {
            throw new AppException("INVALID_REQUEST", "command is required", 400);
        }
        TaskEntity task = projectTaskService.getTask(taskId);
        int resolvedTimeoutMs = timeoutMs == null ? properties.getDefaultExecTimeoutMs() : timeoutMs;
        if (resolvedTimeoutMs <= 0) {
            throw new AppException("INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
        }

        SandboxEntity sandbox;
        boolean createdSandbox;
        if (requestedSandboxId != null && !requestedSandboxId.isBlank()) {
            sandbox = sandboxService.getSandbox(requestedSandboxId);
            createdSandbox = false;
        } else {
            sandbox = sandboxService.createSandbox(image, ttlSeconds);
            createdSandbox = true;
        }

        try {
            projectTaskService.updateTask(
                taskId,
                new ProjectTaskService.TaskUpdateInput(
                    true, "running",
                    false, null,
                    false, null,
                    true, sandbox.getSandboxId(),
                    true, "not_run",
                    false, null
                )
            );
            taskConversationService.append(
                taskId,
                commandRole == null || commandRole.isBlank() ? "user" : commandRole,
                "command",
                command
            );

            JsonNode runtimeResult = sandboxService.callRuntime(
                sandbox,
                "/exec",
                "POST",
                resolvedTimeoutMs,
                Map.of("command", command, "timeoutMs", resolvedTimeoutMs)
            );
            RuntimeExecResult execution = new RuntimeExecResult(
                runtimeResult.path("exitCode").asInt(-1),
                runtimeResult.path("stdout").asText(""),
                runtimeResult.path("stderr").asText(""),
                runtimeResult.path("durationMs").asLong(0L),
                runtimeResult.path("truncated").asBoolean(false)
            );
            boolean succeeded = execution.exitCode() == 0;
            TaskEntity updatedTask = projectTaskService.updateTask(
                taskId,
                new ProjectTaskService.TaskUpdateInput(
                    true, succeeded ? "succeeded" : "failed",
                    false, null,
                    false, null,
                    true, sandbox.getSandboxId(),
                    true, succeeded ? "passed" : "failed",
                    false, null
                )
            );

            String stdoutPreview = preview(execution.stdout());
            String stderrPreview = preview(execution.stderr());
            String summary = "exitCode=" + execution.exitCode()
                + " | stdout=" + (stdoutPreview.isBlank() ? "<empty>" : stdoutPreview)
                + " | stderr=" + (stderrPreview.isBlank() ? "<empty>" : stderrPreview);
            taskConversationService.append(taskId, "system", "result", summary);

            return new CommandExecutionResult(updatedTask, sandbox.getSandboxId(), createdSandbox, command, execution);
        } catch (RuntimeException exception) {
            projectTaskService.updateTask(
                taskId,
                new ProjectTaskService.TaskUpdateInput(
                    true, "failed",
                    false, null,
                    false, null,
                    true, sandbox.getSandboxId(),
                    true, "failed",
                    false, null
                )
            );
            throw exception;
        }
    }

    private String preview(String value) {
        String trimmed = value == null ? "" : value.trim();
        return trimmed.length() <= 200 ? trimmed : trimmed.substring(0, 200);
    }
}
