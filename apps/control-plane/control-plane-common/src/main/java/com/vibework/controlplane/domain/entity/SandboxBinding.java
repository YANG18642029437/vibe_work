package com.vibework.controlplane.domain.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * control-plane 持久化的 sandbox 绑定记录。
 */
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
}
