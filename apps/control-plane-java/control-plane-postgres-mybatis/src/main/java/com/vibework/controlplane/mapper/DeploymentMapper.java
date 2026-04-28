package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.DeploymentEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DeploymentMapper extends BaseMapper<DeploymentEntity> {
}
