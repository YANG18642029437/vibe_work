package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.AgentSessionEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AgentSessionMapper extends BaseMapper<AgentSessionEntity> {
}
