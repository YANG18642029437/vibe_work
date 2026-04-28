package com.vibework.controlplane.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.dto.CreateSandboxRequest;
import com.vibework.controlplane.dto.ExecRequest;
import com.vibework.controlplane.dto.WriteFileRequest;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.service.SandboxService;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SandboxController {

    private final SandboxService sandboxService;
    private final VibeWorkProperties properties;

    public SandboxController(SandboxService sandboxService, VibeWorkProperties properties) {
        this.sandboxService = sandboxService;
        this.properties = properties;
    }

    @PostMapping("/sandboxes")
    public Map<String, Object> createSandbox(@RequestBody(required = false) CreateSandboxRequest request) {
        String image = request == null ? null : request.image();
        Integer ttlSeconds = request == null ? null : request.ttlSeconds();
        if (image != null && image.isBlank()) {
            throw new AppException("INVALID_REQUEST", "image must be a non-empty string", 400);
        }
        if (ttlSeconds != null && ttlSeconds <= 0) {
            throw new AppException("INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
        }
        SandboxEntity sandbox = sandboxService.createSandbox(image, ttlSeconds);
        return Map.of("sandbox", sandboxService.readStatus(sandbox));
    }

    @GetMapping("/sandboxes/{id}")
    public Map<String, Object> getSandbox(@PathVariable("id") String sandboxId) {
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return Map.of("sandbox", sandboxService.readStatus(sandbox));
    }

    @DeleteMapping("/sandboxes/{id}")
    public Map<String, Object> deleteSandbox(@PathVariable("id") String sandboxId) {
        sandboxService.deleteSandbox(sandboxId);
        return Map.of("sandboxId", sandboxId, "deleted", true);
    }

    @PostMapping("/sandboxes/{id}/files/write")
    public JsonNode writeFile(@PathVariable("id") String sandboxId, @RequestBody WriteFileRequest request) {
        if (request == null || request.path() == null || request.path().isBlank()) {
            throw new AppException("INVALID_REQUEST", "path is required", 400);
        }
        if (request.content() == null) {
            throw new AppException("INVALID_REQUEST", "content must be a string", 400);
        }
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return sandboxService.callRuntime(
            sandbox,
            "/files/write",
            "POST",
            null,
            Map.of("path", request.path(), "content", request.content())
        );
    }

    @GetMapping("/sandboxes/{id}/files/read")
    public JsonNode readFile(@PathVariable("id") String sandboxId, @RequestParam("path") String path) {
        ensurePath(path);
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return sandboxService.callRuntime(sandbox, "/files/read?path=" + encode(path), "GET", null, null);
    }

    @GetMapping("/sandboxes/{id}/files/list")
    public JsonNode listFiles(@PathVariable("id") String sandboxId, @RequestParam("path") String path) {
        ensurePath(path);
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return sandboxService.callRuntime(sandbox, "/files/list?path=" + encode(path), "GET", null, null);
    }

    @PostMapping("/sandboxes/{id}/exec")
    public JsonNode exec(@PathVariable("id") String sandboxId, @RequestBody ExecRequest request) {
        if (request == null || request.command() == null || request.command().isBlank()) {
            throw new AppException("INVALID_REQUEST", "command is required", 400);
        }
        Integer timeoutMs = request.timeoutMs() == null ? properties.getDefaultExecTimeoutMs() : request.timeoutMs();
        if (timeoutMs <= 0) {
            throw new AppException("INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
        }
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return sandboxService.callRuntime(
            sandbox,
            "/exec",
            "POST",
            timeoutMs,
            Map.of("command", request.command(), "timeoutMs", timeoutMs)
        );
    }

    @GetMapping("/sandboxes/{id}/logs")
    public JsonNode logs(@PathVariable("id") String sandboxId, @RequestParam(value = "limit", required = false) Integer limit) {
        int clampedLimit = Math.min(limit == null ? 50 : limit, properties.getMaxLogsLimit());
        SandboxEntity sandbox = sandboxService.getSandbox(sandboxId);
        return sandboxService.callRuntime(sandbox, "/logs?limit=" + clampedLimit, "GET", null, null);
    }

    private void ensurePath(String path) {
        if (path == null || path.isBlank()) {
            throw new AppException("INVALID_REQUEST", "query.path is required", 400);
        }
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
