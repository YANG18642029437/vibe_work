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
@TableName("vw_agent_sessions")
public class AgentSessionEntity {

    @TableId(value = "agent_session_id", type = IdType.INPUT)
    private String agentSessionId;

    @TableField("project_id")
    private String projectId;

    @TableField("provider")
    private String provider;

    @TableField("runner_mode")
    private String runnerMode;

    @TableField("sandbox_id")
    private String sandboxId;

    @TableField("bridge_session_id")
    private String bridgeSessionId;

    @TableField("bridge_base_url")
    private String bridgeBaseUrl;

    @TableField("bridge_port")
    private Integer bridgePort;

    @TableField("workspace_path")
    private String workspacePath;

    @TableField("external_session_id")
    private String externalSessionId;

    @TableField("sandbox_status")
    private String sandboxStatus;

    @TableField("session_status")
    private String sessionStatus;

    @TableField("expires_at")
    private Instant expiresAt;

    @TableField("last_active_at")
    private Instant lastActiveAt;

    @TableField("env_fingerprint")
    private String envFingerprint;

    @TableField("created_at")
    private Instant createdAt;

    @TableField("updated_at")
    private Instant updatedAt;
}
