package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import java.util.List;

public interface ProjectTaskService {
    ProjectEntity createProject(String name, String type, String prompt);
    List<ProjectEntity> listProjects();
    ProjectEntity getProject(String projectId);
    TaskEntity createTask(String projectId, String title, String prompt);
    List<TaskEntity> listTasksByProject(String projectId);
    TaskEntity getTask(String taskId);
    TaskEntity updateTask(String taskId, TaskUpdateInput input);

    record TaskUpdateInput(
        boolean hasStatus,
        String status,
        boolean hasPlanPath,
        String planPath,
        boolean hasSummaryPath,
        String summaryPath,
        boolean hasSandboxId,
        String sandboxId,
        boolean hasVerificationStatus,
        String verificationStatus,
        boolean hasCommitHash,
        String commitHash
    ) {
    }
}
