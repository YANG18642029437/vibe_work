package com.vibework.controlplane.domain.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_projects")
public class Project {
  @TableId(value = "project_id", type = IdType.INPUT)
  private String projectId;
  @TableField("name")
  private String name;
  @TableField("description")
  private String description;
  @TableField("provider")
  private Provider provider;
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

  // 兼容旧 record 风格调用，减少调用方改动范围
  public String projectId() {
    return projectId;
  }

  public String name() {
    return name;
  }

  public String description() {
    return description;
  }

  public Provider provider() {
    return provider;
  }

  public String runnerMode() {
    return runnerMode;
  }

  public String workspaceKey() {
    return workspaceKey;
  }

  public String status() {
    return status;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public Instant updatedAt() {
    return updatedAt;
  }
}
