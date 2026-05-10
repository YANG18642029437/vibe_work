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

/**
 * 项目基础信息，对应用户在工作台创建的一个可运行项目。
 */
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
}
