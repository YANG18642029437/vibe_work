package com.vibework.controlplane.sandbox;

import com.fasterxml.jackson.databind.JsonNode;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import java.util.Map;

public interface SandboxGateway {
    SandboxEntity createSandbox(String image, Integer ttlSeconds, String workspaceKey);
    Map<String, Object> readSandboxStatus(SandboxEntity sandbox);
    void deleteSandbox(SandboxEntity sandbox);
    JsonNode callRuntime(SandboxEntity sandbox, String path, String method, Integer timeoutMs, Object body);
}
