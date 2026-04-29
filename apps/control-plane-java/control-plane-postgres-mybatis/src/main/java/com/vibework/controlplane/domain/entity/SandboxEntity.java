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
@TableName("vw_sandboxes")
public class SandboxEntity {

    @TableId(value = "sandbox_id", type = IdType.INPUT)
    private String sandboxId;

    @TableField("pod_name")
    private String podName;

    @TableField("service_name")
    private String serviceName;

    @TableField("namespace")
    private String namespace;

    @TableField("image")
    private String image;

    @TableField("workspace_claim")
    private String workspaceClaim;

    @TableField("created_at")
    private Instant createdAt;

    @TableField("ttl_seconds")
    private Integer ttlSeconds;
}
