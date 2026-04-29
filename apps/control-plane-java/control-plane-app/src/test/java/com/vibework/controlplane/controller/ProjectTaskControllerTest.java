package com.vibework.controlplane.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.biz.TaskExecutionBiz;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.dto.ProjectAiChatRequest;
import com.vibework.controlplane.dto.WriteFileRequest;
import com.vibework.controlplane.service.DeploymentService;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.service.SandboxService;
import com.vibework.controlplane.service.TaskConversationService;
import com.vibework.controlplane.support.AiPlanningSupport;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ProjectTaskControllerTest {

    @Test
    void projectAiChatRunCreatesTaskAndExecutesPlanningCommand() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        ProjectTaskController controller = newController(projectTaskService, taskExecutionBiz, taskConversationService, aiPlanningSupport);

        ProjectEntity project = project();
        TaskEntity pendingTask = task("pending", null);
        TaskEntity succeededTask = task("succeeded", "sandbox_project_chat");
        AiPlanningSupport.AiPlanning planning = planning();
        when(projectTaskService.getProject("project_1")).thenReturn(project);
        when(projectTaskService.createTask(eq("project_1"), contains("生成一个 html 首页"), eq("生成一个 html 首页"))).thenReturn(pendingTask);
        when(aiPlanningSupport.build(pendingTask, "生成一个 html 首页")).thenReturn(planning);
        when(taskExecutionBiz.executeTaskCommand("task_chat", planning.command(), 1000, null, null, null, "assistant"))
            .thenReturn(new TaskExecutionBiz.CommandExecutionResult(
                succeededTask,
                "sandbox_project_chat",
                true,
                planning.command(),
                new TaskExecutionBiz.RuntimeExecResult(0, "ok", "", 4L, false)
            ));
        when(projectTaskService.listTasksByProject("project_1")).thenReturn(List.of(succeededTask));

        Map<String, Object> response = controller.projectAiChat(
            "project_1",
            new ProjectAiChatRequest("生成一个 html 首页", null, null, null, null, null)
        );

        assertEquals("run", response.get("mode"));
        assertNotNull(response.get("project"));
        assertNotNull(response.get("planning"));
        assertNotNull(response.get("sandbox"));
        assertNotNull(response.get("execution"));
        assertEquals(1, ((List<?>) response.get("tasks")).size());
        verify(taskConversationService).append("task_chat", "user", "prompt", "生成一个 html 首页");
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("assistant_thought"), contains("html_scaffold"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("planning_result"), contains("html_scaffold"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("command_suggestion"), contains("index.html"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("code_reference"), contains("index.html"));
    }

    @Test
    void projectAiChatPlanDoesNotExecuteCommand() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        ProjectTaskController controller = newController(projectTaskService, taskExecutionBiz, taskConversationService, aiPlanningSupport);

        ProjectEntity project = project();
        TaskEntity pendingTask = task("pending", null);
        AiPlanningSupport.AiPlanning planning = planning();
        when(projectTaskService.getProject("project_1")).thenReturn(project);
        when(projectTaskService.createTask(eq("project_1"), contains("生成一个 html 首页"), eq("生成一个 html 首页"))).thenReturn(pendingTask);
        when(aiPlanningSupport.build(pendingTask, "生成一个 html 首页")).thenReturn(planning);
        when(projectTaskService.listTasksByProject("project_1")).thenReturn(List.of(pendingTask));

        Map<String, Object> response = controller.projectAiChat(
            "project_1",
            new ProjectAiChatRequest("生成一个 html 首页", "plan", null, null, null, null)
        );

        assertEquals("plan", response.get("mode"));
        assertFalse(response.containsKey("execution"));
        assertFalse(response.containsKey("sandbox"));
        assertEquals(1, ((List<?>) response.get("tasks")).size());
        verify(taskConversationService).append("task_chat", "user", "prompt", "生成一个 html 首页");
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("assistant_thought"), contains("html_scaffold"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("planning_result"), contains("html_scaffold"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("command_suggestion"), contains("index.html"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("code_reference"), contains("index.html"));
        verify(taskExecutionBiz, never()).executeTaskCommand(eq("task_chat"), eq(planning.command()), eq(1000), eq(null), eq(null), eq(null), eq("assistant"));
    }

    @Test
    void projectAiChatUsesStructuredCodeReferencesFromPlanning() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        ProjectTaskController controller = newController(projectTaskService, taskExecutionBiz, taskConversationService, aiPlanningSupport);

        ProjectEntity project = project();
        TaskEntity pendingTask = task("pending", null);
        AiPlanningSupport.AiPlanning planning = new AiPlanningSupport.AiPlanning(
            "pi-rule-based",
            "生成一个 html 首页",
            "custom_strategy",
            List.of("step-1"),
            "printf done",
            List.of(new AiPlanningSupport.CodeReference("src/main.ts", "pi_agent_planning"))
        );
        when(projectTaskService.getProject("project_1")).thenReturn(project);
        when(projectTaskService.createTask(eq("project_1"), contains("生成一个 html 首页"), eq("生成一个 html 首页"))).thenReturn(pendingTask);
        when(aiPlanningSupport.build(pendingTask, "生成一个 html 首页")).thenReturn(planning);
        when(projectTaskService.listTasksByProject("project_1")).thenReturn(List.of(pendingTask));

        controller.projectAiChat(
            "project_1",
            new ProjectAiChatRequest("生成一个 html 首页", "plan", null, null, null, null)
        );

        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("code_reference"), contains("path=src/main.ts"));
        verify(taskConversationService).append(eq("task_chat"), eq("assistant"), eq("code_reference"), contains("source=pi_agent_planning"));
        verify(taskExecutionBiz, never()).executeTaskCommand(eq("task_chat"), eq(planning.command()), eq(1000), eq(null), eq(null), eq(null), eq("assistant"));
    }

    @Test
    void readTaskFileAppendsFileReadConversationEvent() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        SandboxService sandboxService = mock(SandboxService.class);
        ProjectTaskController controller = newController(
            projectTaskService,
            taskExecutionBiz,
            taskConversationService,
            aiPlanningSupport,
            sandboxService
        );

        TaskEntity task = task("succeeded", "sandbox_task");
        SandboxEntity sandbox = SandboxEntity.builder().sandboxId("sandbox_task").namespace("default").podName("sandbox-pod").build();
        JsonNode fileNode = new ObjectMapper().valueToTree(Map.of("path", "README.md", "content", "# hello"));

        when(taskExecutionBiz.resolveTaskWithSandbox("task_chat")).thenReturn(new TaskExecutionBiz.TaskWithSandbox(task, sandbox));
        when(sandboxService.callRuntime(eq(sandbox), eq("/files/read?path=README.md"), eq("GET"), isNull(), isNull())).thenReturn(fileNode);

        Map<String, Object> response = controller.readTaskFile("task_chat", "README.md");

        assertNotNull(response.get("file"));
        verify(taskConversationService).append("task_chat", "assistant", "file_read_event", "path=README.md | source=workspace.file_open");
    }

    @Test
    void writeTaskFileCallsRuntimeAndAppendsConversationEvents() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        SandboxService sandboxService = mock(SandboxService.class);
        ProjectTaskController controller = newController(
            projectTaskService,
            taskExecutionBiz,
            taskConversationService,
            aiPlanningSupport,
            sandboxService
        );

        TaskEntity task = task("succeeded", "sandbox_task");
        SandboxEntity sandbox = SandboxEntity.builder().sandboxId("sandbox_task").namespace("default").podName("sandbox-pod").build();
        JsonNode fileNode = new ObjectMapper().valueToTree(Map.of("path", "/workspace/src/main.ts", "written", true));

        when(taskExecutionBiz.resolveTaskWithSandbox("task_chat")).thenReturn(new TaskExecutionBiz.TaskWithSandbox(task, sandbox));
        when(
            sandboxService.callRuntime(
                eq(sandbox),
                eq("/files/write"),
                eq("POST"),
                isNull(),
                eq(Map.of("path", "src/main.ts", "content", "console.log('hello');"))
            )
        ).thenReturn(fileNode);

        Map<String, Object> response = controller.writeTaskFile("task_chat", new WriteFileRequest("src/main.ts", "console.log('hello');"));

        assertNotNull(response.get("file"));
        verify(taskConversationService).append("task_chat", "assistant", "runtime_command", "write_file path=src/main.ts | source=workspace.editor");
        verify(taskConversationService).append("task_chat", "system", "runtime_output", "path=/workspace/src/main.ts | written=true");
    }

    @Test
    void conversationsResponseContainsConversationIdCursorField() {
        ProjectTaskService projectTaskService = mock(ProjectTaskService.class);
        TaskExecutionBiz taskExecutionBiz = mock(TaskExecutionBiz.class);
        TaskConversationService taskConversationService = mock(TaskConversationService.class);
        AiPlanningSupport aiPlanningSupport = mock(AiPlanningSupport.class);
        ProjectTaskController controller = newController(projectTaskService, taskExecutionBiz, taskConversationService, aiPlanningSupport);

        TaskEntity task = task("succeeded", "sandbox_task");
        TaskConversationEntity conversation = TaskConversationEntity.builder()
            .id(42L)
            .messageId("msg_42")
            .taskId("task_chat")
            .role("assistant")
            .kind("result")
            .content("exitCode=0")
            .createdAt(Instant.parse("2026-04-29T00:00:02Z"))
            .build();
        when(projectTaskService.getTask("task_chat")).thenReturn(task);
        when(taskConversationService.list("task_chat", 100)).thenReturn(List.of(conversation));

        Map<String, Object> response = controller.conversations("task_chat", 100);

        @SuppressWarnings("unchecked")
        Map<String, Object> message = (Map<String, Object>) ((List<?>) response.get("messages")).get(0);
        assertEquals(42L, message.get("id"));
        assertEquals("msg_42", message.get("messageId"));
    }

    private ProjectTaskController newController(
        ProjectTaskService projectTaskService,
        TaskExecutionBiz taskExecutionBiz,
        TaskConversationService taskConversationService,
        AiPlanningSupport aiPlanningSupport
    ) {
        return newController(projectTaskService, taskExecutionBiz, taskConversationService, aiPlanningSupport, mock(SandboxService.class));
    }

    private ProjectTaskController newController(
        ProjectTaskService projectTaskService,
        TaskExecutionBiz taskExecutionBiz,
        TaskConversationService taskConversationService,
        AiPlanningSupport aiPlanningSupport,
        SandboxService sandboxService
    ) {
        VibeWorkProperties properties = new VibeWorkProperties();
        properties.setDefaultExecTimeoutMs(1000);
        return new ProjectTaskController(
            properties,
            projectTaskService,
            taskExecutionBiz,
            sandboxService,
            mock(DeploymentService.class),
            taskConversationService,
            aiPlanningSupport,
            new ObjectMapper()
        );
    }

    private ProjectEntity project() {
        Instant now = Instant.parse("2026-04-29T00:00:00Z");
        return ProjectEntity.builder()
            .projectId("project_1")
            .name("项目对话实验")
            .type("web_app")
            .prompt("生成销售助手网站")
            .createdAt(now)
            .updatedAt(now)
            .build();
    }

    private TaskEntity task(String status, String sandboxId) {
        Instant now = Instant.parse("2026-04-29T00:00:01Z");
        return TaskEntity.builder()
            .taskId("task_chat")
            .projectId("project_1")
            .title("AI 对话：生成一个 html 首页")
            .status(status)
            .prompt("生成一个 html 首页")
            .sandboxId(sandboxId)
            .verificationStatus("succeeded".equals(status) ? "passed" : "not_run")
            .createdAt(now)
            .updatedAt(now)
            .build();
    }

    private AiPlanningSupport.AiPlanning planning() {
        return new AiPlanningSupport.AiPlanning(
            "rule-based",
            "生成一个 html 首页",
            "html_scaffold",
            List.of("分析自然语言目标", "生成 index.html"),
            "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html"
        );
    }
}
