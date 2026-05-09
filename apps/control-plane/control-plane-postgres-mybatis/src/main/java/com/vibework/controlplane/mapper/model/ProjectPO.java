package com.vibework.controlplane.mapper.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_projects")
public class ProjectPO {
  @TableId(value = "project_id", type = IdType.INPUT)
  private String projectId;
  @TableField("name")
  private String name;
  @TableField("description")
  private String description;
  @TableField("provider")
  private String provider;
  @TableField("runner_mode")
  private String runnerMode;
  @TableField("workspace_key")
  private String workspaceKey;
  @TableField("status")
  private String status;
  @TableField("created_at")
  private Instant createdAt;
  @TableField("updated_at")
  private Instant updatedAt;
}
