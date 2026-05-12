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
 * 项目 Git 凭证密文记录，只保存加密后的 secret 和脱敏提示。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_git_credentials")
public class GitCredential {
  /** 凭证主键，被项目表的 git_credential_ref 引用。 */
  @TableId(value = "credential_id", type = IdType.INPUT)
  private String credentialId;

  /** 凭证所属项目，避免跨项目误用。 */
  @TableField("project_id")
  private String projectId;

  /** 凭证类型，例如 pat、password 或 ssh_key。 */
  @TableField("credential_type")
  private String credentialType;

  /** Git 用户名或账号标识，展示时仍需脱敏。 */
  @TableField("username")
  private String username;

  /** 加密后的 PAT、密码或 SSH 私钥。 */
  @TableField("secret_ciphertext")
  private String secretCiphertext;

  /** AES-GCM nonce，解密时必须和密文一起使用。 */
  @TableField("secret_nonce")
  private String secretNonce;

  /** 加密主密钥标识，用于后续密钥轮换。 */
  @TableField("key_id")
  private String keyId;

  /** 脱敏提示，例如 ghp_****abcd，不能还原 secret。 */
  @TableField("secret_hint")
  private String secretHint;

  /** 凭证创建时间。 */
  @TableField("created_at")
  private Instant createdAt;

  /** 凭证更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
