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
@TableName("vw_agent_sessions")
public class AgentSession {
  @TableId(value = "agent_session_id", type = IdType.INPUT)
  private String agentSessionId;
  @TableField("project_id")
  private String projectId;
  @TableField("provider")
  private Provider provider;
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

  public AgentSession withBrowser(String browserClientId, Instant now) {
    return new AgentSession(
        agentSessionId,
        projectId,
        provider,
        runnerMode,
        agentDialogSessionId,
        externalSessionId,
        sessionStatus,
        lastError,
        lastActiveAt,
        browserClientId,
        now,
        createdAt,
        now
    );
  }

  public AgentSession ready(String nextAgentDialogSessionId, String nextExternalSessionId, Instant now) {
    return new AgentSession(
        agentSessionId,
        projectId,
        provider,
        runnerMode,
        nextAgentDialogSessionId,
        nextExternalSessionId,
        "ready",
        null,
        now,
        activeBrowserClientId,
        browserConnectedAt,
        createdAt,
        now
    );
  }

  // 兼容旧 record 风格调用，减少调用方改动范围
  public String agentSessionId() {
    return agentSessionId;
  }

  public String projectId() {
    return projectId;
  }

  public Provider provider() {
    return provider;
  }

  public String runnerMode() {
    return runnerMode;
  }

  public String agentDialogSessionId() {
    return agentDialogSessionId;
  }

  public String externalSessionId() {
    return externalSessionId;
  }

  public String sessionStatus() {
    return sessionStatus;
  }

  public String lastError() {
    return lastError;
  }

  public Instant lastActiveAt() {
    return lastActiveAt;
  }

  public String activeBrowserClientId() {
    return activeBrowserClientId;
  }

  public Instant browserConnectedAt() {
    return browserConnectedAt;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public Instant updatedAt() {
    return updatedAt;
  }
}
