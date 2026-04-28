package com.vibework.controlplane.vo;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.domain.entity.DeploymentEntity;
import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class ViewMapper {

    private final ObjectMapper objectMapper;

    public ViewMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public Map<String, Object> projectView(ProjectEntity project) {
        return Map.of(
            "projectId", project.getProjectId(),
            "name", project.getName(),
            "type", project.getType(),
            "prompt", project.getPrompt(),
            "createdAt", project.getCreatedAt().toString(),
            "updatedAt", project.getUpdatedAt().toString()
        );
    }

    public Map<String, Object> taskView(TaskEntity task) {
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

    public Map<String, Object> deploymentView(DeploymentEntity deployment) {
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

    public Map<String, Object> conversationView(TaskConversationEntity conversation) {
        return Map.of(
            "messageId", conversation.getMessageId(),
            "taskId", conversation.getTaskId(),
            "role", conversation.getRole(),
            "kind", conversation.getKind(),
            "content", conversation.getContent(),
            "createdAt", conversation.getCreatedAt().toString()
        );
    }

    private List<String> parseLogs(String logsJson) {
        try {
            return objectMapper.readValue(logsJson, new TypeReference<>() {
            });
        } catch (Exception exception) {
            return List.of();
        }
    }
}
