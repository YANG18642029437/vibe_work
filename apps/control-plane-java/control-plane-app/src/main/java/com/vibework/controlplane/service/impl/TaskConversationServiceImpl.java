package com.vibework.controlplane.service.impl;

import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import com.vibework.controlplane.mapper.TaskConversationMapper;
import com.vibework.controlplane.service.TaskConversationService;
import com.vibework.controlplane.support.IdGenerator;
import java.time.Instant;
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
        return taskConversationMapper.selectRecentByTaskId(taskId, clampedLimit);
    }

    @Override
    @Transactional(readOnly = true)
    public List<TaskConversationEntity> listAfterId(String taskId, long afterId, int limit) {
        long clampedAfterId = Math.max(0L, afterId);
        int clampedLimit = Math.max(1, Math.min(limit, 200));
        return taskConversationMapper.selectAfterIdByTaskId(taskId, clampedAfterId, clampedLimit);
    }
}
