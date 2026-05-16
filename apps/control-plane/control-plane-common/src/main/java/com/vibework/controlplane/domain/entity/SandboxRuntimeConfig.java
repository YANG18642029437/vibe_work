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
 * 项目级 sandbox runtime 恢复配置，用于重建 sandbox 时恢复 agent-dialog 运行能力。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_sandbox_runtime_configs")
public class SandboxRuntimeConfig {
  /** 配置记录主键。 */
  @TableId(value = "config_id", type = IdType.INPUT)
  private String configId;

  /** 所属项目 ID。 */
  @TableField("project_id")
  private String projectId;

  /** 配置类型，例如 git.remote、git.credential 或 env.var。 */
  @TableField("config_type")
  private String configType;

  /** 配置正文 JSON，包含 configKey、非敏感配置、明文 secret 和脱敏提示。 */
  @TableField("config_data")
  private String configData;

  /** sandbox 重建时的恢复策略。 */
  @TableField("restore_policy")
  private String restorePolicy;

  /** 配置来源，例如 agent_dialog、web 或 control_plane。 */
  @TableField("source")
  private String source;

  /** 记录状态：active、disabled 或 deleted。 */
  @TableField("status")
  private String status;

  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;

  /** 更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
