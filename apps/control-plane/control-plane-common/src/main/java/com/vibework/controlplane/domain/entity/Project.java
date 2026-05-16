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
  /** 默认 Git 远程仓库地址，不包含账号、密码、PAT 或 SSH 私钥。 */
  @TableField("git_remote_url")
  private String gitRemoteUrl;
  /** 默认 Git remote 名称，MVP 默认使用 origin。 */
  @TableField("git_remote_name")
  private String gitRemoteName;
  /** Git 凭证引用，指向加密凭证表或后续外部 secret。 */
  @TableField("git_credential_ref")
  private String gitCredentialRef;
  /** Git 凭证类型，例如 pat、password、ssh_key 或 none。 */
  @TableField("git_credential_type")
  private String gitCredentialType;
  /** 最近一次配置 Git remote 的时间，不代表最后 Git 状态。 */
  @TableField("git_remote_configured_at")
  private Instant gitRemoteConfiguredAt;
  @TableField("created_at")
  private Instant createdAt;
  @TableField("updated_at")
  private Instant updatedAt;
}
