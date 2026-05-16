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
 * Skill 包制品元数据，真实 zip 内容保存在对象存储中。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_skill_artifacts")
public class SkillArtifact {
  /** 制品主键。 */
  @TableId(value = "id", type = IdType.AUTO)
  private Long id;
  /** 所属 Skill ID。 */
  @TableField("skill_id")
  private Long skillId;
  /** 所属 SkillVersion ID。 */
  @TableField("skill_version_id")
  private Long skillVersionId;
  /** 制品类型，第一版固定 package。 */
  @TableField("artifact_kind")
  private String artifactKind;
  /** 对象存储 provider，第一版固定 aliyun_oss。 */
  @TableField("provider")
  private String provider;
  /** 对象存储 bucket 名称。 */
  @TableField("bucket_name")
  private String bucketName;
  /** 对象存储 object key，不包含凭证。 */
  @TableField("object_key")
  private String objectKey;
  /** 上传时的原始文件名。 */
  @TableField("original_filename")
  private String originalFilename;
  /** 上传文件内容类型。 */
  @TableField("content_type")
  private String contentType;
  /** zip 包字节数。 */
  @TableField("file_size")
  private Long fileSize;
  /** zip 包 SHA-256 摘要。 */
  @TableField("sha256")
  private String sha256;
  /** 制品状态：uploaded、active 或 archived。 */
  @TableField("status")
  private String status;
  /** 上传人标识。 */
  @TableField("created_by")
  private String createdBy;
  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;
}
