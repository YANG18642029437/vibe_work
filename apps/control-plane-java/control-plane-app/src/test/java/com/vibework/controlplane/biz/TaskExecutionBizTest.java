package com.vibework.controlplane.biz;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.service.SandboxService;
import com.vibework.controlplane.service.TaskConversationService;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class TaskExecutionBizTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void executeTaskCommandCreatesProjectWorkspaceSandboxAndBootstrapsGit() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        SandboxService sandboxService = mock(SandboxService.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        VibeWorkProperties properties = new VibeWorkProperties();
        properties.setDefaultExecTimeoutMs(15_000);
        TaskExecutionBiz biz = new TaskExecutionBiz(projectTaskService, sandboxService, taskConversationService, properties);

        TaskEntity task = task("task_1", "project_alpha", "pending", null);
        TaskEntity taskSucceeded = task("task_1", "project_alpha", "succeeded", "sandbox_abcd1234");
        SandboxEntity sandbox = SandboxEntity.builder()
            .sandboxId("sandbox_abcd1234")
            .namespace("vibe-work")
            .podName("sandbox-abcd1234")
            .serviceName("sandbox-abcd1234")
            .workspaceClaim("vw-ws-project-alpha")
            .build();
        when(projectTaskService.getTask("task_1")).thenReturn(task);
        when(projectTaskService.updateTask(eq("task_1"), any())).thenReturn(task, taskSucceeded);
        when(sandboxService.createSandbox("vibe-work-runtime-agent:local", null, "project_alpha")).thenReturn(sandbox);
        when(
            sandboxService.callRuntime(
                eq(sandbox),
                eq("/exec"),
                eq("POST"),
                eq(15_000),
                argThat(payload -> payload instanceof Map<?, ?> map && String.valueOf(map.get("command")).contains("git init -b main"))
            )
        ).thenReturn(execJson(0, "git_workspace_ready", ""));
        when(
            sandboxService.callRuntime(
                eq(sandbox),
                eq("/exec"),
                eq("POST"),
                eq(15_000),
                argThat(payload -> payload instanceof Map<?, ?> map && String.valueOf(map.get("command")).contains("echo hello"))
            )
        ).thenReturn(execJson(0, "hello\n", ""));

        TaskExecutionBiz.CommandExecutionResult result = biz.executeTaskCommand(
            "task_1",
            "echo hello",
            15_000,
            "vibe-work-runtime-agent:local",
            null,
            null,
            "user"
        );

        assertNotNull(result);
        assertEquals("sandbox_abcd1234", result.sandboxId());
        assertEquals(0, result.execution().exitCode());
        verify(sandboxService).createSandbox("vibe-work-runtime-agent:local", null, "project_alpha");
        verify(taskConversationService).append(eq("task_1"), eq("system"), eq("runtime_output"), argThat(content -> content.contains("workspace_git_bootstrap")));
    }

    private JsonNode execJson(int exitCode, String stdout, String stderr) {
        return objectMapper.valueToTree(Map.of(
            "exitCode", exitCode,
            "stdout", stdout,
            "stderr", stderr,
            "durationMs", 10,
            "truncated", false
        ));
    }

    private TaskEntity task(String taskId, String projectId, String status, String sandboxId) {
        Instant now = Instant.parse("2026-04-29T00:00:00Z");
        return TaskEntity.builder()
            .taskId(taskId)
            .projectId(projectId)
            .title("demo")
            .status(status)
            .prompt("demo prompt")
            .sandboxId(sandboxId)
            .verificationStatus("not_run")
            .createdAt(now)
            .updatedAt(now)
            .build();
    }
}
