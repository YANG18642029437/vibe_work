package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.entity.DeploymentEntity;
import com.vibework.controlplane.domain.entity.TaskEntity;
import java.util.List;

public interface DeploymentService {
    DeploymentEntity create(TaskEntity task, String sandboxId, String target);
    List<DeploymentEntity> listByTask(String taskId, int limit);
    DeploymentEntity getLatest(String taskId);
    DeploymentEntity getByTaskAndDeploymentId(String taskId, String deploymentId);
}
