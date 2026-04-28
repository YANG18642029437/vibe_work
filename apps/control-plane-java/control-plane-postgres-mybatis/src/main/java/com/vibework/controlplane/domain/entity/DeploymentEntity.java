package com.vibework.controlplane.domain.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_deployments")
public class DeploymentEntity {

    @TableId(value = "id", type = IdType.AUTO)
    private Long id;

    @TableField("deployment_id")
    private String deploymentId;

    @TableField("task_id")
    private String taskId;

    @TableField("sandbox_id")
    private String sandboxId;

    @TableField("target")
    private String target;

    @TableField("status")
    private String status;

    @TableField("message")
    private String message;

    @TableField("logs_json")
    private String logsJson;

    @TableField("preview_path")
    private String previewPath;

    @TableField("task_status")
    private String taskStatus;

    @TableField("verification_status")
    private String verificationStatus;

    @TableField("plan_path")
    private String planPath;

    @TableField("summary_path")
    private String summaryPath;

    @TableField("commit_hash")
    private String commitHash;

    @TableField("created_at")
    private Instant createdAt;

    @TableField("updated_at")
    private Instant updatedAt;
}
