package com.vibework.controlplane.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import java.util.Map;

public interface SandboxService {
    default SandboxEntity createSandbox(String image, Integer ttlSeconds) {
        return createSandbox(image, ttlSeconds, null);
    }
    SandboxEntity createSandbox(String image, Integer ttlSeconds, String workspaceKey);
    SandboxEntity getSandbox(String sandboxId);
    Map<String, Object> readStatus(SandboxEntity sandbox);
    void deleteSandbox(String sandboxId);
    JsonNode callRuntime(SandboxEntity sandbox, String path, String method, Integer timeoutMs, Object body);
}
