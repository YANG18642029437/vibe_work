package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import com.vibework.controlplane.mapper.TaskConversationMapper;
import com.vibework.controlplane.service.TaskConversationService;
import com.vibework.controlplane.support.IdGenerator;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class TaskConversationServiceImpl implements TaskConversationService {

    private final TaskConversationMapper taskConversationMapper;

    @Override
    public TaskConversationEntity append(String taskId, String role, String kind, String content) {
        TaskConversationEntity entity = new TaskConversationEntity();
        entity.setMessageId(IdGenerator.nextId("msg"));
        entity.setTaskId(taskId);
        entity.setRole(role);
        entity.setKind(kind);
        entity.setContent(content);
        entity.setCreatedAt(Instant.now());
        taskConversationMapper.insert(entity);
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public List<TaskConversationEntity> list(String taskId, int limit) {
        int clampedLimit = Math.max(1, Math.min(limit, 200));
        Page<TaskConversationEntity> page = taskConversationMapper.selectPage(
            new Page<>(1, clampedLimit),
            new LambdaQueryWrapper<TaskConversationEntity>()
                .eq(TaskConversationEntity::getTaskId, taskId)
                .orderByDesc(TaskConversationEntity::getCreatedAt)
        );
        List<TaskConversationEntity> records = page.getRecords();
        return records.stream().sorted(Comparator.comparing(TaskConversationEntity::getCreatedAt)).toList();
    }
}
