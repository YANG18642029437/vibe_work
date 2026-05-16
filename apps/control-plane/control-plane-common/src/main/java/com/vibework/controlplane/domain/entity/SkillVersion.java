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
 * Skill 版本快照，发布后不可覆盖包内容。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_skill_versions")
public class SkillVersion {
  /** 版本主键。 */
  @TableId(value = "id", type = IdType.AUTO)
  private Long id;
  /** 所属 Skill ID。 */
  @TableField("skill_id")
  private Long skillId;
  /** SemVer 版本号，例如 0.1.0。 */
  @TableField("version_name")
  private String versionName;
  /** 当前版本说明正文快照。 */
  @TableField("content")
  private String content;
  /** 从 skill.yaml 或包内容提取的 manifest JSON。 */
  @TableField("manifest_json")
  private String manifestJson;
  /** 版本变更说明。 */
  @TableField("change_log")
  private String changeLog;
  /** 版本状态：draft、published 或 archived。 */
  @TableField("status")
  private String status;
  /** 发布时间。 */
  @TableField("published_at")
  private Instant publishedAt;
  /** 发布人标识。 */
  @TableField("published_by")
  private String publishedBy;
  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;
  /** 更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
