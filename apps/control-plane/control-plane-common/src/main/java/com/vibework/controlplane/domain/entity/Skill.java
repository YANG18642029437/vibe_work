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
 * Skill 主数据，保存 Skill 稳定标识、展示信息、来源和 latest 发布版本。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_skills")
public class Skill {
  /** Skill 主键。 */
  @TableId(value = "id", type = IdType.AUTO)
  private Long id;
  /** 稳定机器名，只允许小写字母、数字和短横线。 */
  @TableField("skill_code")
  private String skillCode;
  /** 面向用户展示的名称。 */
  @TableField("display_name")
  private String displayName;
  /** 技能简短说明，用于列表和 agent 选择。 */
  @TableField("description")
  private String description;
  /** 当前 latest 版本的说明正文快照。 */
  @TableField("content")
  private String content;
  /** Skill 来源，保存 official 或 community。 */
  @TableField("source_type")
  private String sourceType;
  /** 所属分类 ID。 */
  @TableField("category_id")
  private Long categoryId;
  /** Skill 状态：draft、active 或 archived。 */
  @TableField("status")
  private String status;
  /** 当前 latest published 版本 ID。 */
  @TableField("latest_version_id")
  private Long latestVersionId;
  /** 当前 latest published 版本号。 */
  @TableField("latest_version_name")
  private String latestVersionName;
  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;
  /** 更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
