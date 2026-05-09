package com.vibework.controlplane.domain.entity;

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
@TableName("vw_sandbox_bindings")
public class SandboxBinding {
  @TableId(value = "binding_id", type = IdType.INPUT)
  private String bindingId;
  @TableField("project_id")
  private String projectId;
  @TableField("agent_session_id")
  private String agentSessionId;
  @TableField("opensandbox_id")
  private String opensandboxId;
  @TableField("agent_dialog_base_url")
  private String agentDialogBaseUrl;
  @TableField("workspace_path")
  private String workspacePath;
  @TableField("sandbox_status")
  private String sandboxStatus;
  @TableField("expires_at")
  private Instant expiresAt;
  @TableField("last_error")
  private String lastError;
  @TableField("created_at")
  private Instant createdAt;
  @TableField("updated_at")
  private Instant updatedAt;

  // 兼容旧 record 风格调用，减少调用方改动范围
  public String bindingId() {
    return bindingId;
  }

  public String projectId() {
    return projectId;
  }

  public String agentSessionId() {
    return agentSessionId;
  }

  public String opensandboxId() {
    return opensandboxId;
  }

  public String agentDialogBaseUrl() {
    return agentDialogBaseUrl;
  }

  public String workspacePath() {
    return workspacePath;
  }

  public String sandboxStatus() {
    return sandboxStatus;
  }

  public Instant expiresAt() {
    return expiresAt;
  }

  public String lastError() {
    return lastError;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public Instant updatedAt() {
    return updatedAt;
  }
}
