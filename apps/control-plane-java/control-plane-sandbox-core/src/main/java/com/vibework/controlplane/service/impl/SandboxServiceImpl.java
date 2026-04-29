package com.vibework.controlplane.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.mapper.SandboxMapper;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.service.SandboxService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class SandboxServiceImpl implements SandboxService {

    private final SandboxMapper sandboxMapper;
    private final SandboxGateway sandboxGateway;
    private final VibeWorkProperties properties;

    @Override
    public SandboxEntity createSandbox(String image, Integer ttlSeconds, String workspaceKey) {
        if (ttlSeconds != null && ttlSeconds <= 0) {
            throw new AppException("INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
        }
        SandboxEntity sandbox = sandboxGateway.createSandbox(image, ttlSeconds, workspaceKey);
        sandboxMapper.insert(sandbox);
        return sandbox;
    }

    @Override
    @Transactional(readOnly = true)
    public SandboxEntity getSandbox(String sandboxId) {
        SandboxEntity entity = sandboxMapper.selectById(sandboxId);
        if (entity == null) {
            throw new AppException("SANDBOX_NOT_FOUND", "sandbox " + sandboxId + " does not exist", 404);
        }
        return entity;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> readStatus(SandboxEntity sandbox) {
        return sandboxGateway.readSandboxStatus(sandbox);
    }

    @Override
    public void deleteSandbox(String sandboxId) {
        SandboxEntity sandbox = getSandbox(sandboxId);
        sandboxGateway.deleteSandbox(sandbox);
        sandboxMapper.deleteById(sandboxId);
    }

    @Override
    public JsonNode callRuntime(SandboxEntity sandbox, String path, String method, Integer timeoutMs, Object body) {
        return sandboxGateway.callRuntime(sandbox, path, method, timeoutMs, body);
    }

    @Scheduled(fixedDelayString = "${vibework.sandbox-gc-interval-ms:60000}")
    public void garbageCollect() {
        if (properties.getSandboxGcIntervalMs() <= 0) {
            return;
        }
        List<SandboxEntity> sandboxes = sandboxMapper.selectList(new LambdaQueryWrapper<>());
        Instant now = Instant.now();
        for (SandboxEntity sandbox : sandboxes) {
            Instant expireAt = sandbox.getCreatedAt().plusSeconds(sandbox.getTtlSeconds());
            if (expireAt.isAfter(now)) {
                continue;
            }
            try {
                sandboxGateway.deleteSandbox(sandbox);
                sandboxMapper.deleteById(sandbox.getSandboxId());
            } catch (Exception exception) {
                log.error("sandbox ttl gc delete failed sandboxId={}", sandbox.getSandboxId(), exception);
            }
        }
    }
}
