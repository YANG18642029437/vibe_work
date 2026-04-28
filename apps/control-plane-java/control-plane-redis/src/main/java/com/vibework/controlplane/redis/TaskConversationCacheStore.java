package com.vibework.controlplane.redis;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class TaskConversationCacheStore {

    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;

    public void cacheMessage(String taskId, String payloadJson, Duration ttl) {
        if (taskId == null || taskId.isBlank() || payloadJson == null || payloadJson.isBlank()) {
            return;
        }
        String key = key(taskId);
        stringRedisTemplate.opsForList().leftPush(key, payloadJson);
        stringRedisTemplate.opsForList().trim(key, 0, 99);
        if (ttl != null && !ttl.isZero() && !ttl.isNegative()) {
            stringRedisTemplate.expire(key, ttl);
        }
    }

    public List<String> loadMessages(String taskId, long limit) {
        long capped = Math.max(1, Math.min(limit, 100));
        return stringRedisTemplate.opsForList().range(key(taskId), 0, capped - 1);
    }

    public String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            log.warn("serialize redis payload failed", exception);
            return "{}";
        }
    }

    private String key(String taskId) {
        return "vibework:task:" + taskId + ":conversation";
    }
}
