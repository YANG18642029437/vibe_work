package com.vibework.controlplane.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.domain.entity.DeploymentEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.mapper.DeploymentMapper;
import com.vibework.controlplane.service.DeploymentService;
import com.vibework.controlplane.support.IdGenerator;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class DeploymentServiceImpl implements DeploymentService {

    private static final int MAX_LIMIT = 50;
    private final DeploymentMapper deploymentMapper;
    private final ObjectMapper objectMapper;

    @Override
    public DeploymentEntity create(TaskEntity task, String sandboxId, String target) {
        String resolvedTarget = target == null || target.isBlank() ? "k8s-sandbox" : target;
        if (!"k8s-sandbox".equals(resolvedTarget)) {
            throw new AppException("INVALID_REQUEST", "target must be k8s-sandbox", 400);
        }

        Instant now = Instant.now();
        DeploymentEntity entity = new DeploymentEntity();
        entity.setDeploymentId(IdGenerator.nextId("deploy"));
        entity.setTaskId(task.getTaskId());
        entity.setSandboxId(sandboxId);
        entity.setTarget(resolvedTarget);
        entity.setStatus("ready");
        entity.setMessage("deployment placeholder completed");
        entity.setLogsJson(toJson(List.of("validate sandbox binding", "snapshot workspace metadata", "publish placeholder release")));
        entity.setPreviewPath("index.html");
        entity.setTaskStatus(task.getStatus());
        entity.setVerificationStatus(task.getVerificationStatus());
        entity.setPlanPath(task.getPlanPath());
        entity.setSummaryPath(task.getSummaryPath());
        entity.setCommitHash(task.getCommitHash());
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        deploymentMapper.insert(entity);
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeploymentEntity> listByTask(String taskId, int limit) {
        int clamped = Math.max(1, Math.min(limit, MAX_LIMIT));
        return deploymentMapper.selectByTaskIdOrderByCreatedAtDescLimit(taskId, clamped);
    }

    @Override
    @Transactional(readOnly = true)
    public DeploymentEntity getLatest(String taskId) {
        DeploymentEntity entity = deploymentMapper.selectLatestByTaskId(taskId);
        if (entity == null) {
            throw new AppException("DEPLOYMENT_NOT_FOUND", "deployment for task " + taskId + " does not exist", 404);
        }
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public DeploymentEntity getByTaskAndDeploymentId(String taskId, String deploymentId) {
        DeploymentEntity entity = deploymentMapper.selectByTaskIdAndDeploymentId(taskId, deploymentId);
        if (entity == null) {
            throw new AppException("DEPLOYMENT_NOT_FOUND", "deployment " + deploymentId + " for task " + taskId + " does not exist", 404);
        }
        return entity;
    }

    private String toJson(List<String> logs) {
        try {
            return objectMapper.writeValueAsString(logs);
        } catch (Exception exception) {
            throw new AppException("INTERNAL_ERROR", exception.getMessage(), 500);
        }
    }

    public List<String> parseLogs(DeploymentEntity entity) {
        try {
            return objectMapper.readValue(entity.getLogsJson(), new TypeReference<>() {
            });
        } catch (Exception exception) {
            return List.of();
        }
    }
}
