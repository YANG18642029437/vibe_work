package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.domain.entity.ProjectEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.TaskMapper;
import com.vibework.controlplane.service.ProjectTaskService;
import com.vibework.controlplane.support.IdGenerator;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class ProjectTaskServiceImpl implements ProjectTaskService {

    private static final Set<String> PROJECT_TYPES = Set.of("web_app", "mobile_app", "mini_app", "agent", "workflow", "skill");
    private static final Set<String> TASK_STATUSES = Set.of("pending", "running", "succeeded", "failed");
    private static final Set<String> VERIFICATION_STATUSES = Set.of("not_run", "passed", "failed");

    private final ProjectMapper projectMapper;
    private final TaskMapper taskMapper;

    @Override
    public ProjectEntity createProject(String name, String type, String prompt) {
        ensureNonEmpty(name, "name is required");
        ensureNonEmpty(prompt, "prompt is required");
        ensureProjectType(type);
        Instant now = Instant.now();
        ProjectEntity entity = new ProjectEntity();
        entity.setProjectId(IdGenerator.nextId("project"));
        entity.setName(name);
        entity.setType(type);
        entity.setPrompt(prompt);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        projectMapper.insert(entity);
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProjectEntity> listProjects() {
        return projectMapper.selectList(new LambdaQueryWrapper<ProjectEntity>()
            .orderByDesc(ProjectEntity::getCreatedAt));
    }

    @Override
    @Transactional(readOnly = true)
    public ProjectEntity getProject(String projectId) {
        ProjectEntity entity = projectMapper.selectOne(new LambdaQueryWrapper<ProjectEntity>()
            .eq(ProjectEntity::getProjectId, projectId)
            .last("limit 1"));
        if (entity == null) {
            throw new AppException("PROJECT_NOT_FOUND", "project " + projectId + " does not exist", 404);
        }
        return entity;
    }

    @Override
    public TaskEntity createTask(String projectId, String title, String prompt) {
        getProject(projectId);
        ensureNonEmpty(title, "title is required");
        ensureNonEmpty(prompt, "prompt is required");
        Instant now = Instant.now();
        TaskEntity entity = new TaskEntity();
        entity.setTaskId(IdGenerator.nextId("task"));
        entity.setProjectId(projectId);
        entity.setTitle(title);
        entity.setPrompt(prompt);
        entity.setStatus("pending");
        entity.setVerificationStatus("not_run");
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        taskMapper.insert(entity);
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public List<TaskEntity> listTasksByProject(String projectId) {
        getProject(projectId);
        return taskMapper.selectList(new LambdaQueryWrapper<TaskEntity>()
            .eq(TaskEntity::getProjectId, projectId)
            .orderByAsc(TaskEntity::getCreatedAt));
    }

    @Override
    @Transactional(readOnly = true)
    public TaskEntity getTask(String taskId) {
        TaskEntity entity = taskMapper.selectOne(new LambdaQueryWrapper<TaskEntity>()
            .eq(TaskEntity::getTaskId, taskId)
            .last("limit 1"));
        if (entity == null) {
            throw new AppException("TASK_NOT_FOUND", "task " + taskId + " does not exist", 404);
        }
        return entity;
    }

    @Override
    public TaskEntity updateTask(String taskId, TaskUpdateInput input) {
        TaskEntity task = getTask(taskId);
        boolean changed = false;

        if (input.hasStatus()) {
            ensureTaskStatus(input.status());
            task.setStatus(input.status());
            changed = true;
        }
        if (input.hasPlanPath()) {
            task.setPlanPath(input.planPath());
            changed = true;
        }
        if (input.hasSummaryPath()) {
            task.setSummaryPath(input.summaryPath());
            changed = true;
        }
        if (input.hasSandboxId()) {
            task.setSandboxId(input.sandboxId());
            changed = true;
        }
        if (input.hasVerificationStatus()) {
            ensureVerificationStatus(input.verificationStatus());
            task.setVerificationStatus(input.verificationStatus());
            changed = true;
        }
        if (input.hasCommitHash()) {
            task.setCommitHash(input.commitHash());
            changed = true;
        }

        if (!changed) {
            throw new AppException("INVALID_REQUEST", "at least one task execution metadata field is required", 400);
        }

        task.setUpdatedAt(nextTimestamp(task.getUpdatedAt()));
        taskMapper.updateById(task);
        return task;
    }

    private Instant nextTimestamp(Instant previous) {
        Instant now = Instant.now();
        if (!now.isAfter(previous)) {
            return previous.plusMillis(1);
        }
        return now;
    }

    private void ensureProjectType(String type) {
        if (type == null || !PROJECT_TYPES.contains(type)) {
            throw new AppException("INVALID_REQUEST", "type must be one of web_app, mobile_app, mini_app, agent, workflow, skill", 400);
        }
    }

    private void ensureTaskStatus(String status) {
        if (!TASK_STATUSES.contains(status)) {
            throw new AppException("INVALID_REQUEST", "status must be one of pending, running, succeeded, failed", 400);
        }
    }

    private void ensureVerificationStatus(String verificationStatus) {
        if (!VERIFICATION_STATUSES.contains(verificationStatus)) {
            throw new AppException("INVALID_REQUEST", "verificationStatus must be one of not_run, passed, failed", 400);
        }
    }

    private void ensureNonEmpty(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new AppException("INVALID_REQUEST", message, 400);
        }
    }
}
