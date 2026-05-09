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
@TableName("vw_agent_sessions")
public class AgentSessionPO {
  @TableId(value = "agent_session_id", type = IdType.INPUT)
  private String agentSessionId;
  @TableField("project_id")
  private String projectId;
  @TableField("provider")
  private String provider;
  @TableField("runner_mode")
  private String runnerMode;
  @TableField("agent_dialog_session_id")
  private String agentDialogSessionId;
  @TableField("external_session_id")
  private String externalSessionId;
  @TableField("session_status")
  private String sessionStatus;
  @TableField("last_error")
  private String lastError;
  @TableField("last_active_at")
  private Instant lastActiveAt;
  @TableField("active_browser_client_id")
  private String activeBrowserClientId;
  @TableField("browser_connected_at")
  private Instant browserConnectedAt;
  @TableField("created_at")
  private Instant createdAt;
  @TableField("updated_at")
  private Instant updatedAt;
}
