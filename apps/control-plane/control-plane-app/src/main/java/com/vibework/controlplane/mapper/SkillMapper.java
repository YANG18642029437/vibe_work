package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.Skill;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SkillMapper extends BaseMapper<Skill> {
}
