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
 * Skill 分类，用于 agent-dialog 和 Web 按能力用途展示 Skill。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_skill_categories")
public class SkillCategory {
  /** 分类主键。 */
  @TableId(value = "id", type = IdType.AUTO)
  private Long id;
  /** 稳定机器名，例如 integration_service。 */
  @TableField("category_code")
  private String categoryCode;
  /** 面向用户展示的分类名称。 */
  @TableField("display_name")
  private String displayName;
  /** 分类说明。 */
  @TableField("description")
  private String description;
  /** Web 展示排序，数值越小越靠前。 */
  @TableField("sort_order")
  private Integer sortOrder;
  /** 是否启用，禁用分类不能再创建新 Skill。 */
  @TableField("enabled")
  private Boolean enabled;
  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;
  /** 更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
