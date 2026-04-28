package com.vibework.controlplane.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import java.util.Map;

public interface SandboxService {
    SandboxEntity createSandbox(String image, Integer ttlSeconds);
    SandboxEntity getSandbox(String sandboxId);
    Map<String, Object> readStatus(SandboxEntity sandbox);
    void deleteSandbox(String sandboxId);
    JsonNode callRuntime(SandboxEntity sandbox, String path, String method, Integer timeoutMs, Object body);
}
