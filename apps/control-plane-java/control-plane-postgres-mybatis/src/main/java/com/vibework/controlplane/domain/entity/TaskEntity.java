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
@TableName("vw_tasks")
public class TaskEntity {

    @TableId(value = "id", type = IdType.AUTO)
    private Long id;

    @TableField("task_id")
    private String taskId;

    @TableField("project_id")
    private String projectId;

    @TableField("title")
    private String title;

    @TableField("status")
    private String status;

    @TableField("prompt")
    private String prompt;

    @TableField("plan_path")
    private String planPath;

    @TableField("summary_path")
    private String summaryPath;

    @TableField("sandbox_id")
    private String sandboxId;

    @TableField("verification_status")
    private String verificationStatus;

    @TableField("commit_hash")
    private String commitHash;

    @TableField("created_at")
    private Instant createdAt;

    @TableField("updated_at")
    private Instant updatedAt;
}
