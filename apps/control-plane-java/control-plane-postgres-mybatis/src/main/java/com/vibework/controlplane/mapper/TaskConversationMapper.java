package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import java.util.List;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TaskConversationMapper extends BaseMapper<TaskConversationEntity> {

    List<TaskConversationEntity> selectRecentByTaskId(
        @Param("taskId") String taskId,
        @Param("limit") int limit
    );
}
