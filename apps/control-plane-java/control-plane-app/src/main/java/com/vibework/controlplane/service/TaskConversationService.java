package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.entity.TaskConversationEntity;
import java.util.List;

public interface TaskConversationService {
    TaskConversationEntity append(String taskId, String role, String kind, String content);
    List<TaskConversationEntity> list(String taskId, int limit);
    List<TaskConversationEntity> listAfterId(String taskId, long afterId, int limit);
}
