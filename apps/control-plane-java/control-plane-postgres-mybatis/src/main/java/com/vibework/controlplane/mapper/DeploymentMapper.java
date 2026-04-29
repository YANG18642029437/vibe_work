package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.DeploymentEntity;
import java.util.List;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DeploymentMapper extends BaseMapper<DeploymentEntity> {

    List<DeploymentEntity> selectByTaskIdOrderByCreatedAtDescLimit(
        @Param("taskId") String taskId,
        @Param("limit") int limit
    );

    DeploymentEntity selectLatestByTaskId(@Param("taskId") String taskId);

    DeploymentEntity selectByTaskIdAndDeploymentId(
        @Param("taskId") String taskId,
        @Param("deploymentId") String deploymentId
    );
}
