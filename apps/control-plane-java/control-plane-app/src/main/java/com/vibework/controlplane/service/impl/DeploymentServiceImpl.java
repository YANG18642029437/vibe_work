package com.vibework.controlplane.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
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
        Page<DeploymentEntity> page = deploymentMapper.selectPage(
            new Page<>(1, clamped),
            new LambdaQueryWrapper<DeploymentEntity>()
                .eq(DeploymentEntity::getTaskId, taskId)
                .orderByDesc(DeploymentEntity::getCreatedAt)
        );
        return page.getRecords();
    }

    @Override
    @Transactional(readOnly = true)
    public DeploymentEntity getLatest(String taskId) {
        DeploymentEntity entity = deploymentMapper.selectOne(
            new LambdaQueryWrapper<DeploymentEntity>()
                .eq(DeploymentEntity::getTaskId, taskId)
                .orderByDesc(DeploymentEntity::getCreatedAt)
                .last("limit 1")
        );
        if (entity == null) {
            throw new AppException("DEPLOYMENT_NOT_FOUND", "deployment for task " + taskId + " does not exist", 404);
        }
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public DeploymentEntity getByTaskAndDeploymentId(String taskId, String deploymentId) {
        DeploymentEntity entity = deploymentMapper.selectOne(
            new LambdaQueryWrapper<DeploymentEntity>()
                .eq(DeploymentEntity::getTaskId, taskId)
                .eq(DeploymentEntity::getDeploymentId, deploymentId)
                .last("limit 1")
        );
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
